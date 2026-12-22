// Complete Three.js Viral Storytelling World:
//   - 6 modular procedural 3D worlds (buildStoryWorld)
//   - 7 scene/prop/FX rigs (StoryRigsManager) with dynamic foreground prop autofocus
//   - Real-time Scene Anchor Registry + moving actors (crawling / running) + multi-character squads (count 1..5)
//   - Strict speaker-only lip-sync (ZERO ghost mouth movement when voice === "narrator")
import * as THREE from "three";
import { type LightPreset } from "./lights";
import { resolveVisualTheme } from "./themes";
import type { GradeParams } from "./grade";
import { CHAR, TONE, untone } from "./shade";
import { NOINK } from "../post/ink";
import { cloudHD } from "../sets/paint";
import { V } from "../sets/build";
import { buildStoryWorld } from "../worlds";
import {
  DEFAULT_ARENA_ANCHORS,
  buildCustomArenaInstance,
  type CustomArenaBlueprint,
  type CustomArenaInstance,
} from "../worlds/CustomArenaRenderer";
import type { BuiltWorld } from "../worlds/types";
import { buildHeroProp, type HeroPropInstance } from "../props/HeroPropRegistry";
import { assembleCustomAssetGroup, getCustomAsset, type BuiltCustomProp } from "../props/CustomAssetRenderer";
import { StoryRigsManager } from "../rigs";
import { Actor, Fx, Pool, buildCastStage, isBurstSfx, type ActorFrameInput } from "../characters/cast";
import {
  computeActorLivePos,
  evaluateActorMotion,
  evaluateCamera,
  evaluateStrictMouth,
  getActorSwapFrames,
  resolveWorldAnchor,
  shotIndexAt,
  type DofTarget,
  type MotionEval,
} from "../director";
import type { CastRole, Episode, LightingPreset } from "../../schema/episode.schema";

// Symmetric, non-overlapping formation offsets when an actor spawns as a synchronized squad (count: 1..5)
function getSquadOffset(si: number, count: number): [number, number] {
  const tables: Record<number, [number, number][]> = {
    1: [[0, 0]],
    2: [[-0.58, 0], [0.58, -0.05]],
    3: [[0, 0], [-0.95, -0.22], [0.95, -0.22]],
    4: [[-0.58, 0], [0.58, 0], [-1.22, -0.38], [1.22, -0.38]],
    5: [[0, 0], [-0.82, -0.22], [0.82, -0.22], [-1.52, -0.48], [1.52, -0.48]],
  };
  const row = tables[Math.max(1, Math.min(5, count))] ?? tables[5];
  return row[si] ?? [0, 0];
}

const VALID_LIGHTING_PRESETS = new Set<LightingPreset>([
  "day",
  "golden",
  "indoor_warm",
  "office_cool",
  "night_moon",
]);

function isValidHexColor(hex: string | undefined | null): hex is string {
  return typeof hex === "string" && /^#[0-9a-fA-F]{3,6}$/.test(hex.trim());
}

type AerialBomberRig = {
  group: THREE.Group;
  props: THREE.Object3D[];
  clouds: THREE.Object3D[];
};

function buildAerialBomberRig(parent: THREE.Group): AerialBomberRig {
  const group = new THREE.Group();
  group.name = "universal_aerial_bomber_rig";
  group.visible = false;

  const hullMat = new THREE.MeshStandardMaterial({ color: "#4b5563", roughness: 0.55, metalness: 0.25 });
  const wingMat = new THREE.MeshStandardMaterial({ color: "#374151", roughness: 0.58, metalness: 0.22 });
  const trimMat = new THREE.MeshStandardMaterial({ color: "#94a3b8", roughness: 0.35, metalness: 0.4 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: "#bae6fd",
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.52,
  });
  const propMat = new THREE.MeshStandardMaterial({ color: "#111827", roughness: 0.4, metalness: 0.3 });
  const roundelMat = new THREE.MeshStandardMaterial({ color: "#dc2626", roughness: 0.5 });

  // Fuselage hull underneath & around the pilot's waist (pilot stands/sits cleanly inside open cockpit)
  const fuselage = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.88, 2.75), hullMat);
  fuselage.position.set(0, 0.34, -0.35);
  fuselage.castShadow = true;
  fuselage.receiveShadow = true;
  group.add(fuselage);

  // Nose cone & side cockpit rim bolsters
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.56, 0.9, 12).rotateX(Math.PI / 2), trimMat);
  nose.position.set(0, 0.42, 1.38);
  group.add(nose);

  for (const sgn of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 1.45), trimMat);
    rim.position.set(sgn * 0.56, 0.84, 0.05);
    group.add(rim);
  }

  // Front angled cockpit windshield frame (keeps pilot's face & binoculars 100% unobstructed)
  const cowl = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.22, 0.45), wingMat);
  cowl.position.set(0, 0.84, 0.82);
  group.add(cowl);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.42, 0.06), glassMat);
  windshield.position.set(0, 1.06, 0.78);
  windshield.rotation.x = -0.35;
  group.add(windshield);

  // Sweeping twin bomber wings + tail stabilizer
  const wing = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.14, 1.35), wingMat);
  wing.position.set(0, 0.48, -0.15);
  wing.castShadow = true;
  group.add(wing);

  for (const sgn of [-1, 1]) {
    const roundel = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.03, 18), roundelMat);
    roundel.position.set(sgn * 2.55, 0.56, -0.15);
    group.add(roundel);
  }

  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.85), wingMat);
  tailFin.position.set(0, 1.15, -1.55);
  group.add(tailFin);
  const tailWing = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.1, 0.58), wingMat);
  tailWing.position.set(0, 0.72, -1.58);
  group.add(tailWing);

  // Twin engine nacelles + spinning propellers
  const props: THREE.Object3D[] = [];
  for (const sgn of [-1, 1]) {
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 1.15, 12).rotateX(Math.PI / 2), trimMat);
    nacelle.position.set(sgn * 1.55, 0.46, 0.25);
    group.add(nacelle);
    const hub = new THREE.Group();
    hub.position.set(sgn * 1.55, 0.46, 0.86);
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.04), propMat);
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.95, 0.04), propMat);
    hub.add(blade1, blade2);
    group.add(hub);
    props.push(hub);
  }

  // Passing clouds below the bomber so it clearly reads as flying high above the ocean/ground
  const cloudMat = new THREE.MeshBasicMaterial({ color: "#f1f5f9", transparent: true, opacity: 0.72 });
  const clouds: THREE.Object3D[] = [];
  for (let i = 0; i < 6; i++) {
    const cg = new THREE.Group();
    const c1 = new THREE.Mesh(new THREE.SphereGeometry(0.65 + (i % 2) * 0.2, 10, 8), cloudMat);
    c1.scale.set(1.8, 0.45, 1.1);
    cg.add(c1);
    cg.position.set(((i % 3) - 1) * 2.8, -1.15 - (i % 2) * 0.45, -1.5 - i * 1.1);
    cg.layers.set(NOINK);
    group.add(cg);
    clouds.push(cg);
  }

  parent.add(group);
  return { group, props, clouds };
}

export class ComedyWorld {
  root = new THREE.Group();
  private episode: Episode;
  private storyWorld: BuiltWorld;
  private customArenas = new Map<string, CustomArenaInstance>();
  private defaultWorldGroup = new THREE.Group();
  private hasBuiltInShell = false;
  private customSkyBg = new THREE.Color();
  private defaultHeroBasePos = new THREE.Vector3();
  private aerialBomber: AerialBomberRig;
  private heroProp: HeroPropInstance;
  private extraPropPool = new Map<string, BuiltCustomProp>();
  private rigs: StoryRigsManager;
  private castMap = new Map<string, CastRole>();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private sky: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#b8d0ec", 25, 300);
  private clouds: THREE.Mesh[] = [];
  private sunCache = new Map<string, THREE.Vector3>();
  private swapFramesByActor: Record<string, number[]>;

  constructor(episode: Episode) {
    this.episode = episode;
    const R = this.root;
    const theme = resolveVisualTheme(episode.visual_theme, episode.lighting, episode.lighting);
    const L = theme.light;
    const K = theme.look;

    for (const c of episode.cast) this.castMap.set(c.id, c);

    // 5-stop elevation sky sphere (NOINK)
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        c0: { value: new THREE.Color() },
        c1: { value: new THREE.Color() },
        c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() },
        c4: { value: new THREE.Color() },
        e: { value: new THREE.Vector4() },
      },
      vertexShader:
        "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(600, 36, 20), this.skyMat);
    this.sky.renderOrder = -1;
    this.sky.frustumCulled = false;
    this.sky.layers.set(NOINK);
    R.add(this.sky);

    const cloudMaps = [0, 1, 2, 3].map((k) => cloudHD(k, K.cloud));
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI * 0.8 + (i / 5) * Math.PI * 0.6;
      const d = 180 + (i % 3) * 35;
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({
          map: cloudMaps[i % 4],
          color: new THREE.Color(1.05, 1.05, 1.05),
          transparent: true,
          depthWrite: false,
          fog: false,
        })
      );
      const w = 48 + (i % 3) * 14;
      m.position.set(Math.cos(a) * d, 32 + (i % 3) * 12, Math.sin(a) * d);
      m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK);
      this.clouds.push(m);
      R.add(m);
    }

    this.hemi = new THREE.HemisphereLight(L.sky, L.ground, L.hemiI);
    this.sun = new THREE.DirectionalLight(L.sunCol, L.sunI);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    R.add(this.hemi, this.sun, this.sun.target);

    // Pre-build & memoize ALL custom arenas referenced by world_config.custom_arena + every shot.arena_id ONCE.
    // Never rebuild Three.js meshes on shot cuts — only toggle group.visible per frame.
    const inlineArenas = episode.custom_arenas as Record<string, CustomArenaBlueprint> | undefined;
    const defaultCustomId = (episode.world_config?.custom_arena || "").trim();
    const neededArenaIds = new Set<string>();
    if (defaultCustomId) neededArenaIds.add(defaultCustomId);
    for (const sh of episode.shots) {
      const sid = (sh.arena_id || "").trim();
      if (sid) neededArenaIds.add(sid);
    }
    for (const aid of neededArenaIds) {
      const inst = buildCustomArenaInstance(aid, episode.world, R, inlineArenas);
      if (inst) {
        inst.group.visible = false;
        this.customArenas.set(aid, inst);
      }
    }

    const defaultCustomInst = defaultCustomId ? (this.customArenas.get(defaultCustomId) ?? null) : null;
    if (defaultCustomInst) {
      defaultCustomInst.group.visible = true;
      this.storyWorld = defaultCustomInst.world;
      this.hasBuiltInShell = false;
    } else {
      this.defaultWorldGroup.name = "default_story_world";
      R.add(this.defaultWorldGroup);
      this.storyWorld = buildStoryWorld(episode.world, episode.world_config, this.defaultWorldGroup);
      this.hasBuiltInShell = true;
    }

    // Apply subtle 35% theme palette tint to built-in world shell geometry only (never custom arenas or heroProp),
    // deduplicating shared materials so reused MeshLambertMaterials are never multi-tinted.
    const wallC = new THREE.Color(theme.wallTint);
    const ugC = theme.undergroundTint ? new THREE.Color(theme.undergroundTint) : null;
    const tintedMats = new Map<THREE.Material, "wall" | "ug">();
    if (this.hasBuiltInShell) this.defaultWorldGroup.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mat = obj.material;
      if (mat instanceof THREE.MeshLambertMaterial) {
        const box = new THREE.Box3().setFromObject(obj);
        const zone: "wall" | "ug" = ugC && box.max.y < -0.5 ? "ug" : "wall";
        const prev = tintedMats.get(mat);
        if (prev === zone) return;
        if (prev && prev !== zone) {
          // Shared material spans both zones: clone before applying the other tint
          const cloned = mat.clone();
          const tint = zone === "ug" && ugC ? ugC : wallC;
          cloned.color.lerp(cloned.color.clone().multiply(tint), 0.35);
          obj.material = cloned;
          tintedMats.set(cloned, zone);
          return;
        }
        const tint = zone === "ug" && ugC ? ugC : wallC;
        mat.color.lerp(mat.color.clone().multiply(tint), 0.35);
        tintedMats.set(mat, zone);
      }
    });

    this.heroProp = buildHeroProp(episode.hero_prop, episode.world, R, theme.accentColor);
    this.defaultHeroBasePos.copy(this.heroProp.basePos);
    this.aerialBomber = buildAerialBomberRig(R);
    if (this.heroProp.cutawayPanels?.length) {
      this.storyWorld.cutawayPanels.push(...this.heroProp.cutawayPanels);
    }
    if (this.heroProp.thermalTargets?.length) {
      this.storyWorld.thermalTargets.push(...this.heroProp.thermalTargets);
    }
    this.storyWorld.anchors.hero_prop = [
      this.heroProp.basePos.x,
      this.heroProp.basePos.y,
      this.heroProp.basePos.z,
    ];

    // Pre-instantiate any per-shot custom 3D extra_props referenced in episode shots
    for (const sh of episode.shots) {
      for (const epProp of sh.extra_props ?? []) {
        const key = `${sh.id}::${epProp.asset_id}::${(epProp.pos ?? [0, 0, 0]).join(",")}`;
        if (this.extraPropPool.has(key)) continue;
        const bp = getCustomAsset(epProp.asset_id);
        if (!bp) continue;
        const built = assembleCustomAssetGroup(bp);
        const [px, py, pz] = epProp.pos ?? [0, 0, -1.2];
        built.group.position.set(px, py, pz);
        built.group.scale.setScalar(epProp.scale ?? 1.0);
        built.group.rotation.y = epProp.rot_y ?? 0;
        built.group.visible = false;
        R.add(built.group);
        this.extraPropPool.set(key, built);
      }
    }

    this.rigs = new StoryRigsManager(R, this.storyWorld);
    this.swapFramesByActor = getActorSwapFrames(episode);
  }

  private resolveMountWorldPos(
    mountTo: string,
    mountPoint: string | null | undefined,
    mountOffset: [number, number, number] | null | undefined,
    shot: Episode["shots"][number]
  ): [number, number, number] | null {
    let targetRoot: THREE.Object3D | null = null;
    if (mountTo === "hero_prop") {
      if (!this.heroProp.group.visible) return null;
      targetRoot = this.heroProp.group;
    } else {
      for (const epProp of shot.extra_props ?? []) {
        if (epProp.asset_id !== mountTo) continue;
        const key = `${shot.id}::${epProp.asset_id}::${(epProp.pos ?? [0, 0, 0]).join(",")}`;
        const inst = this.extraPropPool.get(key);
        if (inst && inst.group.visible) {
          targetRoot = inst.group;
          break;
        }
      }
    }
    if (!targetRoot) return null;

    targetRoot.updateMatrixWorld(true);
    const wp = new THREE.Vector3();
    const mounts =
      targetRoot.userData?.mounts ??
      (targetRoot.children[0]?.userData?.mounts as Record<string, unknown> | undefined);

    if (mountPoint && mounts && mounts[mountPoint] != null) {
      const mp = mounts[mountPoint];
      if (mp instanceof THREE.Object3D) {
        mp.updateMatrixWorld(true);
        mp.getWorldPosition(wp);
      } else if (mp instanceof THREE.Vector3) {
        wp.copy(mp).applyMatrix4(targetRoot.matrixWorld);
      } else if (Array.isArray(mp) && mp.length === 3) {
        wp.set(Number(mp[0]), Number(mp[1]), Number(mp[2])).applyMatrix4(targetRoot.matrixWorld);
      } else {
        targetRoot.getWorldPosition(wp);
      }
    } else {
      targetRoot.getWorldPosition(wp);
    }

    if (mountOffset && mountOffset.length === 3) {
      wp.x += mountOffset[0];
      wp.y += mountOffset[1];
      wp.z += mountOffset[2];
    }
    return [wp.x, wp.y, wp.z];
  }

  private mergedAnchors(
    shot?: Episode["shots"][number],
    shotProgress = 0,
    timeSec = 0,
    motionOut?: Map<string, MotionEval>,
    baseAnchorsOverride?: Record<string, [number, number, number]>
  ): Record<string, [number, number, number]> {
    const out: Record<string, [number, number, number]> = { ...(baseAnchorsOverride ?? this.storyWorld.anchors) };
    if (this.heroProp.dynamicAnchors) {
      for (const [k, v] of Object.entries(this.heroProp.dynamicAnchors)) {
        out[k] = [v.x, v.y, v.z];
      }
    }
    // Live moving hero_prop tracking via userData.motionTarget (or live world position)
    this.heroProp.group.updateMatrixWorld(true);
    const mt =
      this.heroProp.group.userData?.motionTarget ??
      this.heroProp.group.children[0]?.userData?.motionTarget;
    if (mt instanceof THREE.Object3D) {
      const mwp = new THREE.Vector3();
      mt.updateMatrixWorld(true);
      mt.getWorldPosition(mwp);
      out.hero_prop = [mwp.x, mwp.y, mwp.z];
    }
    const ft = this.heroProp.focusTarget;
    out.hero_prop_focus = [ft.x, ft.y, ft.z];

    // Live world positions for mounted actors & physics/locomotion motions (feeds BOTH camera & actor staging!)
    if (shot) {
      const shotDurFrames = Math.max(1, shot.end_frame - shot.start_frame);
      for (const a of shot.actors) {
        if (a.visible === false) continue;
        let mountPos: [number, number, number] | null = null;
        if (a.mount_to) {
          mountPos = this.resolveMountWorldPos(a.mount_to, a.mount_point, a.mount_offset, shot);
          if (mountPos) {
            out[`__mounted_${a.id}`] = mountPos;
          }
        }
        if (a.motion && a.motion.type !== "idle") {
          const basePos: [number, number, number] = mountPos ?? resolveWorldAnchor(a.anchor, out);
          let detachOrigin: [number, number, number] | null = null;
          const dp = a.motion.detach_at_prog;
          if (dp != null && shotProgress >= dp && a.mount_to && !a.motion.from_pos) {
            // Deterministically sample prop's exact world position at detach_at_prog, then restore current frame!
            const detachTime = (shot.start_frame + dp * shotDurFrames) / this.episode.fps;
            if (a.mount_to === "hero_prop") {
              this.heroProp.update(detachTime, shot, dp);
              detachOrigin = this.resolveMountWorldPos(a.mount_to, a.mount_point, a.mount_offset, shot);
              this.heroProp.update(timeSec, shot, shotProgress);
            } else {
              for (const epProp of shot.extra_props ?? []) {
                if (epProp.asset_id !== a.mount_to) continue;
                const key = `${shot.id}::${epProp.asset_id}::${(epProp.pos ?? [0, 0, 0]).join(",")}`;
                const inst = this.extraPropPool.get(key);
                if (inst) {
                  inst.update(detachTime, shot, dp);
                  detachOrigin = this.resolveMountWorldPos(a.mount_to, a.mount_point, a.mount_offset, shot);
                  inst.update(timeSec, shot, shotProgress);
                  break;
                }
              }
            }
          }
          const ev = evaluateActorMotion(a, basePos, shotProgress, detachOrigin);
          out[`__motion_${a.id}`] = ev.pos;
          motionOut?.set(a.id, ev);
        }
      }
    }
    return out;
  }

  dispose(): void {
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose?.();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && typeof m.dispose === "function") m.dispose();
        }
      }
    });
  }

  get isIndoor(): boolean {
    return this.storyWorld.isIndoor;
  }

  private shotSun(
    shotIdx: number,
    activeArenaId: string,
    lightKey: LightingPreset,
    L: LightPreset,
    anchors: Record<string, [number, number, number]>
  ): THREE.Vector3 {
    const ck = `${shotIdx}|${activeArenaId}|${lightKey}`;
    let v = this.sunCache.get(ck);
    if (v) return v;
    const shot = this.episode.shots[shotIdx];
    const { cam } = evaluateCamera(this.episode, anchors, shot.start_frame);
    let fx = cam.look[0] - cam.pos[0];
    let fz = cam.look[2] - cam.pos[2];
    const fn = Math.hypot(fx, fz) || 1;
    fx /= fn;
    fz /= fn;
    const az = THREE.MathUtils.degToRad(L.az);
    const el = THREE.MathUtils.degToRad(L.el);
    const hx = fx * Math.cos(az) - fz * Math.sin(az);
    const hz = fz * Math.cos(az) + fx * Math.sin(az);
    v = new THREE.Vector3(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    this.sunCache.set(ck, v);
    return v;
  }

  private actor(i: number) {
    while (this.actors.length <= i) this.actors.push(new Actor(this.root));
    return this.actors[i];
  }

  private fx(i: number) {
    while (this.fxs.length <= i) this.fxs.push(new Fx(this.root));
    return this.fxs[i];
  }

  update(
    f: number,
    cam: THREE.PerspectiveCamera,
    scene: THREE.Scene
  ): { dof: DofTarget; activeLighting: LightingPreset; grade: GradeParams; gradeKey: string } {
    const ep = this.episode;
    const preIdx = shotIndexAt(ep, f);
    const preShot = ep.shots[preIdx];
    const preDur = Math.max(1, preShot.end_frame - preShot.start_frame);
    const preProg = Math.max(0, Math.min(1, (f - preShot.start_frame) / preDur));
    const timeSec = f / ep.fps;

    // Multi-Arena Switching (100% deterministic per frame):
    // Compute activeArenaId, toggle visibility across memoized arena groups, and update ONLY the active arena.
    const activeArenaId = (preShot.arena_id || ep.world_config?.custom_arena || "").trim();
    const activeCustom = activeArenaId ? (this.customArenas.get(activeArenaId) ?? null) : null;
    for (const [id, entry] of this.customArenas.entries()) {
      entry.group.visible = id === activeArenaId;
    }
    if (this.hasBuiltInShell) {
      this.defaultWorldGroup.visible = !activeCustom;
    }

    // Position hero_prop cleanly above the active arena's waterline/floor!
    // Built-in ocean_vessel puts water at y=-1.6 (so warships float at y=-1.55), whereas custom arenas put
    // water/ground at y=0. Dynamically syncing heroProp.basePos prevents warships from EVER submerging!
    if (activeCustom) {
      const caHp = activeCustom.def.anchors?.hero_prop;
      const hx = caHp ? caHp[0] : 0.0;
      const hy = Math.max(0.04, caHp ? caHp[1] : 0.04);
      const hz = caHp ? caHp[2] : -1.55;
      this.heroProp.basePos.set(hx, hy, hz);
      this.heroProp.group.position.set(hx, hy, hz);
    } else {
      this.heroProp.basePos.copy(this.defaultHeroBasePos);
      this.heroProp.group.position.copy(this.defaultHeroBasePos);
    }

    // Update active 3D arena + Hero Prop FIRST so live dynamicAnchors & focusTarget feed camera!
    if (activeCustom) {
      activeCustom.group.userData.update?.(timeSec, preShot, preProg);
    } else {
      this.storyWorld.update(timeSec, preShot, preProg);
    }
    this.heroProp.update(timeSec, preShot, preProg);

    // Universal Aerial Bomber Plane Rig: automatically mounts solo pilot/bomber shots (or scene_mode="plane_sky")
    // inside a 3D twin-engine bomber cockpit flying above the clouds (works in ALL worlds & custom arenas!).
    const visibleShotActors = preShot.actors.filter((a) => a.visible !== false);
    const isSoloPilotShot =
      visibleShotActors.length === 1 &&
      !visibleShotActors[0].mount_to &&
      (() => {
        const r = this.castMap.get(visibleShotActors[0].id);
        if (!r) return false;
        return r.outfit === "pilot_bomber" || /pilot|bomber|aviator/i.test(`${r.id} ${r.name}`);
      })();
    const showAerialBomber = preShot.scene_mode === "plane_sky" || isSoloPilotShot;
    this.aerialBomber.group.visible = showAerialBomber;
    let bomberFlightBobY = 0;
    if (showAerialBomber) {
      const pilotAct = visibleShotActors[0];
      const pilotBase = pilotAct
        ? resolveWorldAnchor(
            pilotAct.anchor,
            activeCustom
              ? { ...DEFAULT_ARENA_ANCHORS, ...this.storyWorld.anchors, ...(activeCustom.def.anchors || {}) }
              : this.storyWorld.anchors
          )
        : ([0, 0, 0.35] as [number, number, number]);
      bomberFlightBobY = Math.sin(timeSec * 2.6) * 0.07;
      this.aerialBomber.group.position.set(pilotBase[0], pilotBase[1] + bomberFlightBobY, pilotBase[2]);
      this.aerialBomber.group.rotation.z = Math.sin(timeSec * 1.7) * 0.055;
      for (const prop of this.aerialBomber.props) {
        prop.rotation.z = timeSec * 28.0;
      }
      for (let ci = 0; ci < this.aerialBomber.clouds.length; ci++) {
        const cl = this.aerialBomber.clouds[ci];
        cl.position.z = -1.5 - ((ci * 1.3 + timeSec * 2.4) % 7.5);
      }
    }
    // Toggle & animate per-shot custom extra_props cleanly
    const activeExtraKeys = new Set(
      (preShot.extra_props ?? []).map((p) => `${preShot.id}::${p.asset_id}::${(p.pos ?? [0, 0, 0]).join(",")}`)
    );
    for (const [k, inst] of this.extraPropPool.entries()) {
      const show = activeExtraKeys.has(k);
      inst.group.visible = show;
      if (show) inst.update(timeSec, preShot, preProg);
    }
    const usesPropAnchor = preShot.actors.some(
      (a) =>
        a.visible !== false &&
        ((typeof a.anchor === "string" && a.anchor.startsWith("prop_")) || a.mount_to === "hero_prop")
    );
    const altSceneMode =
      preShot.scene_mode === "plane_sky" ||
      preShot.scene_mode === "submarine_periscope" ||
      preShot.scene_mode === "birthday_party";
    const hideForAltScene = altSceneMode && !this.heroProp.handlesSceneModes;
    const hideForTrainPass = !!preShot.world_fx?.train_move && ep.hero_prop === "conical_train_wheels";
    this.heroProp.group.visible =
      !preShot.hide_hero_prop &&
      !hideForAltScene &&
      !hideForTrainPass &&
      !(
        preShot.shot_type === "closeup_head" &&
        preShot.target_id !== "hero_prop" &&
        !usesPropAnchor
      );
    // Resolve actor/prop anchors from activeArena.def.anchors first, falling back cleanly to default stage anchors
    const activeStageAnchors: Record<string, [number, number, number]> = activeCustom
      ? {
          ...DEFAULT_ARENA_ANCHORS,
          ...this.storyWorld.anchors,
          ...(activeCustom.def.anchors || {}),
        }
      : { ...this.storyWorld.anchors };
    const actorMotions = new Map<string, MotionEval>();
    const liveAnchors = this.mergedAnchors(preShot, preProg, timeSec, actorMotions, activeStageAnchors);

    const { cam: c, dof, shotIndex, shotProgress } = evaluateCamera(ep, liveAnchors, f, {
      width: this.heroProp.propWidth,
      height: this.heroProp.height,
    });
    const shot = ep.shots[shotIndex];
    const arenaLightRaw = activeCustom?.def.lighting;
    const arenaLighting: LightingPreset | undefined =
      arenaLightRaw && VALID_LIGHTING_PRESETS.has(arenaLightRaw as LightingPreset)
        ? (arenaLightRaw as LightingPreset)
        : undefined;
    const activeLighting: LightingPreset = shot.lighting_override ?? arenaLighting ?? ep.lighting;
    const theme = resolveVisualTheme(ep.visual_theme, activeLighting, ep.lighting);
    const L = theme.light;
    const K = theme.look;

    cam.position.set(...c.pos);
    cam.up.set(0, 1, 0);
    cam.lookAt(...c.look);
    cam.rotateZ(c.roll);
    cam.fov = c.fov;
    cam.near = 0.15;
    cam.far = 900;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    cam.layers.enable(NOINK);

    const sunDir = this.shotSun(shotIndex, activeArenaId, activeLighting, L, activeStageAnchors);
    const focus = V(...c.look);
    this.hemi.color.set(L.sky);
    this.hemi.groundColor.set(L.ground);
    this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol);
    this.sun.intensity = L.sunI;
    const Rr = 14;
    this.sun.position.copy(focus).addScaledVector(sunDir, 34);
    this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr;
    sc.right = Rr;
    sc.top = Rr;
    sc.bottom = -Rr;
    sc.near = 2;
    sc.far = 96;
    sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias;
    this.sun.shadow.normalBias = L.normalBias;

    TONE.uLitCol.value.set(...L.lit);
    TONE.uShadeCol.value.set(...L.shade);
    TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert;
    TONE.uSideK.value = L.sideK;
    TONE.uTerm.value = L.term;
    TONE.uBounce.value.set(...K.bounce);
    TONE.uSat.value = K.sat;

    CHAR.uCharTint.value.set(...L.charTint);
    CHAR.uCharShade.value = L.charShade;
    CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad;
    CHAR.uSideTint.value.set(...L.sideTint);

    const su = this.skyMat.uniforms;
    K.sky.c.forEach((h, i) => untone(h, su["c" + i].value));
    const eRad = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(eRad[1], eRad[2], eRad[3], eRad[4]);
    this.sky.position.copy(cam.position);
    untone(L.fog, this.fog.color);
    this.fog.near = L.fogNear;
    this.fog.far = L.fogFar;
    scene.fog = this.fog;

    // Apply active custom arena sky_color deterministically (resets cleanly to theme sky when absent)
    const arenaSkyHex = activeCustom?.def.sky_color;
    if (isValidHexColor(arenaSkyHex)) {
      untone(arenaSkyHex, this.customSkyBg);
      const horiz = this.customSkyBg.clone().lerp(new THREE.Color(1, 1, 1), 0.18);
      const mid = this.customSkyBg.clone();
      const zenith = this.customSkyBg.clone().multiplyScalar(0.62);
      su.c0.value.copy(horiz);
      su.c1.value.copy(horiz).lerp(mid, 0.5);
      su.c2.value.copy(mid);
      su.c3.value.copy(mid).lerp(zenith, 0.55);
      su.c4.value.copy(zenith);
      this.fog.color.copy(horiz).lerp(mid, 0.5);
      scene.background = this.customSkyBg;
    } else {
      scene.background = null;
    }

    const hideClouds = activeLighting === "night_moon" || Boolean(activeCustom?.def.is_indoor);
    for (const cm of this.clouds) {
      cm.visible = !hideClouds;
      cm.lookAt(cam.position.x, cm.position.y, cam.position.z);
    }

    const activePropWorldPos = this.rigs.update(timeSec, shot, shotProgress, cam);

    // DYNAMIC FOREGROUND & MECHANISM AUTOFOCUS:
    // Snap LensBlur focal distance onto active card prop OR HeroProp focusTarget ONLY when targeting hero_prop!
    // Never hijack focus away from actors on Act 5 ending shots (two_shot_connected, medium_action, closeup_head).
    const mechFocus =
      !activePropWorldPos &&
      (shot.shot_type === "closeup_prop_action" ||
        (shot.prop_state === "mechanism_closeup" && shot.target_id === "hero_prop"));
    const finalDof: DofTarget = activePropWorldPos
      ? {
          focus: [activePropWorldPos.x, activePropWorldPos.y, activePropWorldPos.z],
          cInf: shot.rig?.type === "explosion_climax" ? 4 : 11,
        }
      : mechFocus
        ? {
            focus: [this.heroProp.focusTarget.x, this.heroProp.focusTarget.y, this.heroProp.focusTarget.z],
            cInf: 10.5,
          }
        : dof;

    // Stage active 2D cast members strictly from shot.actors (with dynamicAnchors + real multi-actor count support)
    const shotTime = Math.max(0, (f - shot.start_frame) / ep.fps);
    const actorInputs: ActorFrameInput[] = [];
    for (const a of shot.actors) {
      if (a.visible === false) continue;
      const baseRole = this.castMap.get(a.id);
      if (!baseRole) continue;
      const effectiveBaseRole: CastRole = a.outfit_override ? { ...baseRole, outfit: a.outfit_override } : baseRole;
      const live = computeActorLivePos(a, liveAnchors, shotProgress);
      const { mouth, speaking } = evaluateStrictMouth(shot, a.id, f);
      const squadCount = Math.max(1, Math.min(5, a.count ?? 1));

      for (let si = 0; si < squadCount; si++) {
        let ax = live.pos[0];
        let ay = live.pos[1] + (showAerialBomber && si === 0 ? 0.22 + bomberFlightBobY : 0);
        let az = live.pos[2];
        const liftKey = `prop_lift_${si + 1}`;
        if (squadCount > 1 && liveAnchors[liftKey]) {
          [ax, ay, az] = liveAnchors[liftKey];
        } else if (!a.mount_to || si > 0) {
          const [ox, oz] = getSquadOffset(si, squadCount);
          ax += ox;
          az += oz;
        }
        const role: CastRole =
          si === 0
            ? effectiveBaseRole
            : { ...effectiveBaseRole, id: `${effectiveBaseRole.id}_${si}`, seed: effectiveBaseRole.seed + si * 17 };
        let sfxBurstU: number | undefined;
        if (si === 0 && isBurstSfx(shot.sfx) && (speaking || a.gag_fx === "anger_purple")) {
          const u = (f - shot.start_frame) / 8;
          if (u >= 0 && u < 1) sfxBurstU = u;
        }
        const mEval = actorMotions.get(a.id);
        actorInputs.push({
          role,
          pos: [ax, ay, az],
          facing: mEval?.autoFacing ?? a.facing,
          expr: a.expression,
          pose: a.pose,
          mouth: si === 0 ? mouth : "closed",
          mouthMood: a.mouth_mood,
          speaking: si === 0 ? speaking : false,
          gagFx: si === 0 ? a.gag_fx : "none",
          shotTime: shotTime + si * 0.08,
          swapFrames: this.swapFramesByActor[a.id] ?? [],
          sfxBurstU,
          rotOffset: mEval?.rotOffset,
          scaleY: mEval?.scaleY,
          motionType: mEval?.active ? mEval.motionType : undefined,
          motionU: mEval?.active ? mEval.motionU : undefined,
          landingPuff: mEval?.landingPuff,
        });
      }
    }

    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const st = buildCastStage(actorInputs, f, ep.fps, activeLighting, cam.position, right, sunDir);

    let ai = 0;
    const used: Actor[] = [];
    for (const p of st.places) {
      const a = this.actor(ai++);
      const [w, h, k] = p.size;
      a.r = this.pool.req(p.key, w, h, k, p.draw);
      a.mesh.visible = true;
      a.mesh.position.set(p.x, p.y, p.z);
      const baseYaw = Math.atan2(cam.position.x - p.x, cam.position.z - p.z);
      const [rx, ry, rz] = p.rotOffset ?? [0, 0, 0];
      a.mesh.rotation.set(rx, baseYaw + ry, rz);
      const sc2 = p.scale ?? 1;
      a.mesh.scale.set(sc2, sc2 * (p.scaleY ?? 1), sc2);
      a.mesh.castShadow = L.actorShadow;
      a.dirtyExtras.visible = Boolean(p.dirtyExtras);
      used.push(a);
    }
    for (let i = ai; i < this.actors.length; i++) this.actors[i].mesh.visible = false;

    let fi = 0;
    const fused: Fx[] = [];
    for (const p of st.fx) {
      const e = this.fx(fi++);
      e.r = this.pool.req(p.key, p.cw, p.ch, 1, p.draw);
      e.use(!!p.soft);
      e.mesh.visible = true;
      e.mesh.position.set(p.x, p.y, p.z);
      if (p.flat) e.mesh.rotation.set(-Math.PI / 2, 0, p.rot ?? 0);
      else {
        e.mesh.quaternion.copy(cam.quaternion);
        e.mesh.rotateZ(p.rot ?? 0);
      }
      e.mesh.scale.set(p.w, p.h, 1);
      fused.push(e);
    }
    for (let i = fi; i < this.fxs.length; i++) this.fxs[i].mesh.visible = false;

    this.pool.flush();
    for (const a of used) a.bind();
    for (const e of fused) e.bind();

    return {
      dof: finalDof,
      activeLighting,
      grade: theme.grade,
      gradeKey: `${activeLighting}|${theme.id}|${ep.lighting}|${activeArenaId}|${arenaSkyHex || ""}`,
    };
  }
}
