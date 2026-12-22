// Subject-Locked Dynamic Camera Director (9:16 Portrait-Calibrated Cinematography).
// Uses a real-time Scene Anchor Registry (x, y, z, height, squadCount) for every active actor and focal prop:
//   - Calibrated 9:16 distances so heads, top hats, props, two-shots & squads NEVER clip left/right/top/bottom
//   - Zero frozen cameras: every shot has continuous smooth motion (push, pull, pan, or track)
//   - Strict speaker-only lip-sync: ZERO mouth movement when voice === "narrator"
import type { ActorShotState, Episode, Shot } from "../schema/episode.schema";
import type { MouthState } from "./characters/toon";
import type { V3 } from "./worlds/types";

export type Cam = { pos: V3; look: V3; fov: number; roll: number };
export type DofTarget = { cInf: number; focus: V3 };

export type EntityAnchor = {
  id: string;
  x: number;
  y: number;
  z: number;
  height: number;
  vx: number;
  squadCount: number;
};

export type SceneAnchorRegistry = Record<string, EntityAnchor>;

const ASPECT = 9 / 16;

function minDistForProp(fovDeg: number, propW: number, propH: number): number {
  const tanHalf = Math.tan((fovDeg * Math.PI) / 360);
  const distW = (propW * 0.5) / (0.41 * tanHalf * ASPECT);
  const distH = (propH * 0.5) / (0.34 * tanHalf);
  return Math.max(distW, distH);
}

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

export const smoother = (u: number) => {
  const x = clamp01(u);
  return x * x * x * (x * (6 * x - 15) + 10);
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

const dolly = (pos: V3, look: V3, k: number, fov: number, roll = 0): Cam => ({
  pos: [
    look[0] + (pos[0] - look[0]) * k,
    look[1] + (pos[1] - look[1]) * k,
    look[2] + (pos[2] - look[2]) * k,
  ],
  look,
  fov,
  roll,
});

const impactOffset = (f: number, kickStart: number | null, strength = 1.1) => {
  if (kickStart === null) return 0;
  const n = f - kickStart;
  if (n < 0 || n >= 7) return 0;
  return strength * Math.sin((n + 0.5) * Math.PI) * Math.pow(1 - n / 7, 1.5);
};

export function resolveWorldAnchor(
  ref: string | V3 | undefined,
  worldAnchors: Record<string, V3>,
  fallback: V3 = [0, 0, 0]
): V3 {
  if (!ref) return fallback;
  if (Array.isArray(ref)) return ref;
  return worldAnchors[ref] ?? fallback;
}

export type MotionEval = {
  pos: V3;
  rotOffset: V3;
  scaleY: number;
  active: boolean;
  motionType: string;
  motionU: number;
  landingPuff: boolean;
  autoFacing?: -1 | 1;
};

export function evaluateActorMotion(
  actor: ActorShotState,
  basePos: V3,
  shotProgress: number,
  detachOrigin?: V3 | null
): MotionEval {
  const m = actor.motion;
  if (!m || m.type === "idle") {
    return {
      pos: [basePos[0], basePos[1], basePos[2]],
      rotOffset: [0, 0, 0],
      scaleY: 1,
      active: false,
      motionType: "idle",
      motionU: 0,
      landingPuff: false,
    };
  }

  const detachP = m.detach_at_prog;
  if (detachP != null && shotProgress < detachP) {
    // Still riding mount_to prop before detach_at_prog
    return {
      pos: [basePos[0], basePos[1], basePos[2]],
      rotOffset: [0, 0, 0],
      scaleY: 1,
      active: false,
      motionType: "idle",
      motionU: 0,
      landingPuff: false,
    };
  }

  const effStart = detachP != null ? Math.max(m.start_prog ?? 0, detachP) : (m.start_prog ?? 0);
  const effEnd = Math.max(effStart + 0.001, m.end_prog ?? 1);
  if (shotProgress < effStart) {
    const startP: V3 = m.from_pos ? [m.from_pos[0], m.from_pos[1], m.from_pos[2]] : [basePos[0], basePos[1], basePos[2]];
    return {
      pos: startP,
      rotOffset: [0, 0, 0],
      scaleY: 1,
      active: false,
      motionType: "idle",
      motionU: 0,
      landingPuff: false,
    };
  }

  const u = clamp01((shotProgress - effStart) / (effEnd - effStart));
  const uSmooth = smoother(u);
  const uEaseOut = 1 - (1 - u) * (1 - u);
  const dir = actor.facing || 1;

  const fromP: V3 = m.from_pos
    ? [m.from_pos[0], m.from_pos[1], m.from_pos[2]]
    : detachOrigin
      ? [detachOrigin[0], detachOrigin[1], detachOrigin[2]]
      : [basePos[0], basePos[1], basePos[2]];
  const toP: V3 = m.to_pos
    ? [m.to_pos[0], m.to_pos[1], m.to_pos[2]]
    : m.type === "walk"
      ? [fromP[0] + dir * 1.4, fromP[1], fromP[2]]
      : m.type === "run"
        ? [fromP[0] + dir * 2.4, fromP[1], fromP[2]]
        : m.type === "slide"
          ? [fromP[0] + dir * 2.0, fromP[1], fromP[2]]
          : m.type === "fall"
            ? [fromP[0] + dir * 0.8, 0, fromP[2]]
            : [fromP[0], fromP[1], fromP[2]];

  const dx = toP[0] - fromP[0];
  const autoFacing: -1 | 1 | undefined =
    (m.type === "walk" || m.type === "run") && Math.abs(dx) > 0.08 ? (dx > 0 ? 1 : -1) : undefined;

  const arcH =
    m.arc_height != null
      ? m.arc_height
      : m.type === "jump" || m.type === "launch"
        ? 1.4
        : m.type === "trip_tumble"
          ? 0.75
          : m.type === "float"
            ? 0.25
            : 0;

  let x = lerp(fromP[0], toP[0], u);
  let y = lerp(fromP[1], toP[1], u);
  let z = lerp(fromP[2], toP[2], u);
  let rotX = 0;
  let rotY = 0;
  let rotZ = 0;

  if (m.type === "walk" || m.type === "run") {
    x = lerp(fromP[0], toP[0], uSmooth);
    z = lerp(fromP[2], toP[2], uSmooth);
    const steps = m.type === "run" ? 6 : 4;
    const bob = m.type === "run" ? 0.14 : 0.08;
    y += Math.abs(Math.sin(u * Math.PI * steps)) * bob;
  } else if (m.type === "jump" || m.type === "launch") {
    y += 4 * u * (1 - u) * arcH;
  } else if (m.type === "fall") {
    y = lerp(fromP[1], toP[1], u * u) + 4 * u * (1 - u) * arcH * 0.35;
  } else if (m.type === "trip_tumble") {
    x = lerp(fromP[0], toP[0], uSmooth);
    z = lerp(fromP[2], toP[2], uSmooth);
    y += 4 * u * (1 - u) * arcH;
    if (!m.spin) {
      rotZ = -dir * Math.PI * 2 * uEaseOut;
    }
  } else if (m.type === "climb") {
    x += Math.sin(u * Math.PI * 6) * 0.06;
    y = lerp(fromP[1], toP[1], uSmooth);
  } else if (m.type === "slide") {
    x = lerp(fromP[0], toP[0], uEaseOut);
    z = lerp(fromP[2], toP[2], uEaseOut);
    rotZ = -dir * 0.22 * (1 - u);
  } else if (m.type === "float") {
    x = lerp(fromP[0], toP[0], uSmooth);
    z = lerp(fromP[2], toP[2], uSmooth);
    y += Math.sin(u * Math.PI * 3) * (arcH || 0.25);
  }

  if (m.spin) {
    rotX += m.spin[0] * uEaseOut;
    rotY += m.spin[1] * uEaseOut;
    rotZ += m.spin[2] * uEaseOut;
  }

  let scaleY = 1;
  const bounce = m.bounce ?? 0;
  if (bounce > 0 && u >= 0.84) {
    const bu = (u - 0.84) / 0.16;
    const sq = Math.sin(bu * Math.PI);
    scaleY = 1 - sq * bounce * 0.45;
    if (bu > 0.5) {
      y += Math.sin((bu - 0.5) * 2 * Math.PI) * bounce * 0.28;
    }
  }

  const landingPuff =
    u >= 0.92 && (m.type === "launch" || m.type === "fall" || m.type === "trip_tumble" || (m.type === "jump" && bounce > 0));

  return {
    pos: [x, y, z],
    rotOffset: [rotX, rotY, rotZ],
    scaleY,
    active: true,
    motionType: m.type,
    motionU: u,
    landingPuff,
    autoFacing,
  };
}

export function computeActorLivePos(
  actor: ActorShotState,
  worldAnchors: Record<string, V3>,
  shotProgress: number
): { pos: V3; vx: number; height: number } {
  const mHeight = actor.pose === "sitting" ? 1.32 : actor.pose === "crawling" ? 0.72 : 1.72;

  // Live physics/motion position takes highest priority (feeds BOTH camera tracking & actor staging!)
  const motionKey = `__motion_${actor.id}`;
  if (actor.motion && worldAnchors[motionKey]) {
    const mp = worldAnchors[motionKey];
    return { pos: [mp[0], mp[1], mp[2]], vx: 0, height: mHeight };
  }

  // Mounted actors ride their live 3D prop/vehicle world position (never clamped to y=0 or floor anchors!)
  const mountedKey = `__mounted_${actor.id}`;
  if (actor.mount_to && worldAnchors[mountedKey]) {
    const mp = worldAnchors[mountedKey];
    return { pos: [mp[0], mp[1], mp[2]], vx: 0, height: mHeight };
  }

  const base = resolveWorldAnchor(actor.anchor, worldAnchors);
  const dir = actor.facing || 1;
  let travel = 0;
  let height = mHeight;

  if (actor.pose === "crawling") {
    travel = dir * 1.45;
  } else if (actor.pose === "running") {
    travel = dir * 2.1;
    height = 1.68;
  }

  const u = clamp01(shotProgress);
  return { pos: [base[0] + travel * u, base[1], base[2]], vx: travel, height };
}

export function buildAnchorRegistry(
  shot: Shot,
  worldAnchors: Record<string, V3>,
  shotProgress: number
): SceneAnchorRegistry {
  const reg: SceneAnchorRegistry = {};

  for (const [key, pos] of Object.entries(worldAnchors)) {
    reg[key] = { id: key, x: pos[0], y: pos[1], z: pos[2], height: 1.72, vx: 0, squadCount: 1 };
  }

  for (const a of shot.actors) {
    if (!a.visible) continue;
    const live = computeActorLivePos(a, worldAnchors, shotProgress);
    reg[a.id] = {
      id: a.id,
      x: live.pos[0],
      y: live.pos[1],
      z: live.pos[2],
      height: live.height,
      vx: live.vx,
      squadCount: Math.max(1, Math.min(5, a.count ?? 1)),
    };
  }

  const cut = worldAnchors.cutaway_center ?? worldAnchors.bridge_mid ?? worldAnchors.surface_mid ?? [0, 0, 0];
  reg.world_cutaway = { id: "world_cutaway", x: cut[0], y: cut[1], z: cut[2], height: 4.5, vx: 0, squadCount: 1 };

  const hp = worldAnchors.hero_prop ?? worldAnchors.surface_mid ?? [0, 0, -1.0];
  const hpf = worldAnchors.hero_prop_focus ?? [hp[0], hp[1] + 1.15, hp[2]];
  reg.hero_prop = { id: "hero_prop", x: hpf[0], y: hp[1], z: hpf[2], height: 2.1, vx: 0, squadCount: 1 };
  reg.hero_prop_focus = { id: "hero_prop_focus", x: hpf[0], y: hpf[1], z: hpf[2], height: 1.0, vx: 0, squadCount: 1 };

  return reg;
}

export function shotIndexAt(episode: Episode, f: number): number {
  const shots = episode.shots;
  let idx = 0;
  for (let i = 0; i < shots.length; i++) {
    if (f >= shots[i].start_frame) idx = i;
  }
  return idx;
}

function lookupEntity(
  id: string | null | undefined,
  reg: SceneAnchorRegistry,
  shot: Shot
): EntityAnchor {
  // Always prefer real visible actor when target_id is invalid or missing
  if (id && reg[id]) {
    if (id !== "prop_rig" || !shot.actors.length) return reg[id];
  }
  const firstVis = shot.actors.find((a) => a.visible);
  if (firstVis && reg[firstVis.id]) return reg[firstVis.id];
  return reg.world_cutaway ?? Object.values(reg)[0] ?? { id: "origin", x: 0, y: 0, z: 0, height: 1.72, vx: 0, squadCount: 1 };
}

export function evaluateCamera(
  episode: Episode,
  worldAnchors: Record<string, V3>,
  f: number,
  heroPropSize?: { width: number; height: number }
): { cam: Cam; dof: DofTarget; shotIndex: number; shotProgress: number; registry: SceneAnchorRegistry } {
  const idx = shotIndexAt(episode, f);
  const shot = episode.shots[idx];
  const prevShot = idx > 0 ? episode.shots[idx - 1] : null;
  const dur = Math.max(1, shot.end_frame - shot.start_frame);
  const localF = Math.max(0, f - shot.start_frame);
  const prog = clamp01(localF / dur);
  const s = smoother(prog);

  const registry = buildAnchorRegistry(shot, worldAnchors, prog);
  const primary = lookupEntity(shot.target_id, registry, shot);
  const secondary = shot.secondary_target_id
    ? lookupEntity(shot.secondary_target_id, registry, shot)
    : shot.actors.length >= 2
      ? lookupEntity(shot.actors.find((a) => a.visible && a.id !== primary.id)?.id, registry, shot)
      : null;

  let pos: V3;
  let look: V3;
  let fov = 38;
  let roll = 0;
  let cInf = 8;
  let pushRate = 0.0018;
  let focusPos: V3 = [primary.x, primary.y + primary.height * 0.72, primary.z];

  const squadExtra = Math.max(0, primary.squadCount - 1);
  // Deterministic alternating angle sign + active actor metadata for rich shot/reverse-shot cinema framing
  const primaryActor = shot.actors.find((a) => a.visible && a.id === primary.id) ?? shot.actors.find((a) => a.visible);
  const altSign = idx % 2 === 0 ? 1 : -1;
  const facingSign = primaryActor?.facing ? Math.sign(primaryActor.facing) : altSign;
  const expr = primaryActor?.expression ?? "neutral";
  const isPowerAngle =
    shot.voice === "character_boss" ||
    expr === "proud" ||
    expr === "smug" ||
    expr === "scheming" ||
    expr === "angry";
  const isComedyPunch =
    expr === "shocked" ||
    expr === "panic" ||
    expr === "crying_laughing" ||
    expr === "laughing";
  const isArenaCut =
    !!prevShot &&
    (prevShot.arena_id || episode.world_config?.custom_arena || "") !==
      (shot.arena_id || episode.world_config?.custom_arena || "");

  switch (shot.shot_type) {
    case "closeup_head": {
      // Dynamic 3/4 portrait closeup: power low-angle for bosses/smug, snappy reaction punch-in for shock/laughs,
      // alternating shot/reverse-shot angle so consecutive closeups never look copy-pasted.
      const headCenterY = primary.y + Math.max(0.65, primary.height * 0.72);
      const baseDist = 3.85 + squadExtra * 0.95;
      const punchU = smoother(clamp01(localF / 9));
      const dist = isComedyPunch
        ? lerp(baseDist * 1.07, baseDist * 0.91, punchU)
        : isPowerAngle
          ? baseDist * 0.95
          : baseDist;
      fov = isComedyPunch ? 39 : 37;
      const halfH = dist * Math.tan((fov * Math.PI) / 360);
      const lookY = headCenterY - halfH * 0.08;
      // Subtle 3/4 camera angle biased toward the speaker's open side
      const sideBias = facingSign * 0.24;
      const orbitX = lerp(sideBias - altSign * 0.12, sideBias + altSign * 0.14, s);
      const camLiftY = isPowerAngle ? -0.14 : isComedyPunch ? 0.04 : 0.08;
      pos = [primary.x + orbitX, lookY + camLiftY, primary.z + dist];
      look = [primary.x, lookY, primary.z];
      roll = isComedyPunch ? altSign * lerp(0.022, 0.008, punchU) : isPowerAngle ? -facingSign * 0.01 : 0;
      cInf = 9.0;
      pushRate = expr === "sweating" || expr === "deadpan" || expr === "skeptical" ? 0.003 : 0.002;
      focusPos = [primary.x, headCenterY, primary.z];
      break;
    }

    case "medium_action": {
      // Cinematic 3/4 arc with depth parallax; energetic hook push-in on Shot 1 for instant retention
      const torsoY = primary.y + Math.max(0.55, primary.height * 0.54);
      fov = 40;
      const minPropDist =
        heroPropSize && shot.target_id === "hero_prop"
          ? minDistForProp(fov, heroPropSize.width, heroPropSize.height)
          : 0;
      const baseDist = Math.max(5.25 + squadExtra * 1.05, minPropDist);
      const hookU = idx === 0 ? smoother(clamp01(localF / 12)) : 1;
      const dist = idx === 0 ? lerp(baseDist * 1.08, baseDist * 0.96, hookU) : baseDist;
      const halfH = dist * Math.tan((fov * Math.PI) / 360);
      const lookY = torsoY - halfH * 0.06;
      const orbitX = lerp(-0.34 * altSign, 0.34 * altSign, s);
      const elevY = isPowerAngle ? lerp(-0.04, 0.08, s) : lerp(0.28, 0.14, s);
      pos = [primary.x + orbitX, lookY + elevY, primary.z + dist];
      look = [primary.x, lookY, primary.z];
      cInf = 4.8;
      pushRate = 0.002;
      focusPos = [primary.x, torsoY, primary.z];
      break;
    }

    case "two_shot_connected": {
      // Speaker-weighted 3/4 conversational arc: fits BOTH subjects + props cleanly inside 9:16 portrait width
      // with subtle over-the-shoulder depth bias toward the active speaker!
      const a = primary;
      const b = secondary ?? primary;
      const midX = (a.x + b.x) * 0.5;
      const midY = (a.y + b.y) * 0.5 + Math.max(a.height, b.height) * 0.54;
      const midZ = (a.z + b.z) * 0.5;
      const spreadX = Math.abs(a.x - b.x);
      const maxSquad = Math.max(a.squadCount, b.squadCount);
      fov = 40;
      const halfNeed = spreadX * 0.5 + 0.85 + Math.max(0, maxSquad - 1) * 0.48;
      const dist = Math.max(4.95, Math.min(12.5, halfNeed / (0.80 * Math.tan((fov * Math.PI) / 360) * ASPECT)));
      const halfH = dist * Math.tan((fov * Math.PI) / 360);
      const lookY = midY + halfH * 0.06;
      const spkIsB = !!shot.speaker_id && shot.speaker_id === b.id && b.id !== a.id;
      const spkIsA = !!shot.speaker_id && shot.speaker_id === a.id && b.id !== a.id;
      const otsBias = spkIsA
        ? Math.sign(b.x - a.x || 1) * 0.36
        : spkIsB
          ? Math.sign(a.x - b.x || -1) * 0.36
          : 0;
      const subtleSlide = lerp(otsBias - 0.24 * altSign, otsBias + 0.24 * altSign, s);
      const lookBiasX = spkIsA ? lerp(midX, a.x, 0.14) : spkIsB ? lerp(midX, b.x, 0.14) : midX;
      pos = [midX + subtleSlide, lookY + lerp(0.18, 0.10, s), midZ + dist];
      look = [lookBiasX, lookY, midZ];
      cInf = 3.0;
      pushRate = 0.0018;
      focusPos = [lookBiasX, midY, midZ];
      break;
    }

    case "lateral_track": {
      const isTrainTrack = !!shot.world_fx?.train_move && primary.vx === 0;
      if (isTrainTrack) {
        const trainX = lerp(-4.5, 4.5, s);
        const centerY = primary.y + 1.15;
        fov = 42;
        pos = [trainX * 0.55, centerY + 1.45, primary.z + 8.4];
        look = [trainX * 0.72, centerY, primary.z];
        cInf = 2.0;
        pushRate = 0.0010;
        focusPos = look;
      } else {
        const dist = (primary.height < 1.0 ? 4.35 : 5.45) + squadExtra * 0.95;
        fov = 40;
        const halfW = dist * Math.tan((fov * Math.PI) / 360) * ASPECT;
        const dirSign = primary.vx !== 0 ? Math.sign(primary.vx) : 1;
        const leadX = primary.vx !== 0 ? dirSign * halfW * 0.12 : 0;
        const driftX = primary.vx === 0 ? lerp(-0.32, 0.32, s) : 0;
        const centerY = primary.y + Math.max(0.42, primary.height * 0.54);
        const oceanLift = episode.world === "ocean_vessel" ? 0.55 : 0;
        pos = [primary.x + leadX + driftX, centerY + 0.22 + oceanLift, primary.z + dist];
        look = [primary.x + leadX + driftX, centerY + oceanLift * 0.35, primary.z];
        cInf = 4.0;
        pushRate = 0.0012;
        focusPos = [primary.x, centerY, primary.z];
      }
      break;
    }

    case "crane_cutaway": {
      const hasCutaway = !!worldAnchors.cutaway_center;
      const surf = worldAnchors.surface_mid ?? worldAnchors.bridge_mid ?? [primary.x, primary.y, primary.z];
      fov = 43;
      if (hasCutaway) {
        const cut = worldAnchors.cutaway_center;
        const startPos: V3 = [surf[0], surf[1] + 1.35, surf[2] + 6.4];
        const endPos: V3 = [cut[0], cut[1] + 0.35, cut[2] + 11.4];
        const startLook: V3 = [surf[0], surf[1] + 0.85, surf[2] - 0.4];
        const endLook: V3 = [cut[0], cut[1] + 0.1, cut[2] - 0.5];
        pos = lerp3(startPos, endPos, s);
        look = lerp3(startLook, endLook, s);
      } else {
        const startPos: V3 = [surf[0] - 0.5, surf[1] + 1.55, surf[2] + 6.0];
        const endPos: V3 = [surf[0] + 0.9, surf[1] + 3.4, surf[2] + 11.2];
        const startLook: V3 = [surf[0], surf[1] + 0.95, surf[2]];
        const endLook: V3 = [surf[0], surf[1] + 0.55, surf[2] - 0.4];
        pos = lerp3(startPos, endPos, s);
        look = lerp3(startLook, endLook, s);
      }
      cInf = 0;
      pushRate = 0.0;
      focusPos = look;
      break;
    }

    case "whip_pan": {
      const fromRef = shot.secondary_target_id ?? prevShot?.target_id;
      const fromEnt = fromRef && registry[fromRef] ? registry[fromRef] : { ...primary, x: primary.x - 1.6, squadCount: 1 };
      const panU = smoother(clamp01(localF / 14));
      fov = 40;
      const isHeroTarget = shot.target_id === "hero_prop";
      const minPropDist =
        isHeroTarget && heroPropSize
          ? minDistForProp(fov, heroPropSize.width, heroPropSize.height) + 0.85
          : 0;
      const dist = Math.max(isHeroTarget ? 5.9 : 4.95, 4.95 + squadExtra * 1.05, minPropDist);
      const fromY = fromEnt.y + fromEnt.height * 0.62;
      const toY = primary.y + primary.height * 0.62;
      const curX = lerp(fromEnt.x, primary.x, panU);
      const curY = lerp(fromY, toY, panU);
      const curZ = lerp(fromEnt.z, primary.z, panU);
      // Clamp camera Z strictly in front of backdrop/walls so whip_pan never clips inside solid walls
      const safeCamZ = Math.max(curZ + dist, primary.z + 4.85, 2.6);
      pos = [curX + 0.10, curY + 0.14, safeCamZ];
      look = [curX, curY, curZ];
      roll = Math.sin(Math.PI * panU) * (primary.x >= fromEnt.x ? -0.035 : 0.035);
      cInf = 5.5;
      pushRate = 0.0018;
      focusPos = [curX, curY, curZ];
      break;
    }

    case "impact_shake": {
      const targetY = primary.y + Math.max(0.55, primary.height * 0.62);
      const baseDist = 4.6 + squadExtra * 1.0;
      const snapU = smoother(clamp01(localF / 5));
      const dist = lerp(baseDist * 1.06, baseDist * 0.92, snapU);
      fov = 40;
      pos = [primary.x - 0.14 * altSign, targetY + 0.12, primary.z + dist];
      look = [primary.x, targetY, primary.z];
      roll = 0.026 * altSign;
      cInf = 5.5;
      pushRate = 0.002;
      focusPos = [primary.x, targetY, primary.z];
      break;
    }

    case "prop_rig": {
      const bg = worldAnchors.surface_mid ?? worldAnchors.bridge_mid ?? [primary.x, primary.y, primary.z];
      fov = 40;
      pos = [bg[0] + lerp(-0.24, 0.24, s), bg[1] + 1.65, bg[2] + 5.8];
      look = [bg[0], bg[1] + 1.35, bg[2] - 1.2];
      cInf = 11;
      pushRate = 0.0016;
      focusPos = look;
      break;
    }

    case "bullet_cam": {
      const centerY = primary.y + primary.height * 0.65;
      fov = 39;
      const minPropDist =
        heroPropSize && shot.target_id === "hero_prop"
          ? minDistForProp(fov, heroPropSize.width, heroPropSize.height)
          : 0;
      const dist = Math.max(4.45, minPropDist);
      pos = [primary.x - 0.35, centerY + 0.12, primary.z + dist];
      look = [primary.x + 0.15, centerY, primary.z];
      roll = -0.028;
      cInf = 8.5;
      pushRate = 0.0022;
      focusPos = [primary.x, centerY, primary.z];
      break;
    }

    case "closeup_prop_action": {
      const hpFocus = registry.hero_prop_focus ?? registry.hero_prop ?? primary;
      const isMech = shot.prop_state === "mechanism_closeup";
      const isDrama = shot.prop_state === "twist_reveal" || shot.prop_state === "tension_peak";
      const centerY = registry.hero_prop_focus ? hpFocus.y : (hpFocus.y + Math.max(0.8, hpFocus.height * 0.56));
      // Keep hero prop framed cleanly above bottom 19% captions without excessive empty foreground floor
      const lookY = centerY + (isMech ? 0.04 : 0.06);
      fov = isMech ? 36 : 38;
      const minPropDist = heroPropSize ? minDistForProp(fov, heroPropSize.width, heroPropSize.height) : 0;
      const dist = Math.max(isMech ? 3.25 : 4.05, minPropDist);
      // 3/4 hero orbit reveals 3D depth & bevels instead of flat front-on framing
      const sweepX = lerp(-0.44 * altSign, 0.44 * altSign, s);
      const sweepY = lerp(0.28, 0.12, s);
      pos = [hpFocus.x + sweepX, centerY + sweepY, hpFocus.z + dist];
      look = [hpFocus.x, lookY, hpFocus.z];
      roll = isDrama ? altSign * lerp(0.024, 0.0, s) : 0;
      cInf = isMech ? 10.5 : 9.2;
      pushRate = isDrama ? 0.0028 : 0.0022;
      focusPos = [hpFocus.x, centerY, hpFocus.z];
      break;
    }

    case "dutch_twist": {
      const hp = registry.hero_prop ?? primary;
      const centerY = hp.y + Math.max(0.75, hp.height * 0.55);
      fov = 41;
      const minPropDist = heroPropSize ? minDistForProp(fov, heroPropSize.width, heroPropSize.height) : 0;
      const baseDist = Math.max(5.1, minPropDist);
      const isDeckZoomIntro =
        episode.hero_prop === "dazzle_zebra_ship" &&
        shot.id === "s01" &&
        shot.actors.length >= 2;
      if (isDeckZoomIntro) {
        // Start wide showing full painted zebra warship, then zoom smoothly into the deck where both actors talk!
        const dist = lerp(baseDist * 1.18, baseDist * 0.66, s);
        const lookY = lerp(centerY, hp.y + 1.55, s);
        pos = [hp.x + lerp(-0.35, 0.02, s), lerp(centerY + 0.55, hp.y + 1.72, s), hp.z + dist];
        look = [hp.x + 0.03, lookY, hp.z + lerp(0, 0.22, s)];
        roll = lerp(-0.045, 0.0, s);
        cInf = 3.5;
        pushRate = 0.0020;
        focusPos = [hp.x + 0.03, hp.y + 1.45, hp.z + 0.22];
      } else {
        const orbitX = lerp(-0.48, 0.36, s);
        pos = [hp.x + orbitX, centerY + 0.35, hp.z + baseDist];
        look = [hp.x, centerY - 0.05, hp.z];
        roll = lerp(-0.085, 0.045, s);
        cInf = 6.0;
        pushRate = 0.0020;
        focusPos = [hp.x, centerY, hp.z];
      }
      break;
    }

    case "vertical_dive": {
      const hp = registry.hero_prop ?? primary;
      const propW = heroPropSize?.width ?? 2.2;
      const propH = heroPropSize?.height ?? Math.max(1.6, hp.height);
      const centerY = hp.y + Math.max(0.7, propH * 0.52);
      const isAbyss =
        shot.target_id !== "hero_prop" &&
        (episode.world_config?.facility_mode === "exhibition_shaft" ||
          episode.world_config?.ocean_mode === "dam_reservoir" ||
          episode.world_config?.city_mode === "skyscraper_core" ||
          episode.world === "canyon_bridge");
      if (isAbyss) {
        // Dramatic downward plunge from shaft/edge overlooking abyss below (non-hero_prop shots only)
        const edge = worldAnchors.cliff_edge ?? [hp.x - 0.8, 3.2, hp.z + 2.6];
        fov = 45;
        pos = [edge[0] + lerp(-0.2, 0.25, s), lerp(3.4, 2.2, s), hp.z + lerp(3.8, 2.9, s)];
        look = [hp.x, lerp(-0.6, -4.2, s), hp.z - 0.4];
        cInf = 2.5;
        pushRate = 0.0010;
        focusPos = [hp.x, 0.2, hp.z];
      } else {
        // Bounding-box clamped vertical crane dive that always settles squarely on the prop/target center
        fov = 42;
        const minPropDist = minDistForProp(fov, propW, propH);
        const startDist = Math.max(6.2, minPropDist + 1.25);
        const endDist = Math.max(4.85, minPropDist + 0.25);
        const topLift = Math.min(3.4, Math.max(1.45, propH * 0.85));
        const rawPosY = lerp(centerY + topLift, centerY + 0.22, s);
        const clampedPosY = Math.max(centerY + 0.18, Math.min(centerY + propH + 1.4, rawPosY));
        const clampedLookY = Math.max(hp.y + 0.3, Math.min(centerY + propH * 0.35, lerp(centerY + 0.45, centerY - 0.04, s)));
        const clampedZ = Math.max(hp.z + lerp(startDist, endDist, s), hp.z + 4.65);
        pos = [hp.x + lerp(0.32, -0.14, s), clampedPosY, clampedZ];
        look = [hp.x, clampedLookY, hp.z];
        cInf = 5.0;
        pushRate = 0.0014;
        focusPos = [hp.x, centerY, hp.z];
      }
      break;
    }
  }

  // Apply user-controlled / AI-directed camera distance pull-back multiplier (episode + shot level)
  const scaleFactor = Math.max(0.6, Math.min(2.2, (episode.camera_scale ?? 1.0) * (shot.camera_scale ?? 1.0)));
  if (Math.abs(scaleFactor - 1.0) > 0.001 && shot.shot_type !== "prop_rig") {
    pos = [
      look[0] + (pos[0] - look[0]) * scaleFactor,
      look[1] + (pos[1] - look[1]) * scaleFactor,
      look[2] + (pos[2] - look[2]) * scaleFactor,
    ];
  }
  if (shot.camera_offset && shot.camera_offset.length === 3) {
    pos = [pos[0] + shot.camera_offset[0], pos[1] + shot.camera_offset[1], pos[2] + shot.camera_offset[2]];
  }

  // Crisp 10-frame settle push when cutting to a brand-new custom arena location
  const arenaCutFactor = isArenaCut ? lerp(1.045, 1.0, smoother(clamp01(localF / 10))) : 1.0;
  const k = Math.exp(-pushRate * localF) * arenaCutFactor;
  let cam = dolly(pos, look, k, fov, roll);

  // Subtle deterministic handheld cinema micro-breathing (disabled on text-heavy prop_rig & crane_cutaway)
  if (shot.shot_type !== "prop_rig" && shot.shot_type !== "crane_cutaway") {
    const tSec = f / (episode.fps || 30);
    const breathX = Math.sin(tSec * 1.45 + idx * 1.7) * 0.014;
    const breathY = Math.cos(tSec * 1.15 + idx * 2.3) * 0.010;
    cam = {
      ...cam,
      pos: [cam.pos[0] + breathX, cam.pos[1] + breathY, cam.pos[2]],
    };
  }

  let kickStart: number | null = null;
  if (shot.shot_type === "impact_shake" || shot.rig?.type === "explosion_climax") {
    kickStart = shot.start_frame + (shot.rig?.type === "explosion_climax" ? 2 : 0);
  } else if (shot.sfx === "vine_boom" || shot.sfx === "cannon_boom" || shot.sfx === "explosion_big") {
    kickStart = shot.start_frame;
  }

  const kick = impactOffset(f, kickStart, shot.rig?.type === "explosion_climax" ? 1.55 : 0.95);
  if (kick !== 0) {
    const dx = cam.look[0] - cam.pos[0];
    const dy = cam.look[1] - cam.pos[1];
    const dz = cam.look[2] - cam.pos[2];
    const L = Math.hypot(dx, dy, dz);
    const h = Math.hypot(dx, dz) || 1;
    const m = (3.2 / 640) * Math.tan((cam.fov * Math.PI) / 360) * L * kick;
    cam = {
      ...cam,
      look: [cam.look[0] - (dz / h) * m, cam.look[1] + 0.55 * m, cam.look[2] + (dx / h) * m],
      roll: cam.roll + kick * 0.005,
    };
  }

  return { cam, dof: { cInf, focus: focusPos }, shotIndex: idx, shotProgress: prog, registry };
}

export function evaluateStrictMouth(shot: Shot, actorId: string, f: number): { mouth: MouthState; speaking: boolean } {
  if (shot.voice === "narrator") return { mouth: "closed", speaking: false };
  if (!shot.speaker_id || shot.speaker_id !== actorId) return { mouth: "closed", speaking: false };
  if (f < shot.start_frame || f > shot.end_frame) return { mouth: "closed", speaking: false };

  if (shot.words.length > 0) {
    const active = shot.words.find((w) => f >= w.start_frame && f <= w.end_frame);
    if (!active) return { mouth: "closed", speaking: false };
    const span = Math.max(1, active.end_frame - active.start_frame);
    const local = f - active.start_frame;
    const prog = local / span;
    if (prog < 0.14 || prog > 0.9) return { mouth: "mid", speaking: true };
    const openVowel = /[aeiouy]{1,2}/i.test(active.word) && active.word.length >= 3;
    return { mouth: openVowel && Math.floor(local / 3) % 2 === 0 ? "wide" : "mid", speaking: true };
  }
  const cyc = (f - shot.start_frame) % 6;
  return { mouth: cyc < 2 ? "mid" : cyc < 4 ? "wide" : "closed", speaking: true };
}

export function getActorSwapFrames(episode: Episode): Record<string, number[]> {
  const map: Record<string, number[]> = {};
  const last: Record<string, string> = {};
  for (const s of episode.shots) {
    for (const a of s.actors) {
      if (!map[a.id]) map[a.id] = [];
      if (last[a.id] && last[a.id] !== a.expression) {
        map[a.id].push(s.start_frame);
      }
      last[a.id] = a.expression;
    }
  }
  return map;
}
