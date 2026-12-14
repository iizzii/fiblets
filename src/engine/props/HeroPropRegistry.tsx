// Iconic Story-Specific 3D Hero Props (All 20 Verified Seed Props + Procedural Fallback).
// Deterministic shot.prop_state machines ("hook_idle" | "action_build" | "tension_peak" | "twist_reveal" | "mechanism_closeup" + Otis aliases),
// dynamicAnchors (world coordinates for prop-mounted actors), cutawayPanels (peelable Hero Prop covers), and live focusTarget.
import * as THREE from "three";
import { twoTone } from "../world/shade";
import { ctex } from "../sets/paint";
import { NOINK } from "../post/ink";
import { addEiffelTower, addHaussmannBuilding, buildWarshipModel } from "./bespokeBuilders";
import { skyscraperGlassHD } from "../worlds/textures";
import type { HeroPropId, Shot, WorldName } from "../../schema/episode.schema";
import type { CutawayPanel } from "../worlds/types";

export type HeroPropInstance = {
  id: string;
  group: THREE.Group;
  basePos: THREE.Vector3;
  height: number;
  propWidth: number;
  focusTarget: THREE.Vector3;
  dynamicAnchors?: Record<string, THREE.Vector3>;
  cutawayPanels?: CutawayPanel[];
  getWorldPos: () => THREE.Vector3;
  update: (timeSec: number, shot: Shot, shotProgress: number) => void;
};

type CanonicalState = "hook_idle" | "action_build" | "tension_peak" | "twist_reveal" | "mechanism_closeup";

function normPropState(raw: string | null | undefined, shot: Shot): CanonicalState {
  const s = (raw || "").trim().toLowerCase();
  if (s === "intact_idle" || s === "hook_idle") return "hook_idle";
  if (s === "axe_chop" || s === "action_build") return "action_build";
  if (s === "falling_drop" || s === "tension_peak" || s === "tipped_side") return "tension_peak";
  if (s === "brake_locked" || s === "twist_reveal") return "twist_reveal";
  if (s === "mechanism_closeup") return "mechanism_closeup";
  // Infer sensible progression from act if prop_state omitted
  if (shot.rig?.type === "cutaway_reveal") return "mechanism_closeup";
  if (shot.act >= 5) return "twist_reveal";
  if (shot.act === 4) return "tension_peak";
  if (shot.act === 2 || shot.act === 3) return "action_build";
  return "hook_idle";
}

function toneMat(color: string): THREE.MeshLambertMaterial {
  return twoTone(new THREE.MeshLambertMaterial({ color }));
}

function makeCanvasLabelTex(
  title: string,
  bg: string,
  fg: string,
  border: string,
  sub = ""
): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 512;
  cv.height = 256;
  const ctx = cv.getContext("2d")!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = border;
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, 492, 236);
  ctx.fillStyle = fg;
  ctx.font = sub ? "900 38px system-ui, -apple-system, sans-serif" : "900 44px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(title, 256, sub ? 98 : 128, 450);
  if (sub) {
    ctx.font = "700 26px system-ui, -apple-system, sans-serif";
    ctx.fillText(sub, 256, 168, 450);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------------- Shared 3D Micro-FX Helpers ----------------
function createSparkCluster(parent: THREE.Object3D, count = 8) {
  const grp = new THREE.Group();
  const pts: { mesh: THREE.Mesh; dir: THREE.Vector3 }[] = [];
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.85, 0.4) });
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), mat);
    m.layers.set(NOINK);
    grp.add(m);
    pts.push({ mesh: m, dir: new THREE.Vector3(Math.cos(a), 0.35 + (i % 3) * 0.25, Math.sin(a) * 0.45).normalize() });
  }
  grp.visible = false;
  parent.add(grp);
  return {
    grp,
    update(active: boolean, u: number, x = 0, y = 0, z = 0) {
      grp.visible = active && u > 0 && u < 1;
      if (!grp.visible) return;
      grp.position.set(x, y, z);
      for (const p of pts) {
        p.mesh.position.copy(p.dir).multiplyScalar(u * 0.55);
        p.mesh.scale.setScalar(Math.max(0.1, 1.15 - u));
      }
    },
  };
}

function createWindRibbons(parent: THREE.Object3D, count = 4, color = "#67e8f9", spanX = 2.6) {
  const grp = new THREE.Group();
  const ribbons: THREE.Mesh[] = [];
  const mat = new THREE.MeshBasicMaterial({ color });
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.065, 0.08), mat);
    m.layers.set(NOINK);
    m.position.set(-spanX * 0.4 + (i / count) * spanX, 0.7 + i * 0.32, 0.2);
    grp.add(m);
    ribbons.push(m);
  }
  parent.add(grp);
  return {
    grp,
    update(active: boolean, t: number, speed = 3.2, baseY = 0.7, ySpread = 0.32) {
      grp.visible = active;
      if (!active) return;
      ribbons.forEach((r, idx) => {
        r.position.x = (((t * speed + idx * (spanX / count)) % spanX) - spanX * 0.5);
        r.position.y = baseY + idx * ySpread;
      });
    },
  };
}

function createVortexRings(parent: THREE.Object3D, count = 4, color = "#7dd3fc") {
  const rings: THREE.Mesh[] = [];
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.78 });
  for (let i = 0; i < count; i++) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.45 + i * 0.2, 0.032, 8, 28).rotateX(Math.PI / 2), mat);
    r.layers.set(NOINK);
    parent.add(r);
    rings.push(r);
  }
  return rings;
}

export function getHeroPropAnchor(world: WorldName, propId?: string): THREE.Vector3 {
  switch (world) {
    case "canyon_bridge":
      return new THREE.Vector3(0.0, 0.25, -0.45);
    case "underground_cutaway":
      return new THREE.Vector3(0.15, 0.0, -1.05);
    case "battlefield_outpost":
      return new THREE.Vector3(0.0, 0.0, -0.95);
    case "ocean_vessel":
      if (propId === "palm_tree_warship" || propId === "dazzle_zebra_ship") {
        // Float hull directly on the ocean waves (y = -1.6) behind foreground pier (z = +0.2..+1.8)
        return new THREE.Vector3(0.0, -1.55, -2.5);
      }
      return new THREE.Vector3(0.15, 0.0, -0.6);
    case "city_station":
      return new THREE.Vector3(0.0, 0.0, -1.1);
    case "facility_interior":
    default:
      return new THREE.Vector3(0.0, 0.0, -1.05);
  }
}

export function buildHeroProp(
  propId: HeroPropId | string | undefined,
  world: WorldName,
  parent: THREE.Object3D,
  accentColor = "#e5b84b"
): HeroPropInstance {
  const id = (propId || "generic_artifact") as string;
  const group = new THREE.Group();
  const basePos = getHeroPropAnchor(world, id);
  group.position.copy(basePos);
  parent.add(group);

  const animated = new THREE.Group();
  group.add(animated);

  let height = 2.2;
  let propWidth = 2.4;
  const dynamicAnchors: Record<string, THREE.Vector3> = {};
  const cutawayPanels: CutawayPanel[] = [];
  const focusTarget = new THREE.Vector3(basePos.x, basePos.y + 1.2, basePos.z);

  const steel = toneMat("#748296");
  const darkIron = toneMat("#2c3340");
  const gold = toneMat("#e8ba4a");
  const wood = toneMat("#996238");
  const red = toneMat("#d6493d");
  const green = toneMat("#3ea860");
  const white = toneMat("#edf2f7");
  const navy = toneMat("#253659");

  let customUpdate: (t: number, shot: Shot, prog: number) => void = (t) => {
    animated.position.y = Math.sin(t * 2.2) * 0.06;
    animated.rotation.y = Math.sin(t * 1.1) * 0.18;
  };

  switch (id) {
    // 1. OTIS ELEVATOR (1854 Exhibition Shaft + Notched Rails + Leaf Spring + Pawls)
    case "elevator_shaft_cable": {
      height = 3.2;
      // Tall steel guide rails plunging deep down (y = -10.5 .. +5.5) + clearly extruded sawtooth ratchet notches
      for (const sx of [-0.95, 0.95]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 16.0, 0.18), darkIron);
        rail.position.set(sx, -2.5, 0);
        rail.castShadow = true;
        group.add(rail);
        for (let ny = -9.6; ny <= 4.4; ny += 0.42) {
          const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.14), steel);
          tooth.position.set(sx + (sx < 0 ? 0.12 : -0.12), ny, 0);
          group.add(tooth);
        }
      }
      // Overhead steel crossbeam at y = 3.2
      const crossbeam = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.24, 0.48), darkIron);
      crossbeam.position.set(0, 3.2, 0);
      group.add(crossbeam);

      // Moving elevator platform group
      const plat = new THREE.Group();
      const deck = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.18, 1.15), wood);
      deck.castShadow = true;
      plat.add(deck);
      for (const sx of [-0.78, 0.78]) {
        const railP = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.05, 0.07), darkIron);
        railP.position.set(sx, 0.56, 0.48);
        const sideStile = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.25, 0.12), darkIron);
        sideStile.position.set(sx, 1.15, 0);
        plat.add(railP, sideStile);
      }
      const header = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.16, 0.26), darkIron);
      header.position.set(0, 2.22, 0);
      plat.add(header);

      // Removable front housing cover on cutawayPanels
      const frontCover = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.58, 0.08), brassMatFallback(gold));
      frontCover.position.set(0, 2.28, 0.24);
      plat.add(frontCover);
      cutawayPanels.push({
        mesh: frontCover,
        closedPos: new THREE.Vector3(0, 2.28, 0.24),
        openOffset: new THREE.Vector3(0, 0.85, 1.35),
      });

      // Curved steel wagon leaf spring + two iron locking pawls attached to spring tips
      const springBow = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 0.16), gold);
      springBow.position.set(0, 2.42, 0);
      const pawlL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.16), red);
      pawlL.position.set(-0.56, 2.34, 0);
      const pawlR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.16), red);
      pawlR.position.set(0.56, 2.34, 0);
      plat.add(springBow, pawlL, pawlR);

      // Lower hoist rope attached to platform header; upper rope hanging from beam
      const lowerRope = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.95, 8), steel);
      lowerRope.position.set(0, 2.86, 0);
      plat.add(lowerRope);
      const upperRope = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.55, 8), steel);
      upperRope.position.set(0, 2.95, 0);
      animated.add(plat, upperRope);

      // Swinging axe near y = 2.85 (only visible during axe_chop!)
      const axe = new THREE.Group();
      axe.position.set(0.52, 2.92, 0.12);
      const axeHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 8).rotateZ(Math.PI / 2), wood);
      axeHandle.position.x = -0.25;
      const axeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.06), steel);
      axeBlade.position.x = -0.62;
      axe.add(axeHandle, axeBlade);
      axe.visible = false;
      animated.add(axe);

      const sparks = createSparkCluster(animated, 10);
      dynamicAnchors.prop_deck = new THREE.Vector3(basePos.x, basePos.y + 0.1, basePos.z + 0.12);
      dynamicAnchors.prop_upper_beam = new THREE.Vector3(basePos.x + 1.25, basePos.y + 2.35, basePos.z + 0.15);

      customUpdate = (_t, shot, prog) => {
        const st = normPropState(shot.prop_state, shot);
        axe.visible = false;
        upperRope.visible = true;
        lowerRope.visible = true;
        let platY = 0;
        let springUp = 1.0; // 1 = bowed upward by tension (pawls retracted); 0 = flat (pawls jammed outward)
        let sparkOn = false;
        let sparkU = 0;

        if (st === "hook_idle") {
          platY = 0.0;
          springUp = 1.0;
          upperRope.position.y = 2.82;
          lowerRope.scale.y = 1.0;
        } else if (st === "action_build") {
          // One clean downward axe chop cutting cable at prog = 0.7
          axe.visible = true;
          const chopU = Math.min(1, prog / 0.7);
          axe.rotation.z = -0.55 + chopU * 1.15;
          const cut = prog >= 0.7;
          springUp = cut ? 0.25 : 1.0;
          upperRope.position.y = cut ? 3.08 : 2.82;
          upperRope.scale.y = cut ? 0.55 : 1.0;
          lowerRope.scale.y = cut ? 0.32 : 1.0;
          lowerRope.position.y = cut ? 2.52 : 2.86;
          platY = cut ? -0.18 * ((prog - 0.7) / 0.3) : 0.0;
          sparkOn = cut;
          sparkU = Math.min(1, (prog - 0.7) / 0.3);
          sparks.update(sparkOn, sparkU, 0, 2.82, 0.15);
        } else if (st === "tension_peak") {
          // Rope already cut: platform drops 0 -> -0.55 while spring releases
          upperRope.position.y = 3.08;
          upperRope.scale.y = 0.55;
          lowerRope.scale.y = 0.32;
          lowerRope.position.y = 2.52;
          platY = -0.55 * prog;
          springUp = Math.max(0, 1.0 - prog * 1.25);
          sparks.update(false, 0);
        } else if (st === "twist_reveal") {
          // Brake LOCKED rock-solid at -0.55! Leaf spring snaps flat; iron teeth jam into rail notches!
          upperRope.position.y = 3.08;
          upperRope.scale.y = 0.55;
          lowerRope.scale.y = 0.32;
          lowerRope.position.y = 2.52;
          platY = -0.55;
          springUp = 0.0;
          sparkOn = prog < 0.45;
          sparks.update(sparkOn, Math.min(1, prog / 0.45), -0.82, platY + 2.34, 0.15);
        } else {
          // mechanism_closeup: educational cycle taut -> snap -> pawls jammed cleanly into notched rails
          const cyc = (prog * 1.1) % 1;
          const snapped = cyc > 0.38;
          platY = snapped ? -0.45 : 0.0;
          springUp = snapped ? 0.0 : 1.0;
          upperRope.position.y = snapped ? 3.08 : 2.82;
          upperRope.scale.y = snapped ? 0.55 : 1.0;
          lowerRope.scale.y = snapped ? 0.32 : 1.0;
          lowerRope.position.y = snapped ? 2.52 : 2.86;
          sparks.update(snapped && cyc < 0.65, (cyc - 0.38) / 0.27, -0.82, platY + 2.34, 0.15);
        }

        plat.position.y = platY;
        springBow.position.y = 2.34 + springUp * 0.14;
        springBow.scale.x = 1.0 + (1.0 - springUp) * 0.18;
        const pawlOut = (1.0 - springUp) * 0.24;
        pawlL.position.x = -0.54 - pawlOut;
        pawlR.position.x = 0.54 + pawlOut;

        dynamicAnchors.prop_deck.set(basePos.x, basePos.y + platY + 0.1, basePos.z + 0.12);
        dynamicAnchors.prop_upper_beam.set(basePos.x + 1.35, basePos.y + 2.35, basePos.z + 0.15);
        focusTarget.set(
          basePos.x,
          basePos.y + (st === "mechanism_closeup" || st === "twist_reveal" ? platY + 2.34 : platY + 1.35),
          basePos.z
        );
      };
      break;
    }

    // 2. 660-TON GOLDEN PENDULUM INSIDE CUTAWAY SKYSCRAPER (Taipei 101 tuned mass damper)
    case "giant_golden_pendulum": {
      height = 3.85;
      propWidth = 2.6;
      const frame = new THREE.Group();
      const glassFacadeMat = new THREE.MeshLambertMaterial({
        map: skyscraperGlassHD("propSkyscraperFacade", "#1d4e72", "#fde68a", "#7dd3fc"),
      });

      // Base structural podium & catcher ring pedestal
      const podium = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.24, 1.55), darkIron);
      podium.position.set(0, 0.12, 0);
      frame.add(podium);

      // Tapered Taipei 101-style skyscraper side walls & back glass facade (open front cutaway!)
      for (const sx of [-1.08, 1.08]) {
        // Lower flared pagoda tier
        const tier1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.55, 1.38), glassFacadeMat);
        tier1.position.set(sx, 0.98, -0.05);
        tier1.rotation.z = sx < 0 ? 0.06 : -0.06;
        // Upper flared pagoda tier
        const tier2 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.55, 1.32), glassFacadeMat);
        tier2.position.set(sx * 0.94, 2.52, -0.05);
        tier2.rotation.z = sx < 0 ? 0.06 : -0.06;
        // Structural corner steel columns
        const colF = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.35, 0.14), darkIron);
        colF.position.set(sx * 0.96, 1.82, 0.56);
        const colB = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.35, 0.14), darkIron);
        colB.position.set(sx * 0.96, 1.82, -0.64);
        frame.add(tier1, tier2, colF, colB);
      }

      // Rear glass window wall (translucent so outer city skyline still shows through!)
      const backGlass = new THREE.Mesh(
        new THREE.PlaneGeometry(1.9, 3.1),
        new THREE.MeshBasicMaterial({ color: "#7dd3fc", transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide })
      );
      backGlass.position.set(0, 1.82, -0.62);
      backGlass.layers.set(NOINK);
      frame.add(backGlass);

      // Horizontal steel floor spandrel rings & observation balcony rail
      for (const fy of [1.68, 3.36]) {
        const spandrel = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.18, 1.48), steel);
        spandrel.position.set(0, fy, -0.05);
        frame.add(spandrel);
      }

      // Stepped skyscraper crown + tall antenna spire + pulsing red aviation beacon
      const crown = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.42, 1.1), glassFacadeMat);
      crown.position.set(0, 3.66, -0.05);
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.09, 0.95, 10), steel);
      spire.position.set(0, 4.32, -0.05);
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 10, 10),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 0.25, 0.25) })
      );
      beacon.position.set(0, 4.82, -0.05);
      beacon.layers.set(NOINK);
      frame.add(crown, spire, beacon);

      // Header plaque on top beam
      const headerTex = makeCanvasLabelTex("88F — 660 TON DAMPER", "#0f2744", "#fde68a", "#38bdf8", "TAIPEI SKYSCRAPER CORE");
      const headerSign = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.42), new THREE.MeshBasicMaterial({ map: headerTex }));
      headerSign.position.set(0, 3.38, 0.7);
      headerSign.layers.set(NOINK);
      frame.add(headerSign);

      // Peelable front translucent glass cutaway curtain wall (slides/fades cleanly on cutaway_reveal)
      const frontGlassMat = new THREE.MeshBasicMaterial({
        color: "#93c5fd",
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 3.0), frontGlassMat);
      frontGlass.position.set(0, 1.78, 0.66);
      frontGlass.layers.set(NOINK);
      frame.add(frontGlass);
      cutawayPanels.push({
        mesh: frontGlass,
        closedPos: new THREE.Vector3(0, 1.78, 0.66),
        openOffset: new THREE.Vector3(0, 2.2, 0.4),
      });

      // Lower steel bumper catcher ring & 8 hydraulic damper pistons around the pendulum base
      const catcherRing = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.06, 10, 24).rotateX(Math.PI / 2), darkIron);
      catcherRing.position.set(0, 0.56, 0);
      frame.add(catcherRing);
      const pistonMat = toneMat("#f97316");
      for (let pi = 0; pi < 8; pi++) {
        const ang = (pi / 8) * Math.PI * 2;
        const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.52, 8), pistonMat);
        piston.position.set(Math.cos(ang) * 0.72, 0.42, Math.sin(ang) * 0.52);
        piston.rotation.z = Math.cos(ang) * 0.55;
        piston.rotation.x = -Math.sin(ang) * 0.45;
        frame.add(piston);
      }

      // Massive 660-ton Golden Steel Sphere suspended on 4 angled steel cables!
      const pivot = new THREE.Group();
      pivot.position.set(0, 3.26, 0);
      const cableGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.82, 8);
      for (const [cx, cz, rz, rx] of [
        [-0.36, 0.22, 0.16, -0.09],
        [0.36, 0.22, -0.16, -0.09],
        [-0.36, -0.22, 0.16, 0.09],
        [0.36, -0.22, -0.16, 0.09],
      ]) {
        const cab = new THREE.Mesh(cableGeo, steel);
        cab.position.set(cx, -0.9, cz);
        cab.rotation.set(rx, 0, rz);
        pivot.add(cab);
      }
      // Top suspension yoke collar
      const yoke = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.18, 16), darkIron);
      yoke.position.y = -1.26;
      // Stacked-plate gleaming gold sphere + horizontal steel plate seam rings
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.66, 28, 20), gold);
      sphere.position.y = -1.96;
      sphere.castShadow = true;
      pivot.add(yoke, sphere);
      for (const ry of [-2.32, -2.14, -1.96, -1.78, -1.6]) {
        const dy = Math.abs(ry - -1.96);
        const rad = Math.sqrt(Math.max(0.04, 0.66 * 0.66 - dy * dy)) + 0.015;
        const seam = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.016, 6, 24).rotateX(Math.PI / 2), toneMat("#b45309"));
        seam.position.y = ry;
        pivot.add(seam);
      }
      frame.add(pivot);
      animated.add(frame);

      const wind = createWindRibbons(animated, 6, "#67e8f9", 3.6);
      customUpdate = (t, shot, prog) => {
        const st = normPropState(shot.prop_state, shot);
        beacon.scale.setScalar(0.8 + 0.45 * Math.sin(t * 5.0));
        if (st === "hook_idle") {
          frame.rotation.z = Math.sin(t * 1.1) * 0.015;
          pivot.rotation.z = Math.sin(t * 1.4) * 0.05;
          wind.update(true, t, 2.2, 1.8, 0.42);
        } else if (st === "action_build") {
          wind.update(true, t, 4.8, 1.5, 0.48);
          frame.rotation.z = Math.sin(t * 3.2) * 0.09;
          pivot.rotation.z = Math.sin(t * 3.2) * 0.04;
        } else if (st === "tension_peak") {
          wind.update(true, t, 6.2, 1.4, 0.52);
          frame.rotation.z = Math.sin(t * 4.2) * 0.14;
          pivot.rotation.z = Math.sin(t * 4.2) * 0.07;
        } else {
          // Exact anti-phase damping steadies outer skyscraper while golden ball counter-swings!
          wind.update(true, t, 5.2, 1.4, 0.48);
          const sway = Math.sin(t * 3.2);
          pivot.rotation.z = -sway * 0.38;
          frame.rotation.z = sway * (0.045 * (1 - prog * 0.72));
        }
        focusTarget.set(basePos.x, basePos.y + 1.85, basePos.z);
      };
      break;
    }

    // 3. BOMBER BLUEPRINT BOARD (Survivorship bias red vs green spots)
    case "bomber_blueprint_board": {
      height = 2.4;
      const stand = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.65, 0.14), navy);
      stand.position.set(0, 1.4, 0);
      const tex = makeCanvasLabelTex("WW2 BOMBER SURVEY", "#0f274d", "#7dd3fc", "#38bdf8", "BULLET DENSITY MAP");
      const face = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.45), new THREE.MeshBasicMaterial({ map: tex }));
      face.position.set(0, 1.4, 0.08);
      face.layers.set(NOINK);

      const redDots = new THREE.Group();
      for (const [dx, dy] of [[-0.65, 1.55], [-0.45, 1.15], [0.62, 1.52], [0.48, 1.18], [-0.25, 1.7], [0.22, 1.05]]) {
        const d = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), red);
        d.position.set(dx, dy, 0.11);
        redDots.add(d);
      }
      const greenArmor = new THREE.Group();
      for (const [gx, gy] of [[0, 1.68], [-0.28, 1.42], [0.28, 1.42]]) {
        const plate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.06), green);
        plate.position.set(gx, gy, 0.12);
        greenArmor.add(plate);
      }
      animated.add(stand, face, redDots, greenArmor);
      customUpdate = (t, shot) => {
        const st = normPropState(shot.prop_state, shot);
        redDots.visible = true;
        greenArmor.visible = st === "twist_reveal" || st === "mechanism_closeup";
        greenArmor.scale.setScalar(1.0 + Math.sin(t * 5) * 0.06);
        focusTarget.set(basePos.x, basePos.y + 1.4, basePos.z);
      };
      break;
    }

    // 4. HOLLOW SKYSCRAPER WIND (Supertall with 2 open blow-through floors)
    case "hollow_skyscraper_wind": {
      height = 3.7;
      propWidth = 2.0;
      const tower = new THREE.Group();
      const glassTowerMat = new THREE.MeshLambertMaterial({
        map: skyscraperGlassHD("propHollowTower", "#1e3a5f", "#fde68a", "#7dd3fc"),
      });
      const bot = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.25, 1.15), glassTowerMat);
      bot.position.y = 0.625;
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.35, 1.15), glassTowerMat);
      top.position.y = 2.8;
      const crown = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.32, 0.85), glassTowerMat);
      crown.position.y = 3.62;
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.07, 0.72, 8), steel);
      spire.position.y = 4.12;
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 8, 8),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 0.25, 0.25) })
      );
      beacon.position.y = 4.52;
      beacon.layers.set(NOINK);
      for (const px of [-0.58, 0.58]) {
        for (const pz of [-0.46, 0.46]) {
          const col = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.92, 0.14), darkIron);
          col.position.set(px, 1.68, pz);
          tower.add(col);
        }
      }
      // Mid-gap floor slab splitting the 2 open blow-through floors
      const midSlab = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.08, 1.06), steel);
      midSlab.position.y = 1.68;
      tower.add(bot, top, crown, spire, beacon, midSlab);
      animated.add(tower);
      const wind = createWindRibbons(animated, 6, "#67e8f9", 3.4);
      customUpdate = (t, shot) => {
        const st = normPropState(shot.prop_state, shot);
        beacon.scale.setScalar(0.8 + 0.45 * Math.sin(t * 4.5));
        wind.update(true, t, st === "hook_idle" ? 2.4 : 5.2, 1.45, 0.14);
        tower.rotation.z = st === "tension_peak" ? Math.sin(t * 6.5) * 0.08 : 0.0;
        focusTarget.set(basePos.x, basePos.y + 1.8, basePos.z);
      };
      break;
    }

    // 5. CONICAL TRAIN WHEELS (X-axis axle on parallel Z rails + tapered cone flanges + lateral rail shift)
    case "conical_train_wheels": {
      height = 1.65;
      propWidth = 2.6;
      // Parallel steel rails along Z + wooden ties
      for (const rx of [-0.68, 0.68]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 3.6), steel);
        rail.position.set(rx, 0.08, 0);
        animated.add(rail);
      }
      for (let tz = -1.5; tz <= 1.55; tz += 0.5) {
        const tie = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.06, 0.18), wood);
        tie.position.set(0, 0.02, tz);
        animated.add(tie);
      }
      const wheelSet = new THREE.Group();
      wheelSet.position.set(0, 0.68, 0);
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.75, 12).rotateZ(Math.PI / 2), darkIron);
      // Left cone: wide (0.56) inner edge at +X, narrow (0.38) outer edge at -X
      const wheelL = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.56, 0.24, 24).rotateZ(Math.PI / 2), steel);
      wheelL.position.set(-0.68, 0, 0);
      const ringLInner = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.04, 8, 24).rotateY(Math.PI / 2), toneMat("#22c55e"));
      ringLInner.position.set(-0.56, 0, 0);
      const ringLOuter = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.035, 8, 24).rotateY(Math.PI / 2), toneMat("#f59e0b"));
      ringLOuter.position.set(-0.80, 0, 0);
      // Right cone: wide (0.56) inner edge at -X, narrow (0.38) outer edge at +X
      const wheelR = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.38, 0.24, 24).rotateZ(Math.PI / 2), steel);
      wheelR.position.set(0.68, 0, 0);
      const ringRInner = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.04, 8, 24).rotateY(Math.PI / 2), toneMat("#22c55e"));
      ringRInner.position.set(0.56, 0, 0);
      const ringROuter = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.035, 8, 24).rotateY(Math.PI / 2), toneMat("#f59e0b"));
      ringROuter.position.set(0.80, 0, 0);
      wheelSet.add(axle, wheelL, ringLInner, ringLOuter, wheelR, ringRInner, ringROuter);
      animated.add(wheelSet);
      customUpdate = (t, shot, prog) => {
        const st = normPropState(shot.prop_state, shot);
        const speed = st === "hook_idle" ? 1.8 : 4.2;
        wheelSet.rotation.x = t * speed;
        if (st === "tension_peak" || st === "twist_reveal" || st === "mechanism_closeup") {
          wheelSet.position.x = Math.sin(prog * Math.PI) * 0.14;
          animated.rotation.y = Math.sin(prog * Math.PI) * 0.12;
        } else {
          wheelSet.position.x = 0;
          animated.rotation.y = 0;
        }
        focusTarget.set(basePos.x, basePos.y + 0.68, basePos.z);
      };
      break;
    }

    // 6. ROOFTOP FAKE HOUSES (open steel truss factory bay below + Canvas2D suburb houses on roof)
    case "rooftop_fake_houses": {
      height = 2.3;
      propWidth = 3.2;
      // Open steel truss columns supporting the roof deck (no opaque front cover!)
      for (const cx of [-1.32, 1.32]) {
        for (const cz of [-0.72, 0.72]) {
          const col = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.05, 0.12), darkIron);
          col.position.set(cx, 0.52, cz);
          animated.add(col);
        }
      }
      // Corrugated steel roof deck + bright green turf + asphalt street
      const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.12, 1.75), steel);
      roofDeck.position.y = 1.06;
      const turf = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.08, 1.65), green);
      turf.position.y = 1.15;
      const street = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.03, 0.42), darkIron);
      street.position.set(0, 1.2, 0.48);
      animated.add(roofDeck, turf, street);
      for (let dx = -1.1; dx <= 1.15; dx += 0.45) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.035, 0.05), gold);
        dash.position.set(dx, 1.21, 0.48);
        animated.add(dash);
      }
      // 3 Canvas2D textured suburban houses on the roof
      const houseColors = ["#fef3c7", "#fed7aa", "#dbeafe"];
      const roofColors = ["#dc2626", "#2563eb", "#b45309"];
      [-0.88, 0.0, 0.88].forEach((hx, idx) => {
        const wallTex = ctex(`suburb_house_${idx}`, 128, 128, (g) => {
          g.fillStyle = houseColors[idx];
          g.fillRect(0, 0, 128, 128);
          g.strokeStyle = "#201628";
          g.lineWidth = 6;
          g.strokeRect(4, 4, 120, 120);
          g.fillStyle = "#fef08a";
          g.fillRect(18, 28, 32, 34);
          g.fillRect(78, 28, 32, 34);
          g.strokeRect(18, 28, 32, 34);
          g.strokeRect(78, 28, 32, 34);
          g.fillStyle = "#7c2d12";
          g.fillRect(48, 72, 32, 52);
          g.strokeRect(48, 72, 32, 52);
        });
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(0.52, 0.42, 0.48),
          new THREE.MeshLambertMaterial({ map: wallTex })
        );
        body.position.set(hx, 1.4, -0.15);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.28, 4).rotateY(Math.PI / 4), toneMat(roofColors[idx]));
        roof.position.set(hx, 1.74, -0.15);
        animated.add(body, roof);
      });
      // Miniature trees & parked car on roof
      for (const tx of [-0.44, 0.44]) {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.24, 6), wood);
        trunk.position.set(tx, 1.31, -0.45);
        const crown = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), toneMat("#16a34a"));
        crown.position.set(tx, 1.48, -0.45);
        animated.add(trunk, crown);
      }
      const tinyCar = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.16), red);
      tinyCar.position.set(-0.4, 1.28, 0.48);
      animated.add(tinyCar);
      // Twin-engine silver WW2 bomber inside the open factory bay underneath
      const bomber = new THREE.Group();
      bomber.position.set(0, 0.42, 0);
      const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 1.45, 12).rotateX(Math.PI / 2), toneMat("#cbd5e1"));
      const wing = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.08, 0.46), toneMat("#e2e8f0"));
      wing.position.set(0, 0.04, 0.05);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.28, 0.08), toneMat("#94a3b8"));
      tail.position.set(0, 0.14, -0.62);
      const props: THREE.Mesh[] = [];
      for (const ex of [-0.55, 0.55]) {
        const nac = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.34, 10).rotateX(Math.PI / 2), darkIron);
        nac.position.set(ex, 0.02, 0.22);
        const propBlade = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.03), gold);
        propBlade.position.set(ex, 0.02, 0.4);
        bomber.add(nac, propBlade);
        props.push(propBlade);
      }
      bomber.add(fuse, wing, tail);
      animated.add(bomber);
      customUpdate = (t, shot) => {
        const st = normPropState(shot.prop_state, shot);
        props.forEach((p) => { p.rotation.z = t * 14; });
        if (st === "twist_reveal" || st === "mechanism_closeup") {
          focusTarget.set(basePos.x, basePos.y + 0.55, basePos.z);
        } else {
          focusTarget.set(basePos.x, basePos.y + 1.18, basePos.z);
        }
      };
      break;
    }

    // 7. PALM TREE WARSHIP (sculpted minesweeper hull + fanned multi-frond palm jungle island + Act5 peel)
    case "palm_tree_warship": {
      height = 2.6;
      propWidth = 4.2;
      const ship = buildWarshipModel(animated, { style: "minesweeper_camo", scale: 1.28 });
      if (ship.camoGroup) {
        cutawayPanels.push({
          mesh: ship.camoGroup,
          closedPos: new THREE.Vector3(0, 0, 0),
          openOffset: new THREE.Vector3(0, 2.2, -0.6),
        });
      }
      customUpdate = (t, shot, prog) => {
        const st = normPropState(shot.prop_state, shot);
        animated.rotation.z = Math.sin(t * 1.8) * 0.03;
        animated.position.y = Math.sin(t * 1.8) * 0.06;
        ship.turretFore.rotation.y = Math.sin(t * 0.8) * 0.22;
        ship.wakeL.visible = st === "tension_peak" || st === "twist_reveal";
        ship.wakeR.visible = ship.wakeL.visible;
        if (ship.camoGroup) {
          if (st === "hook_idle") {
            ship.camoGroup.visible = false;
          } else if (st === "action_build") {
            ship.camoGroup.visible = true;
            ship.camoGroup.position.y = (1 - prog) * 1.4;
            ship.camoGroup.rotation.x = 0;
          } else if (st === "twist_reveal" || st === "mechanism_closeup") {
            ship.camoGroup.visible = true;
            ship.camoGroup.position.y = 1.75 * Math.min(1, prog * 1.2);
            ship.camoGroup.rotation.x = -0.25 * Math.min(1, prog * 1.2);
          } else {
            ship.camoGroup.visible = true;
            ship.camoGroup.position.y = 0;
            ship.camoGroup.rotation.x = 0;
          }
        }
        focusTarget.set(basePos.x, basePos.y + 1.05, basePos.z);
      };
      break;
    }

    // 8. INFLATABLE RUBBER TANK (M4 Sherman silhouette + Canvas2D star + 4 overhead lift anchors)
    case "inflatable_rubber_tank": {
      height = 2.0;
      propWidth = 2.8;
      const tankTex = ctex("rubber_tank_tex", 256, 128, (g) => {
        g.fillStyle = "#627345";
        g.fillRect(0, 0, 256, 128);
        g.strokeStyle = "#3f4c2b";
        g.lineWidth = 4;
        g.strokeRect(6, 6, 244, 116);
        // White Allied star
        g.fillStyle = "#f8fafc";
        g.beginPath();
        for (let i = 0; i < 5; i++) {
          const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5;
          const x = 128 + Math.cos(a) * 28;
          const y = 64 + Math.sin(a) * 28;
          if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.closePath();
        g.fill();
      });
      const olive = new THREE.MeshLambertMaterial({ map: tankTex });
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.56, 1.18), olive);
      hull.position.y = 0.42;
      for (const side of [-0.58, 0.58]) {
        const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.26, 0.16), darkIron);
        skirt.position.set(0, 0.18, side);
        animated.add(skirt);
        for (let wx = -0.78; wx <= 0.78; wx += 0.39) {
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.18, 12).rotateX(Math.PI / 2), steel);
          wheel.position.set(wx, 0.16, side);
          animated.add(wheel);
        }
      }
      const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.52, 0.44, 14), olive);
      turret.position.set(-0.08, 0.9, 0);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 1.25, 10).rotateZ(Math.PI / 2), toneMat("#4d5c35"));
      barrel.position.set(0.84, 0.92, 0);
      const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.16, 10).rotateZ(Math.PI / 2), darkIron);
      muzzle.position.set(1.45, 0.92, 0);
      const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.22, 10).rotateZ(Math.PI / 2), gold);
      valve.position.set(-1.16, 0.44, 0);
      animated.add(hull, turret, barrel, muzzle, valve);

      dynamicAnchors.prop_lift_1 = new THREE.Vector3(basePos.x - 1.35, basePos.y, basePos.z + 0.55);
      dynamicAnchors.prop_lift_2 = new THREE.Vector3(basePos.x - 0.45, basePos.y, basePos.z + 0.55);
      dynamicAnchors.prop_lift_3 = new THREE.Vector3(basePos.x + 0.45, basePos.y, basePos.z + 0.55);
      dynamicAnchors.prop_lift_4 = new THREE.Vector3(basePos.x + 1.35, basePos.y, basePos.z + 0.55);

      customUpdate = (t, shot, prog) => {
        const st = normPropState(shot.prop_state, shot);
        if (st === "tension_peak" || st === "twist_reveal" || st === "mechanism_closeup") {
          const lift = st === "tension_peak" ? prog * 1.62 : 1.62;
          animated.position.y = lift + Math.sin(t * 4.0) * 0.06;
          animated.scale.y = 1.0 - Math.sin(t * 7.0) * 0.05;
        } else {
          animated.position.y = 0;
          animated.scale.y = 1.0;
        }
        focusTarget.set(basePos.x, basePos.y + animated.position.y + 0.65, basePos.z);
      };
      break;
    }

    // 9. DAZZLE ZEBRA SHIP (sculpted WW1 dreadnought + HD Wilkinson dazzle camo + animated torpedo & false heading)
    case "dazzle_zebra_ship": {
      height = 2.6;
      propWidth = 4.2;
      const ship = buildWarshipModel(animated, { style: "dazzle_dreadnought", scale: 1.28 });
      const headingSign = new THREE.Mesh(
        new THREE.PlaneGeometry(1.65, 0.48),
        new THREE.MeshBasicMaterial({ map: makeCanvasLabelTex("FALSE HEADING", "#0f172a", "#38bdf8", "#f43f5e", "OPTICAL ILLUSION") })
      );
      headingSign.position.set(0, 2.65, 0.25);
      headingSign.layers.set(NOINK);
      animated.add(headingSign);
      customUpdate = (t, shot, prog) => {
        const st = normPropState(shot.prop_state, shot);
        animated.rotation.z = Math.sin(t * 2.0) * 0.032;
        animated.position.y = Math.sin(t * 1.9) * 0.05;
        ship.turretFore.rotation.y = Math.sin(t * 1.1) * 0.28;
        ship.turretAft.rotation.y = Math.PI - Math.sin(t * 1.1) * 0.28;
        const showTorp = st === "tension_peak" || st === "twist_reveal" || st === "mechanism_closeup";
        if (ship.torpedoGroup) {
          ship.torpedoGroup.visible = showTorp;
          ship.torpedoGroup.position.x = -1.6 + prog * 3.2;
        }
        headingSign.visible = st === "twist_reveal" || st === "mechanism_closeup";
        focusTarget.set(basePos.x, basePos.y + 1.05, basePos.z);
      };
      break;
    }

    // 10. WOODEN EIFFEL DECOY (parabolic 4-leg open timber lattice + arches + 2 decks + glowing bulbs + Haussmann flats)
    case "wooden_eiffel_decoy": {
      height = 3.45;
      propWidth = 3.3;
      const tower = addEiffelTower(animated, {
        height: 3.25,
        baseRadius: 0.92,
        mainMat: wood,
        trimMat: toneMat("#5c371c"),
        withDecoyLights: true,
      });
      // Flanking miniature Haussmann Parisian buildings (open, never covering the Eiffel tower!)
      addHaussmannBuilding(animated, 0.68, 0.88, 0.56, -1.28, 0, -0.22, true, "eiffel_haus_l");
      addHaussmannBuilding(animated, 0.68, 0.94, 0.56, 1.28, 0, -0.22, true, "eiffel_haus_r");
      // Vintage Paris green lampposts
      const lampMat = toneMat("#14532d");
      const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.0, 0.7) });
      for (const lx of [-0.95, 0.95]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.038, 0.62, 8), lampMat);
        post.position.set(lx, 0.31, 0.52);
        const globe = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), bulbMat);
        globe.position.set(lx, 0.65, 0.52);
        globe.layers.set(NOINK);
        animated.add(post, globe);
      }
      const decoyFlat = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.78, 0.06),
        new THREE.MeshBasicMaterial({ map: makeCanvasLabelTex("WOOD DECOY", "#78350f", "#fde68a", "#f59e0b", "15 MI NORTH") })
      );
      decoyFlat.position.set(-1.26, 0.42, 0.55);
      decoyFlat.layers.set(NOINK);
      animated.add(decoyFlat);
      cutawayPanels.push({ mesh: decoyFlat, closedPos: new THREE.Vector3(-1.26, 0.42, 0.55), openOffset: new THREE.Vector3(-1.5, -0.2, 0.4) });
      customUpdate = (t, shot) => {
        const st = normPropState(shot.prop_state, shot);
        if (tower.beacon) tower.beacon.scale.setScalar(0.92 + Math.sin(t * 6) * 0.15);
        tower.bulbs.forEach((b, i) => {
          b.visible = st !== "hook_idle" || i % 2 === 0;
        });
        decoyFlat.visible = st !== "twist_reveal" && st !== "mechanism_closeup";
        focusTarget.set(basePos.x, basePos.y + 1.55, basePos.z);
      };
      break;
    }

    // 11. TURF SHOP TUNNEL VAULT (hinged trapdoor + rolled turf rack + tunnel chute into gold-stacked vault!)
    case "turf_shop_tunnel_vault": {
      height = 2.25;
      propWidth = 2.9;
      const turfFloor = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.14, 1.25), wood);
      turfFloor.position.set(0, 1.28, 0);
      const trapdoor = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.12, 0.75), toneMat("#78350f"));
      trapdoor.position.set(-0.35, 1.36, 0.08);
      const turfGroup = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.9, 12).rotateX(Math.PI / 2), green);
        roll.position.set(-0.7 + i * 0.36, 1.54, 0.05);
        turfGroup.add(roll);
      }
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(1.65, 0.52),
        new THREE.MeshBasicMaterial({ map: makeCanvasLabelTex("TURF & SOD CO.", "#14532d", "#dcfce7", "#4ade80", "80M TUNNEL BELOW") })
      );
      sign.position.set(-0.2, 2.02, 0.42);
      sign.layers.set(NOINK);
      // Vault chamber + round gold vault door + gold bullion bars on right
      const vaultDoor = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.18, 22).rotateX(Math.PI / 2), gold);
      vaultDoor.position.set(0.75, 0.65, -0.15);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 8, 16), darkIron);
      wheel.position.set(0.75, 0.65, -0.04);
      const bars = new THREE.Group();
      for (let bi = 0; bi < 3; bi++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.18), gold);
        bar.position.set(0.32 + bi * 0.32, 0.1, 0.32);
        bars.add(bar);
      }
      const chute = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.35, 10), toneMat("#573b26"));
      chute.position.set(-0.35, 0.62, -0.1);
      chute.rotation.z = -0.35;
      const sparks = createSparkCluster(animated, 6);
      animated.add(turfFloor, trapdoor, turfGroup, sign, vaultDoor, wheel, bars, chute);
      customUpdate = (_t, shot, prog) => {
        const st = normPropState(shot.prop_state, shot);
        const open = st === "action_build" ? prog : (st === "tension_peak" || st === "twist_reveal" || st === "mechanism_closeup" ? 1 : 0);
        turfGroup.position.x = -open * 0.85;
        trapdoor.rotation.z = open * 1.15;
        chute.visible = st !== "hook_idle";
        sparks.update(st === "tension_peak", prog, 0.25, 0.45, 0.15);
        focusTarget.set(basePos.x, basePos.y + 1.05, basePos.z);
      };
      break;
    }

    // 12. MOUNTAIN OF PUDDING (grows layer by layer + barcode labels + shopping cart + FREE FLIGHT passes!)
    case "mountain_of_pudding": {
      height = 2.35;
      propWidth = 2.8;
      const cupBrown = toneMat("#6b3e26");
      const foilGold = toneMat("#fbbf24");
      const labelWhite = toneMat("#f8fafc");
      const cups: THREE.Group[] = [];
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 4 - row; col++) {
          const g = new THREE.Group();
          const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.26, 12), cupBrown);
          const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.04, 12), foilGold);
          lid.position.y = 0.14;
          const barcode = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.02), labelWhite);
          barcode.position.set(0, 0, 0.19);
          g.add(cup, lid, barcode);
          g.position.set((col - (3 - row) * 0.5) * 0.52, 0.18 + row * 0.31, 0);
          animated.add(g);
          cups.push(g);
        }
      }
      // Small wire shopping cart beside pyramid base
      const cart = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.38, 0.42), steel);
      cart.position.set(-1.12, 0.36, 0.15);
      const flightPass = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.42, 0.04),
        new THREE.MeshBasicMaterial({ map: makeCanvasLabelTex("FREE FLIGHT", "#1e3a8a", "#fde047", "#38bdf8", "1.25M MILES") })
      );
      flightPass.position.set(1.02, 1.15, 0.2);
      flightPass.layers.set(NOINK);
      const board = new THREE.Mesh(
        new THREE.PlaneGeometry(1.75, 0.55),
        new THREE.MeshBasicMaterial({ map: makeCanvasLabelTex("12,150 CUPS", "#78350f", "#fde047", "#f59e0b", "25¢ = FREE TRAVEL") })
      );
      board.position.set(0, 1.92, 0.1);
      board.layers.set(NOINK);
      animated.add(cart, flightPass, board);
      customUpdate = (t, shot, prog) => {
        const st = normPropState(shot.prop_state, shot);
        const visCount = st === "hook_idle" ? 1 : st === "action_build" ? Math.max(1, Math.ceil(cups.length * prog)) : cups.length;
        cups.forEach((c, idx) => {
          c.visible = idx < visCount;
        });
        flightPass.visible = st === "twist_reveal" || st === "mechanism_closeup";
        flightPass.position.y = 1.15 + Math.sin(t * 4) * 0.08;
        focusTarget.set(basePos.x, basePos.y + 0.95, basePos.z);
      };
      break;
    }

    // 13. VIP BUFFET TICKET LOOP (banquet table + gourmet steak plate + lifting cloche dome + 100% REFUND stamp)
    case "vip_buffet_ticket_loop": {
      height = 2.25;
      propWidth = 2.6;
      const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.72, 1.05), white);
      cloth.position.y = 0.38;
      const platter = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.64, 0.07, 20), steel);
      platter.position.y = 0.78;
      const steak = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.12, 10), toneMat("#92400e"));
      steak.position.y = 0.85;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.58, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), gold);
      dome.position.y = 0.82;
      const ticket = new THREE.Mesh(
        new THREE.BoxGeometry(1.32, 0.56, 0.05),
        new THREE.MeshBasicMaterial({ map: makeCanvasLabelTex("VIP 1ST CLASS", "#fef3c7", "#92400e", "#d97706", "300X FREE REBOOK") })
      );
      ticket.position.set(0, 1.82, 0.15);
      ticket.layers.set(NOINK);
      const refundSeal = new THREE.Mesh(
        new THREE.PlaneGeometry(0.95, 0.34),
        new THREE.MeshBasicMaterial({ map: makeCanvasLabelTex("100% REFUND", "#14532d", "#4ade80", "#22c55e") })
      );
      refundSeal.position.set(0.35, 1.56, 0.24);
      refundSeal.layers.set(NOINK);
      animated.add(cloth, platter, steak, dome, ticket, refundSeal);
      customUpdate = (_t, shot, prog) => {
        const st = normPropState(shot.prop_state, shot);
        dome.position.y = st === "hook_idle" ? 0.82 : 1.18;
        refundSeal.visible = st === "twist_reveal" || st === "mechanism_closeup";
        ticket.rotation.y = (st === "twist_reveal" || st === "mechanism_closeup") ? Math.sin(prog * Math.PI * 2) * 0.28 : 0;
        focusTarget.set(basePos.x, basePos.y + 1.15, basePos.z);
      };
      break;
    }

    // 14. WOODEN HUMAN CRATE (slatted planks + metal brackets + air holes + interior seat/flashlight/cans + upside-down flip!)
    case "wooden_human_crate": {
      height = 2.1;
      propWidth = 2.4;
      const crateTex = ctex("human_crate_tex", 256, 256, (g) => {
        g.fillStyle = "#b07d4f";
        g.fillRect(0, 0, 256, 256);
        g.strokeStyle = "#4d2f14";
        g.lineWidth = 6;
        for (let py = 0; py < 256; py += 64) {
          g.strokeRect(4, py + 2, 248, 60);
        }
        // Dark steel corner straps & air holes
        g.fillStyle = "#1e293b";
        for (const [hx, hy] of [[32, 32], [224, 32], [32, 224], [224, 224], [128, 32]] as const) {
          g.beginPath(); g.arc(hx, hy, 9, 0, Math.PI * 2); g.fill();
        }
      });
      const plankMat = toneMat("#a8703f");
      plankMat.map = crateTex;
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.62, 0.14), plankMat);
      backWall.position.set(0, 0.85, -0.46);
      const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.62, 0.96), plankMat);
      sideL.position.set(-0.68, 0.85, -0.02);
      const sideR = sideL.clone();
      sideR.position.x = 0.68;
      const baseFloor = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.12, 1.0), wood);
      baseFloor.position.set(0, 0.08, -0.02);
      const topLid = baseFloor.clone();
      topLid.position.y = 1.66;
      // Interior survival gear visible when front wall peels open!
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.1, 0.5), red);
      cushion.position.set(0, 0.16, -0.02);
      const foodCan = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.16, 10), steel);
      foodCan.position.set(0.45, 0.22, 0.1);
      const flashLight = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 8).rotateZ(Math.PI / 2), gold);
      flashLight.position.set(-0.44, 0.2, 0.12);
      const frontDoor = new THREE.Mesh(
        new THREE.BoxGeometry(1.36, 1.52, 0.1),
        new THREE.MeshBasicMaterial({ map: makeCanvasLabelTex("THIS SIDE UP", "#fef08a", "#991b1b", "#dc2626", "PAINT // AIR FREIGHT") })
      );
      frontDoor.position.set(0, 0.85, 0.44);
      frontDoor.layers.set(NOINK);
      const cratePivot = new THREE.Group();
      cratePivot.position.set(0.74, 0.02, 0);
      const crateBody = new THREE.Group();
      crateBody.position.set(-0.74, -0.02, 0);
      crateBody.add(backWall, sideL, sideR, baseFloor, topLid, cushion, foodCan, flashLight, frontDoor);
      cratePivot.add(crateBody);
      animated.add(cratePivot);
      cutawayPanels.push({ mesh: frontDoor, closedPos: new THREE.Vector3(0, 0.85, 0.44), openOffset: new THREE.Vector3(-1.45, 0.1, 0.45) });
      dynamicAnchors.prop_inside_crate = new THREE.Vector3(basePos.x, basePos.y + 0.18, basePos.z + 0.04);
      customUpdate = (_t, shot, prog) => {
        const sm = shot.scene_mode ?? "default";
        if (sm === "plane_sky" || sm === "birthday_party") {
          animated.visible = false;
          if (sm === "plane_sky") {
            focusTarget.set(basePos.x, basePos.y + 1.55, -1.2);
          } else {
            focusTarget.set(basePos.x, basePos.y + 1.05, basePos.z);
          }
          return;
        }
        animated.visible = true;
        const st = normPropState(shot.prop_state, shot);
        const rawSt = (shot.prop_state || "").trim().toLowerCase();
        if (rawSt === "tipped_side") {
          // Stay calmly resting sideways on the cargo floor (never re-falls repeatedly!)
          cratePivot.rotation.z = -(Math.PI / 2);
          animated.position.x = -0.82;
        } else if (st === "tension_peak") {
          // Pivot around bottom-right edge (0.74, 0.02) so box tips smoothly 90 deg onto its side ONCE!
          const tipEase = Math.min(1, prog * 1.45);
          cratePivot.rotation.z = -(Math.PI / 2) * tipEase;
          animated.position.x = -0.82 * tipEase;
        } else {
          cratePivot.rotation.z = 0;
          animated.position.x = 0;
        }
        animated.rotation.z = 0;
        animated.position.y = 0;
        frontDoor.visible = st !== "twist_reveal" && st !== "mechanism_closeup";
        focusTarget.set(basePos.x, basePos.y + 0.88, basePos.z);
      };
      break;
    }

    // 15. EIFFEL SCRAP CONTRACT (sculpted iron lattice Eiffel Tower + Bill of Sale + cash briefcase + SCAM stamp)
    case "eiffel_scrap_contract": {
      height = 2.4;
      propWidth = 2.8;
      const towerWrap = new THREE.Group();
      towerWrap.position.set(-0.62, 0.0, 0);
      addEiffelTower(towerWrap, {
        height: 2.15,
        baseRadius: 0.54,
        mainMat: darkIron,
        trimMat: steel,
        skipTopBulb: true,
      });
      animated.add(towerWrap);
      const paper = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 1.18, 0.04),
        new THREE.MeshBasicMaterial({ map: makeCanvasLabelTex("BILL OF SALE", "#fffbeb", "#1e293b", "#b91c1c", "7,000 TONS IRON") })
      );
      paper.position.set(0.38, 1.05, 0.12);
      paper.layers.set(NOINK);
      const briefcase = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.42, 0.22), toneMat("#5c3317"));
      briefcase.position.set(0.95, 0.24, 0.18);
      const cashStack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.16), green);
      cashStack.position.set(0.95, 0.5, 0.18);
      const stamp = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.25, 14).rotateX(Math.PI / 2), red);
      stamp.position.set(0.48, 0.85, 0.26);
      animated.add(paper, briefcase, cashStack, stamp);
      customUpdate = (_t, shot, prog) => {
        const st = normPropState(shot.prop_state, shot);
        cashStack.visible = st === "tension_peak" || st === "twist_reveal";
        briefcase.visible = st !== "twist_reveal";
        stamp.position.z = st === "twist_reveal" ? 0.16 + Math.abs(Math.sin(prog * Math.PI)) * 0.16 : 0.26;
        focusTarget.set(basePos.x, basePos.y + 1.05, basePos.z);
      };
      break;
    }

    // 16. DAM GLORY HOLE FUNNEL (flared bell-mouth spillway + L-bend concrete outlet pipe + vortex water rings!)
    case "dam_glory_hole_funnel": {
      height = 2.4;
      propWidth = 3.0;
      const water = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.12, 26), toneMat("#0284c7"));
      water.position.y = 0.88;
      // Flared bell-mouth spillway cone descending into narrow vertical throat
      const bellMouth = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.36, 0.72, 22, 1, true), toneMat("#e2e8f0"));
      bellMouth.position.y = 0.65;
      const verticalPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.05, 18, 1, true), toneMat("#cbd5e1"));
      verticalPipe.position.y = -0.18;
      const outletElbow = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.35, 16).rotateZ(Math.PI / 2), toneMat("#94a3b8"));
      outletElbow.position.set(0.65, -0.68, 0);
      const darkThroat = new THREE.Mesh(new THREE.CircleGeometry(0.35, 18).rotateX(-Math.PI / 2), darkIron);
      darkThroat.position.y = 0.32;
      const frontSlice = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.55, 0.18), toneMat("#64748b"));
      frontSlice.position.set(0, 0.15, 0.78);
      const vortex = createVortexRings(animated, 4, "#7dd3fc");
      animated.add(water, bellMouth, verticalPipe, outletElbow, darkThroat, frontSlice);
      cutawayPanels.push({ mesh: frontSlice, closedPos: new THREE.Vector3(0, 0.15, 0.78), openOffset: new THREE.Vector3(0, -1.9, 0.6) });
      customUpdate = (t, shot) => {
        const st = normPropState(shot.prop_state, shot);
        const swirl = st === "hook_idle" ? 0.5 : 2.9;
        vortex.forEach((r, idx) => {
          r.position.y = 0.94 - ((t * swirl * 0.26 + idx * 0.24) % 0.92);
          r.scale.setScalar(Math.max(0.32, 1.28 - ((0.94 - r.position.y) * 0.95)));
        });
        frontSlice.visible = st !== "twist_reveal" && st !== "mechanism_closeup";
        focusTarget.set(basePos.x, basePos.y + 0.58, basePos.z);
      };
      break;
    }

    // 17. DIMPLED GOLF AIRFLOW (smooth white -> mallet strike ONCE -> Canvas2D dimpled golf ball + red vs cyan wake!)
    case "dimpled_golf_airflow": {
      height = 2.2;
      propWidth = 2.6;
      const dimpleTex = ctex("golf_dimples_tex", 256, 256, (g) => {
        g.fillStyle = "#ffffff";
        g.fillRect(0, 0, 256, 256);
        for (let row = 0; row < 10; row++) {
          for (let col = 0; col < 10; col++) {
            const x = col * 26 + (row % 2) * 13 + 8;
            const y = row * 26 + 10;
            g.fillStyle = "#cbd5e1";
            g.beginPath(); g.arc(x, y, 7.5, 0, Math.PI * 2); g.fill();
            g.strokeStyle = "#94a3b8";
            g.lineWidth = 1.5;
            g.stroke();
          }
        }
      });
      const smoothMat = twoTone(new THREE.MeshLambertMaterial({ color: "#ffffff" }));
      const dimpleMat = twoTone(new THREE.MeshLambertMaterial({ map: dimpleTex }));
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.64, 24, 18), smoothMat);
      ball.position.y = 1.15;
      const tee = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.04, 0.52, 10), wood);
      tee.position.y = 0.28;
      const mallet = new THREE.Group();
      mallet.position.set(0.85, 1.35, 0.15);
      const mHead = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.44, 12).rotateZ(Math.PI / 2), darkIron);
      mHead.position.x = -0.5;
      const mHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.65, 8), wood);
      mHandle.position.set(-0.25, -0.25, 0);
      mallet.add(mHead, mHandle);
      mallet.visible = false;
      const redWake = createWindRibbons(animated, 4, "#ef4444", 3.1);
      const cyanFlow = createWindRibbons(animated, 4, "#22d3ee", 2.6);
      const sparks = createSparkCluster(animated, 8);
      animated.add(ball, tee, mallet);
      customUpdate = (t, shot, prog) => {
        const st = normPropState(shot.prop_state, shot);
        const dimpled = st !== "hook_idle" && !(st === "action_build" && prog < 0.7);
        ball.material = dimpled ? dimpleMat : smoothMat;
        mallet.visible = st === "action_build";
        if (st === "action_build") {
          const hit = Math.min(1, prog / 0.7);
          mallet.rotation.z = -0.8 + hit * 1.1;
          sparks.update(prog >= 0.7, (prog - 0.7) / 0.3, 0.25, 1.25, 0.25);
        } else {
          sparks.update(false, 0);
        }
        redWake.update(st === "tension_peak", t, 4.4, 0.85, 0.42);
        cyanFlow.update(st === "twist_reveal" || st === "mechanism_closeup", t, 4.2, 0.95, 0.16);
        focusTarget.set(basePos.x, basePos.y + 1.15, basePos.z);
      };
      break;
    }

    // 18. REVOLVING DOOR WINDTUNNEL (curved brass-and-glass vestibule drum + 4 framed glass wings + icy cyan wind!)
    case "revolving_door_windtunnel": {
      height = 2.35;
      propWidth = 2.8;
      const drumMat = toneMat("#d6a442");
      const glassMat = toneMat("#7dd3fc");
      const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.06, 8, 28).rotateX(Math.PI / 2), drumMat);
      baseRing.position.y = 0.06;
      const topRing = baseRing.clone();
      topRing.position.y = 1.98;
      const canopyRoof = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.02, 0.12, 24), darkIron);
      canopyRoof.position.y = 2.04;
      const curvedSideL = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.96, 1.92, 16, 1, true, Math.PI * 0.22, Math.PI * 0.56), glassMat);
      curvedSideL.position.y = 1.02;
      const curvedSideR = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.96, 1.92, 16, 1, true, Math.PI * 1.22, Math.PI * 0.56), glassMat);
      curvedSideR.position.y = 1.02;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.95, 12), drumMat);
      shaft.position.y = 1.02;
      const doorGrp = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.78, 0.05), glassMat);
        const rim = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.07), drumMat);
        const ang = (i * Math.PI) / 2;
        wing.rotation.y = ang;
        wing.position.set(Math.cos(ang) * 0.44, 1.0, -Math.sin(ang) * 0.44);
        rim.rotation.y = ang;
        rim.position.set(Math.cos(ang) * 0.44, 1.88, -Math.sin(ang) * 0.44);
        doorGrp.add(wing, rim);
      }
      const wind = createWindRibbons(animated, 4, "#38bdf8", 3.2);
      animated.add(baseRing, topRing, canopyRoof, curvedSideL, curvedSideR, shaft, doorGrp);
      customUpdate = (t, shot) => {
        const st = normPropState(shot.prop_state, shot);
        doorGrp.rotation.y = st === "hook_idle" ? t * 0.65 : t * 2.2;
        wind.update(st === "action_build" || st === "tension_peak" || st === "twist_reveal", t, 4.6, 0.72, 0.3);
        focusTarget.set(basePos.x, basePos.y + 1.08, basePos.z);
      };
      break;
    }

    // 19. ESCALATOR BRUSH GEARS (yellow step borders + handrails + red sneaker + interlocking drive gears behind skirt!)
    case "escalator_brush_gears": {
      height = 2.3;
      propWidth = 2.4;
      const stepTex = ctex("esc_step_tex", 128, 64, (g) => {
        g.fillStyle = "#64748b";
        g.fillRect(0, 0, 128, 64);
        g.strokeStyle = "#eab308";
        g.lineWidth = 10;
        g.strokeRect(4, 4, 120, 56);
      });
      const stepMat = toneMat("#64748b");
      stepMat.map = stepTex;
      const steps: THREE.Mesh[] = [];
      for (let i = 0; i < 6; i++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.14, 0.34), stepMat);
        animated.add(step);
        steps.push(step);
      }
      // Sloped glass & black handrails on both sides
      for (const sx of [-0.54, 0.54]) {
        const brush = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.65, 0.18), darkIron);
        brush.position.set(sx, 0.9, 0);
        brush.rotation.x = -0.78;
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 2.05), darkIron);
        rail.position.set(sx, 1.48, 0);
        rail.rotation.x = -0.68;
        animated.add(brush, rail);
      }
      // Hidden interlocking drive gears underneath the left cutaway skirt!
      const gears: THREE.Mesh[] = [];
      for (const [gi, gy, gz, gr] of [[0, 0.48, 0.25, 0.24], [1, 0.88, -0.18, 0.28], [2, 0.42, -0.35, 0.20]] as const) {
        const gear = new THREE.Mesh(new THREE.CylinderGeometry(gr, gr, 0.1, 10).rotateZ(Math.PI / 2), gi === 1 ? gold : steel);
        gear.position.set(-0.48, gy, gz);
        animated.add(gear);
        gears.push(gear);
      }
      const sneaker = new THREE.Group();
      const shoeBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.36), red);
      const shoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.38), white);
      shoeSole.position.y = -0.09;
      sneaker.add(shoeBody, shoeSole);
      sneaker.position.set(0.2, 0.82, 0.12);
      const sideSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.25, 1.65), steel);
      sideSkirt.position.set(-0.66, 0.72, 0);
      animated.add(sneaker, sideSkirt);
      cutawayPanels.push({ mesh: sideSkirt, closedPos: new THREE.Vector3(-0.66, 0.72, 0), openOffset: new THREE.Vector3(-0.95, 0, 0.5) });
      dynamicAnchors.prop_step = new THREE.Vector3(basePos.x, basePos.y + 0.65, basePos.z + 0.05);

      customUpdate = (t, shot, prog) => {
        const st = normPropState(shot.prop_state, shot);
        steps.forEach((step, idx) => {
          const u = ((idx / steps.length) + t * 0.28) % 1;
          step.position.set(0, 0.18 + u * 1.4, 0.68 - u * 1.36);
        });
        gears.forEach((g, idx) => {
          g.rotation.x = t * (idx % 2 === 0 ? 3.2 : -2.6);
        });
        sideSkirt.visible = st !== "twist_reveal" && st !== "mechanism_closeup";
        if (st === "tension_peak") {
          sneaker.position.x = 0.2 + prog * 0.24;
        } else if (st === "twist_reveal" || st === "mechanism_closeup") {
          sneaker.position.x = 0.44 - Math.min(1, prog * 1.4) * 0.34;
        } else {
          sneaker.position.x = 0.12;
        }
        focusTarget.set(basePos.x, basePos.y + 0.88, basePos.z);
      };
      break;
    }

    // 20. RIDGED GOLD COIN PRESS (embossed gold coin in vise -> knife shaving curl -> grooved reeding collar!)
    case "ridged_gold_coin_press": {
      height = 2.25;
      propWidth = 2.4;
      const coinTex = ctex("royal_coin_tex", 256, 256, (g) => {
        g.fillStyle = "#eab308";
        g.fillRect(0, 0, 256, 256);
        g.strokeStyle = "#92400e";
        g.lineWidth = 10;
        g.beginPath(); g.arc(128, 128, 108, 0, Math.PI * 2); g.stroke();
        g.fillStyle = "#b45309";
        g.font = "900 105px serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText("♛", 128, 130);
      });
      const coinFaceMat = toneMat("#e8ba4a");
      coinFaceMat.map = coinTex;
      const viseBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.35, 0.65), darkIron);
      viseBase.position.y = 0.18;
      const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.18, 28).rotateX(Math.PI / 2), [gold, coinFaceMat, coinFaceMat]);
      coin.position.y = 1.15;
      const grooveRing = new THREE.Group();
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.21), darkIron);
        ridge.position.set(Math.cos(a) * 0.77, 1.15 + Math.sin(a) * 0.77, 0);
        grooveRing.add(ridge);
      }
      const pressCollar = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.09, 10, 28), steel);
      pressCollar.position.y = 1.15;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.16, 0.06), steel);
      blade.position.set(0.84, 1.35, 0.08);
      const curl = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 6, 12, Math.PI * 1.4), gold);
      curl.position.set(0.82, 0.92, 0.12);
      const sparks = createSparkCluster(animated, 8);
      animated.add(viseBase, coin, grooveRing, pressCollar, blade, curl);
      customUpdate = (_t, shot, prog) => {
        const st = normPropState(shot.prop_state, shot);
        blade.visible = st === "action_build" || st === "tension_peak";
        curl.visible = (st === "action_build" && prog > 0.45) || st === "tension_peak";
        grooveRing.visible = st === "twist_reveal" || st === "mechanism_closeup";
        pressCollar.visible = st === "twist_reveal" || st === "mechanism_closeup";
        if (st === "action_build") {
          blade.position.y = 1.65 - prog * 0.85;
          sparks.update(prog > 0.65, (prog - 0.65) / 0.35, 0.68, 1.15, 0.1);
        } else {
          sparks.update(st === "twist_reveal" && prog < 0.4, prog / 0.4, 0, 1.15, 0.18);
        }
        focusTarget.set(basePos.x, basePos.y + 1.15, basePos.z);
      };
      break;
    }

    case "generic_artifact":
    default: {
      height = 2.0;
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.58, 0.72, 14), darkIron);
      ped.position.y = 0.36;
      const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.44, 0), toneMat(accentColor));
      orb.position.y = 1.25;
      animated.add(ped, orb);
      break;
    }
  }

  return {
    id,
    group,
    basePos,
    height,
    propWidth,
    focusTarget,
    dynamicAnchors,
    cutawayPanels,
    getWorldPos: () => focusTarget.clone(),
    update: customUpdate,
  };
}

function brassMatFallback(mat: THREE.MeshLambertMaterial) {
  return mat;
}
