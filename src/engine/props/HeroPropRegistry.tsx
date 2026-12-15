// Iconic Story-Specific 3D Hero Props (All 20 Verified Seed Props + Procedural Fallback).
// Deterministic shot.prop_state machines ("hook_idle" | "action_build" | "tension_peak" | "twist_reveal" | "mechanism_closeup" + Otis aliases),
// dynamicAnchors (world coordinates for prop-mounted actors), cutawayPanels (peelable Hero Prop covers), and live focusTarget.
import * as THREE from "three";
import { twoTone } from "../world/shade";
import { ctex } from "../sets/paint";
import { NOINK } from "../post/ink";
import { addEiffelTower, addHaussmannBuilding, buildWarshipModel } from "./bespokeBuilders";
import { buildCustomHeroProp, hasCustomAsset } from "./CustomAssetRenderer";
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
  thermalTargets?: THREE.Mesh[];
  handlesSceneModes?: boolean;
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
  const thermalTargets: THREE.Mesh[] = [];
  let handlesSceneModes = false;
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

  if (hasCustomAsset(id)) {
    const customInst = buildCustomHeroProp(id, world, parent, basePos);
    if (customInst) {
      parent.remove(group);
      return customInst;
    }
  }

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
      const glassFacadeMat = twoTone(
        new THREE.MeshLambertMaterial({
          map: skyscraperGlassHD("propSkyscraperFacade", "#1d4e72", "#fde68a", "#7dd3fc"),
        })
      );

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

    // 3. BOMBER BLUEPRINT BOARD (Detailed top-down B-17 blueprint + red clusters + chalk rings + snap-on green armor + cutaway sheet)
    case "bomber_blueprint_board": {
      height = 2.45;
      propWidth = 2.6;
      const easelLegL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.4, 0.1), wood);
      easelLegL.position.set(-0.92, 0.7, -0.08);
      easelLegL.rotation.z = 0.08;
      const easelLegR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.4, 0.1), wood);
      easelLegR.position.set(0.92, 0.7, -0.08);
      easelLegR.rotation.z = -0.08;
      const stand = new THREE.Mesh(new THREE.BoxGeometry(2.38, 1.68, 0.14), navy);
      stand.position.set(0, 1.42, 0);

      // Detailed procedural top-down B-17 heavy bomber blueprint texture
      const blueprintTex = ctex("b17_board_blueprint", 512, 360, (g) => {
        g.fillStyle = "#0e2954";
        g.fillRect(0, 0, 512, 360);
        g.strokeStyle = "rgba(125,211,252,0.22)";
        g.lineWidth = 2;
        for (let gx = 24; gx < 512; gx += 28) { g.beginPath(); g.moveTo(gx, 10); g.lineTo(gx, 350); g.stroke(); }
        for (let gy = 24; gy < 360; gy += 28) { g.beginPath(); g.moveTo(10, gy); g.lineTo(502, gy); g.stroke(); }
        g.strokeStyle = "#38bdf8";
        g.lineWidth = 5;
        g.strokeRect(10, 10, 492, 340);
        // Header bar
        g.fillStyle = "#7dd3fc";
        g.font = "900 22px 'Courier New', monospace";
        g.textAlign = "left";
        g.fillText("SRG 1943 // BOMBER HIT SURVEY", 24, 38);
        // Top-down B-17 bomber silhouette centered at (256, 194)
        const cx = 256, cy = 194;
        g.fillStyle = "#cbd5e1";
        g.strokeStyle = "#f0f9ff";
        g.lineWidth = 3;
        // Swept main wings
        g.beginPath();
        g.moveTo(cx - 24, cy - 36); g.lineTo(cx - 210, cy - 8); g.lineTo(cx - 204, cy + 32); g.lineTo(cx - 24, cy + 20);
        g.closePath(); g.fill(); g.stroke();
        g.beginPath();
        g.moveTo(cx + 24, cy - 36); g.lineTo(cx + 210, cy - 8); g.lineTo(cx + 204, cy + 32); g.lineTo(cx + 24, cy + 20);
        g.closePath(); g.fill(); g.stroke();
        // Fuselage & nose glass
        g.beginPath(); g.roundRect(cx - 24, cy - 126, 48, 256, 20); g.fill(); g.stroke();
        // Horizontal tailplane
        g.fillRect(cx - 78, cy + 88, 156, 28); g.strokeRect(cx - 78, cy + 88, 156, 28);
        // 4 Engine nacelles (vital untouched zones)
        g.fillStyle = "#475569";
        for (const ex of [-114, -64, 64, 114]) {
          g.fillRect(cx + ex - 10, cy - 42, 20, 34);
          g.strokeRect(cx + ex - 10, cy - 42, 20, 34);
        }
        // Cockpit windshield
        g.fillStyle = "#38bdf8";
        g.fillRect(cx - 14, cy - 98, 28, 18);
      });
      const face = new THREE.Mesh(new THREE.PlaneGeometry(2.18, 1.5), new THREE.MeshBasicMaterial({ map: blueprintTex }));
      face.position.set(0, 1.42, 0.08);
      face.layers.set(NOINK);

      // Dense 3D red bullet-hole markers on outer wings & rear fuselage/tail
      const redDots = new THREE.Group();
      for (const [dx, dy] of [
        [-0.78, 1.42], [-0.66, 1.34], [-0.52, 1.46], [-0.84, 1.32],
        [0.76, 1.44], [0.64, 1.35], [0.50, 1.45], [0.82, 1.33],
        [-0.04, 1.14], [0.05, 1.04], [-0.24, 0.94], [0.24, 0.96],
      ]) {
        const d = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), red);
        d.position.set(dx, dy, 0.11);
        redDots.add(d);
      }

      // Chalk rings encircling the UNTOUCHED vital engines & cockpit
      const chalkRings = new THREE.Group();
      const chalkMat = new THREE.MeshBasicMaterial({ color: "#fde047" });
      for (const [cx0, cy0, rr] of [[0, 1.78, 0.16], [-0.32, 1.50, 0.13], [0.32, 1.50, 0.13]] as const) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.02, 8, 24), chalkMat);
        ring.position.set(cx0, cy0, 0.115);
        ring.layers.set(NOINK);
        chalkRings.add(ring);
      }

      // Glowing green steel armor plates snapping onto untouched engines & cockpit
      const greenArmor = new THREE.Group();
      for (const [gx, gy, gw, gh] of [[0, 1.78, 0.24, 0.26], [-0.32, 1.50, 0.22, 0.20], [0.32, 1.50, 0.22, 0.20]] as const) {
        const plate = new THREE.Mesh(new THREE.BoxGeometry(gw, gh, 0.065), green);
        plate.position.set(gx, gy, 0.13);
        greenArmor.add(plate);
      }

      // Peelable translucent "SURVIVOR BIAS OVERLAY" cutaway sheet for Act 5 cutaway_reveal (s19)
      const overlaySheet = new THREE.Mesh(
        new THREE.PlaneGeometry(2.14, 1.46),
        new THREE.MeshBasicMaterial({
          map: makeCanvasLabelTex("RETURNED PLANES ONLY", "#7f1d1d", "#fecaca", "#ef4444", "MISSING LOST BOMBERS"),
          transparent: true,
          opacity: 0.88,
        })
      );
      overlaySheet.position.set(0, 1.42, 0.16);
      overlaySheet.layers.set(NOINK);
      overlaySheet.visible = false;
      cutawayPanels.push({
        mesh: overlaySheet,
        closedPos: new THREE.Vector3(0, 1.42, 0.16),
        openOffset: new THREE.Vector3(1.85, 0.35, 0.4),
        closedRot: new THREE.Euler(0, 0, 0),
        openRot: new THREE.Euler(0, 0.5, -0.18),
      });

      animated.add(easelLegL, easelLegR, stand, face, redDots, chalkRings, greenArmor, overlaySheet);
      customUpdate = (t, shot, prog) => {
        const st = normPropState(shot.prop_state, shot);
        const isCut = shot.rig?.type === "cutaway_reveal";
        redDots.visible = true;
        chalkRings.visible = st === "tension_peak" || st === "twist_reveal" || st === "mechanism_closeup";
        chalkRings.scale.setScalar(1.0 + Math.sin(t * 6) * 0.05);
        greenArmor.visible = st === "twist_reveal" || st === "mechanism_closeup";
        const snap = st === "twist_reveal" ? Math.min(1, prog * 1.8) : 1.0;
        greenArmor.position.z = (1 - snap) * 0.45;
        greenArmor.scale.setScalar(1.0 + Math.sin(t * 5) * 0.05);
        if (!isCut) {
          overlaySheet.visible = false;
          overlaySheet.position.set(0, 1.42, 0.16);
          overlaySheet.rotation.set(0, 0, 0);
        }
        focusTarget.set(basePos.x, basePos.y + 1.42, basePos.z);
      };
      break;
    }

    // 4. HOLLOW SKYSCRAPER WIND (Supertall with peelable solid glass cladding sleeve -> red vortices vs cyan pass-through!)
    case "hollow_skyscraper_wind": {
      height = 3.7;
      propWidth = 2.2;
      const tower = new THREE.Group();
      const glassTowerMat = twoTone(
        new THREE.MeshLambertMaterial({
          map: skyscraperGlassHD("propHollowTower", "#1e3a5f", "#fde68a", "#7dd3fc"),
        })
      );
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

      // Peelable solid glass cladding sleeve sealing the 2 wind floors during solid-tower sway (s08-s12) & cutaway_reveal (s19)
      const claddingSleeve = new THREE.Mesh(new THREE.BoxGeometry(1.49, 0.92, 1.19), glassTowerMat);
      claddingSleeve.position.set(0, 1.68, 0);
      cutawayPanels.push({
        mesh: claddingSleeve,
        closedPos: new THREE.Vector3(0, 1.68, 0),
        openOffset: new THREE.Vector3(1.85, 0.25, 0.75),
        closedRot: new THREE.Euler(0, 0, 0),
        openRot: new THREE.Euler(0, 0.4, -0.22),
      });

      // Miniature penthouse sloshing coffee cup gag on the upper ledge during sway!
      const mugGrp = new THREE.Group();
      mugGrp.position.set(0.45, 3.88, 0.32);
      const mugBody = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.18, 12), white);
      const coffeeTop = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.03, 12), toneMat("#5c3317"));
      coffeeTop.position.y = 0.085;
      mugGrp.add(mugBody, coffeeTop);

      tower.add(bot, top, crown, spire, beacon, midSlab, claddingSleeve, mugGrp);
      animated.add(tower);

      const redVortex = createWindRibbons(animated, 6, "#f87171", 3.2);
      const cyanFlow = createWindRibbons(animated, 6, "#67e8f9", 3.6);
      customUpdate = (t, shot) => {
        const st = normPropState(shot.prop_state, shot);
        const isCut = shot.rig?.type === "cutaway_reveal";
        const isSolidSway = st === "action_build" || st === "tension_peak";
        beacon.scale.setScalar(0.8 + 0.45 * Math.sin(t * 4.5));
        if (!isCut) {
          claddingSleeve.visible = isSolidSway;
          claddingSleeve.position.set(0, 1.68, 0);
          claddingSleeve.rotation.set(0, 0, 0);
        }
        mugGrp.visible = isSolidSway;
        if (isSolidSway) {
          mugGrp.rotation.z = Math.sin(t * 8.5) * 0.28;
        }
        redVortex.update(isSolidSway, t, 4.8, 1.48, 0.48);
        cyanFlow.update(!isSolidSway, t, st === "hook_idle" ? 2.6 : 5.4, 1.48, 0.11);
        tower.rotation.z = st === "tension_peak" ? Math.sin(t * 6.5) * 0.095 : st === "action_build" ? Math.sin(t * 4.5) * 0.045 : 0.0;
        focusTarget.set(basePos.x, basePos.y + 1.8, basePos.z);
      };
      break;
    }

    // 5. CONICAL TRAIN WHEELS (Curved track aligned with bridge + thermalTargets + sparks + peelable bogie shroud!)
    case "conical_train_wheels": {
      height = 1.75;
      propWidth = 2.8;
      // Gently curved demonstration track aligned along X (coherent with canyonBridge rails!)
      const trackGrp = new THREE.Group();
      for (let si = 0; si < 9; si++) {
        const u = (si / 8) - 0.5;
        const tx = u * 3.2;
        const curveZ = -Math.sin((u + 0.5) * Math.PI) * 0.28;
        const tie = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 1.85), wood);
        tie.position.set(tx, 0.02, curveZ);
        trackGrp.add(tie);
        for (const rz of [-0.68, 0.68]) {
          const rSeg = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.11), steel);
          rSeg.position.set(tx, 0.09, curveZ + rz);
          trackGrp.add(rSeg);
        }
      }
      animated.add(trackGrp);

      // Wheelset straddling the two Z-spaced rails (axle along Z so camera sees both cones & lateral shift clearly!)
      const wheelSet = new THREE.Group();
      wheelSet.position.set(0, 0.66, -0.22);
      const wheelMatL = toneMat("#7b8a9e");
      const wheelMatR = toneMat("#7b8a9e");
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 1.78, 12).rotateX(Math.PI / 2), darkIron);
      // Front cone (+Z): wide inner diameter toward center, narrow outer diameter toward +Z
      const wheelFront = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.56, 0.26, 24).rotateX(Math.PI / 2), wheelMatL);
      wheelFront.position.set(0, 0, 0.68);
      const flangeF = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.045, 8, 24), toneMat("#22c55e"));
      flangeF.position.set(0, 0, 0.54);
      const outerRingF = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.036, 8, 24), toneMat("#f59e0b"));
      outerRingF.position.set(0, 0, 0.81);
      // Back cone (-Z): mirror cone
      const wheelBack = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.36, 0.26, 24).rotateX(Math.PI / 2), wheelMatR);
      wheelBack.position.set(0, 0, -0.68);
      const flangeB = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.045, 8, 24), toneMat("#22c55e"));
      flangeB.position.set(0, 0, -0.54);
      const outerRingB = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.036, 8, 24), toneMat("#f59e0b"));
      outerRingB.position.set(0, 0, -0.81);
      thermalTargets.push(wheelFront, wheelBack);
      wheelSet.add(axle, wheelFront, flangeF, outerRingF, wheelBack, flangeB, outerRingB);
      animated.add(wheelSet);

      // Peelable cast-steel locomotive bogie wheel-guard shroud for cutaway_reveal (s19)
      const bogieShroud = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.72, 1.92), darkIron);
      bogieShroud.position.set(0, 0.86, -0.22);
      bogieShroud.visible = false;
      animated.add(bogieShroud);
      cutawayPanels.push({
        mesh: bogieShroud,
        closedPos: new THREE.Vector3(0, 0.86, -0.22),
        openOffset: new THREE.Vector3(0, 1.65, -0.6),
        closedRot: new THREE.Euler(0, 0, 0),
        openRot: new THREE.Euler(-0.35, 0, 0.15),
      });

      const railSparks = createSparkCluster(animated, 10);
      customUpdate = (t, shot, prog) => {
        const st = normPropState(shot.prop_state, shot);
        const isCut = shot.rig?.type === "cutaway_reveal";
        const speed = st === "hook_idle" ? 1.8 : 4.5;
        wheelSet.rotation.z = -t * speed;
        if (!isCut) {
          bogieShroud.visible = false;
          bogieShroud.position.set(0, 0.86, -0.22);
          bogieShroud.rotation.set(0, 0, 0);
        }
        if (st === "tension_peak" || st === "twist_reveal" || st === "mechanism_closeup") {
          // Lateral self-centering shift across the curve: front rides wide rim, back rides narrow rim!
          wheelSet.position.z = -0.22 + Math.sin(prog * Math.PI) * 0.15;
          wheelSet.rotation.y = Math.sin(prog * Math.PI) * 0.14;
        } else {
          wheelSet.position.z = -0.22;
          wheelSet.rotation.y = 0;
        }
        const sparkOn = shot.rig?.type === "thermal_glow" || st === "tension_peak";
        railSparks.update(sparkOn, (t * 1.8) % 1, 0.15, 0.18, 0.45);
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
          twoTone(new THREE.MeshLambertMaterial({ map: wallTex }))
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

    // 7. PALM TREE WARSHIP (sculpted minesweeper hull + dynamic prop_deck anchor + hook palm camo + wake logic + cutaway peel)
    case "palm_tree_warship": {
      height = 2.6;
      propWidth = 4.2;
      const ship = buildWarshipModel(animated, { style: "minesweeper_camo", scale: 1.28 });
      if (ship.camoGroup) {
        cutawayPanels.push({
          mesh: ship.camoGroup,
          closedPos: new THREE.Vector3(0, 0, 0),
          openOffset: new THREE.Vector3(0, 2.35, -0.65),
          closedRot: new THREE.Euler(0, 0, 0),
          openRot: new THREE.Euler(-0.28, 0, 0),
        });
      }
      // 3 ship-deck anchors aligned flush atop the wooden fore/mid/aft deck (0.67 * 1.28 = 0.86m)
      dynamicAnchors.prop_deck_l = new THREE.Vector3(basePos.x - 0.82, basePos.y + 0.86, basePos.z + 0.22);
      dynamicAnchors.prop_deck = new THREE.Vector3(basePos.x + 0.05, basePos.y + 0.86, basePos.z + 0.24);
      dynamicAnchors.prop_deck_r = new THREE.Vector3(basePos.x + 0.88, basePos.y + 0.86, basePos.z + 0.22);

      customUpdate = (t, shot, prog) => {
        const st = normPropState(shot.prop_state, shot);
        const isCut = shot.rig?.type === "cutaway_reveal";
        const bobY = Math.sin(t * 1.8) * 0.05;
        animated.rotation.z = Math.sin(t * 1.8) * 0.028;
        animated.position.y = bobY;
        ship.turretFore.rotation.y = Math.sin(t * 0.8) * 0.22;

        // Motionless daylight island = wake OFF; nighttime stealth dash (s12 / twist_reveal) or open action_build = wake ON!
        const movingAtSea =
          st === "twist_reveal" ||
          shot.id === "s12" ||
          (st === "action_build" && shot.id === "s04");
        ship.wakeL.visible = movingAtSea;
        ship.wakeR.visible = movingAtSea;

        if (ship.camoGroup && !isCut) {
          if (st === "action_build") {
            // Bare steel trapped in Java Sea (s04-s08), then branches drop on in s09+
            const puttingOn = shot.id === "s09" || shot.id === "s10";
            ship.camoGroup.visible = puttingOn;
            ship.camoGroup.position.set(0, puttingOn ? (1 - prog) * 1.2 : 0, 0);
            ship.camoGroup.rotation.set(0, 0, 0);
          } else {
            // On ALL non-cutaway_reveal shots (hook_idle, tension_peak, twist_reveal, mechanism_closeup, s22 finale),
            // settle the palm canopy cleanly back onto the hull so it never floats in mid-air!
            ship.camoGroup.visible = true;
            ship.camoGroup.position.set(0, 0, 0);
            ship.camoGroup.rotation.set(0, 0, 0);
          }
        }
        dynamicAnchors.prop_deck_l.set(basePos.x - 0.82, basePos.y + 0.86 + bobY, basePos.z + 0.22);
        dynamicAnchors.prop_deck.set(basePos.x + 0.05, basePos.y + 0.86 + bobY, basePos.z + 0.24);
        dynamicAnchors.prop_deck_r.set(basePos.x + 0.88, basePos.y + 0.86 + bobY, basePos.z + 0.22);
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
      const olive = twoTone(new THREE.MeshLambertMaterial({ map: tankTex }));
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

    // 9. DAZZLE ZEBRA SHIP (plain battleship grey -> zebra dazzle at tension_peak + transparent split-rangefinder overlay + scaled HUD badge)
    case "dazzle_zebra_ship": {
      height = 2.6;
      propWidth = 4.2;
      const ship = buildWarshipModel(animated, { style: "dazzle_dreadnought", scale: 1.28 });

      // Transparent split-rangefinder optical alignment overlay (replaces opaque box during cutaway_reveal shell_peel!)
      const rangefinderTex = ctex("dazzle_split_rangefinder", 512, 256, (g) => {
        g.clearRect(0, 0, 512, 256);
        g.fillStyle = "rgba(15, 23, 42, 0.22)";
        g.fillRect(0, 0, 512, 256);
        // Horizontal coincidence split line
        g.strokeStyle = "#38bdf8";
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(16, 128);
        g.lineTo(496, 128);
        g.stroke();
        // Upper vs lower misaligned mast alignment ticks
        g.strokeStyle = "#f43f5e";
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(222, 28);
        g.lineTo(222, 122);
        g.moveTo(298, 134);
        g.lineTo(298, 228);
        g.stroke();
        // Reticle frame ticks & label
        g.strokeStyle = "#38bdf8";
        g.lineWidth = 3;
        g.strokeRect(14, 14, 484, 228);
        g.fillStyle = "#fde047";
        g.font = "bold 20px sans-serif";
        g.textAlign = "center";
        g.fillText("SPLIT RANGEFINDER — MAST OFFSET", 256, 42);
      });
      const rangefinderOverlay = new THREE.Mesh(
        new THREE.PlaneGeometry(3.2, 1.55),
        new THREE.MeshBasicMaterial({ map: rangefinderTex, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide })
      );
      rangefinderOverlay.position.set(0, 1.22, 0.92);
      rangefinderOverlay.layers.set(NOINK);
      rangefinderOverlay.visible = false;
      animated.add(rangefinderOverlay);
      cutawayPanels.push({
        mesh: rangefinderOverlay,
        closedPos: new THREE.Vector3(0, 1.22, 0.92),
        openOffset: new THREE.Vector3(0.45, 0.28, 0.35),
      });

      // Scaled-down (~25% smaller) & higher FALSE HEADING HUD badge so it clears character faces and top edge cleanly
      const headingSign = new THREE.Mesh(
        new THREE.PlaneGeometry(1.34, 0.38),
        new THREE.MeshBasicMaterial({ map: makeCanvasLabelTex("FALSE HEADING ±32°", "#0f172a", "#38bdf8", "#f43f5e", "RANGEFINDER OPTICAL ERROR") })
      );
      headingSign.position.set(0, 2.95, 0.25);
      headingSign.layers.set(NOINK);

      const missGeyser = new THREE.Group();
      // Left-side splash geyser where the torpedo misses past the left stern of the ship!
      missGeyser.position.set(-2.35, 0.15, -1.55);
      const geyserCol = new THREE.Mesh(
        new THREE.ConeGeometry(0.45, 1.65, 12),
        new THREE.MeshBasicMaterial({ color: "#e0f2fe", transparent: true, opacity: 0.85 })
      );
      geyserCol.position.y = 0.8;
      geyserCol.layers.set(NOINK);
      missGeyser.add(geyserCol);
      missGeyser.visible = false;

      animated.add(headingSign, missGeyser);
      // 3 ship-deck anchors aligned flush atop the dreadnought wooden deck (0.67 * 1.28 = 0.86m)
      dynamicAnchors.prop_deck_l = new THREE.Vector3(basePos.x - 0.82, basePos.y + 0.86, basePos.z + 0.22);
      dynamicAnchors.prop_deck = new THREE.Vector3(basePos.x + 0.05, basePos.y + 0.86, basePos.z + 0.24);
      dynamicAnchors.prop_deck_r = new THREE.Vector3(basePos.x + 0.88, basePos.y + 0.86, basePos.z + 0.22);

      customUpdate = (t, shot, prog) => {
        const st = normPropState(shot.prop_state, shot);
        const isCut = shot.rig?.type === "cutaway_reveal";
        const bobY = Math.sin(t * 1.9) * 0.05;
        animated.rotation.z = Math.sin(t * 2.0) * 0.03;
        animated.position.y = bobY;
        ship.turretFore.rotation.y = Math.sin(t * 1.1) * 0.28;
        ship.turretAft.rotation.y = Math.PI - Math.sin(t * 1.1) * 0.28;

        // Keep zebra dazzle stripes visible at ALL times on the warship
        ship.setDazzleActive(true);

        // Transparent split-rangefinder overlay ONLY visible during cutaway_reveal
        rangefinderOverlay.visible = isCut;
        if (!isCut) {
          rangefinderOverlay.position.set(0, 1.22, 0.92);
        }

        // Torpedo launches from camera foreground (+Z), races toward the ship, and misses past the LEFT side (-X, -Z)!
        const showTorp = st === "twist_reveal" || shot.id === "s16" || shot.id === "s17";
        if (ship.torpedoGroup) {
          ship.torpedoGroup.visible = showTorp;
          if (showTorp) {
            const isMissShot = shot.id === "s17";
            const x0 = isMissShot ? -1.15 : 0.45;
            const z0 = isMissShot ? 0.35 : 3.25;
            const x1 = isMissShot ? -2.95 : -1.25;
            const z1 = isMissShot ? -2.65 : 0.15;
            const tx = x0 + (x1 - x0) * prog;
            const tz = z0 + (z1 - z0) * prog;
            ship.torpedoGroup.position.set(tx, 0.18, tz);
            // Local +X is torpedo nose; rotate Y so +X points along (x1-x0, 0, z1-z0)
            ship.torpedoGroup.rotation.set(0, Math.atan2(-(z1 - z0), x1 - x0), 0);
          }
        }
        missGeyser.visible = shot.id === "s17" && prog > 0.28;
        if (missGeyser.visible) {
          const gp = (prog - 0.28) / 0.72;
          missGeyser.scale.set(0.6 + gp * 0.75, Math.sin(gp * Math.PI) * 1.4 + 0.25, 0.6 + gp * 0.75);
        }
        headingSign.visible = (st === "twist_reveal" && shot.id !== "s16" && shot.id !== "s17") || st === "mechanism_closeup";
        dynamicAnchors.prop_deck_l.set(basePos.x - 0.82, basePos.y + 0.86 + bobY, basePos.z + 0.22);
        dynamicAnchors.prop_deck.set(basePos.x + 0.05, basePos.y + 0.86 + bobY, basePos.z + 0.24);
        dynamicAnchors.prop_deck_r.set(basePos.x + 0.88, basePos.y + 0.86 + bobY, basePos.z + 0.22);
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

    // 11. TURF SHOP TUNNEL VAULT (Deduplicated to integrate cleanly with turf_shop_bank world: branded lawn van + soil bags + AC duct + concrete drill + vault cash duffels!)
    case "turf_shop_tunnel_vault": {
      height = 2.3;
      propWidth = 3.2;
      // Surface storytelling props positioned cleanly beside the turf storefront (NO duplicate miniature vault!)
      const vanGroup = new THREE.Group();
      vanGroup.position.set(-2.3, 0.0, -1.65);
      const vanBody = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.08, 0.96), toneMat("#16a34a"));
      vanBody.position.y = 0.72;
      const vanCab = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.68, 0.92), toneMat("#15803d"));
      vanCab.position.set(1.25, 0.56, 0);
      const vanWind = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.78), toneMat("#bae6fd"));
      vanWind.position.set(1.52, 0.68, 0);
      const vanLogo = new THREE.Mesh(
        new THREE.PlaneGeometry(1.55, 0.44),
        new THREE.MeshBasicMaterial({ map: makeCanvasLabelTex("GRAMA SHOP", "#14532d", "#dcfce7", "#4ade80", "TURF & SOIL DELIVERY") })
      );
      vanLogo.position.set(-0.05, 0.78, 0.49);
      vanLogo.layers.set(NOINK);
      for (const wx of [-0.62, 1.15]) {
        for (const wz of [-0.46, 0.46]) {
          const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 12).rotateX(Math.PI / 2), darkIron);
          wh.position.set(wx, 0.22, wz);
          vanGroup.add(wh);
        }
      }
      vanGroup.add(vanBody, vanCab, vanWind, vanLogo);

      // Rolled AstroTurf stack + hinged trapdoor + soil bags on shop sidewalk
      const turfGroup = new THREE.Group();
      turfGroup.position.set(-0.25, 0, -1.45);
      for (let i = 0; i < 3; i++) {
        const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.95, 12).rotateX(Math.PI / 2), green);
        roll.position.set(-0.36 + i * 0.36, 0.18, 0);
        turfGroup.add(roll);
      }
      const trapdoor = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.08, 0.75), toneMat("#78350f"));
      trapdoor.position.set(-0.25, 0.04, -1.45);
      const soilBags = new THREE.Group();
      for (let bi = 0; bi < 4; bi++) {
        const bag = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), toneMat("#855a3c"));
        bag.scale.set(1.1, 0.75, 0.9);
        bag.position.set(0.65 + (bi % 2) * 0.34, 0.16 + Math.floor(bi / 2) * 0.24, -1.42);
        soilBags.add(bag);
      }

      // Underground storytelling props aligned directly inside undergroundCutaway's tunnel (y = -4.16, world z = -0.8..-1.3) & vault!
      const acDuct = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 4.6, 10).rotateZ(Math.PI / 2), steel);
      acDuct.position.set(-0.5, -2.18, -0.35);
      const drillRig = new THREE.Group();
      drillRig.position.set(1.85, -3.55, 0.22);
      const drillBody = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.36, 0.34), red);
      const drillBit = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 0.65, 10), steel);
      drillBit.position.y = 0.45;
      drillRig.add(drillBody, drillBit);

      const lootGroup = new THREE.Group();
      lootGroup.position.set(2.05, -4.15, 0.22);
      for (let li = 0; li < 4; li++) {
        const duffel = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.28), toneMat(li % 2 === 0 ? "#15803d" : "#1e293b"));
        duffel.position.set((li % 2) * 0.48 - 0.24, 0.14 + Math.floor(li / 2) * 0.26, (li % 2) * 0.15);
        const cashTop = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.2), toneMat("#4ade80"));
        cashTop.position.set(duffel.position.x, duffel.position.y + 0.16, duffel.position.z);
        lootGroup.add(duffel, cashTop);
      }

      const sparks = createSparkCluster(animated, 8);
      animated.add(vanGroup, turfGroup, trapdoor, soilBags, acDuct, drillRig, lootGroup);
      customUpdate = (t, shot, prog) => {
        const st = normPropState(shot.prop_state, shot);
        const open = st === "action_build" ? prog : (st === "tension_peak" || st === "twist_reveal" || st === "mechanism_closeup" ? 1 : 0);
        turfGroup.position.x = -0.25 - open * 0.72;
        trapdoor.rotation.z = open * 1.15;
        soilBags.visible = st !== "hook_idle";
        acDuct.visible = st === "tension_peak" || st === "twist_reveal" || st === "mechanism_closeup";
        drillRig.visible = st === "tension_peak";
        if (drillRig.visible) drillBit.rotation.y = t * 24;
        // Hide vault cash duffels once prop_state enters twist_reveal or mechanism_closeup so the vault looks emptied!
        lootGroup.visible = st === "hook_idle" || st === "action_build" || st === "tension_peak";
        sparks.update(st === "tension_peak", (t * 2.1) % 1, 1.85, -3.0, -0.75);
        // Focus surface during surface acts, underground during tunnel/vault acts
        const undergroundAct = st === "tension_peak" || st === "twist_reveal" || st === "mechanism_closeup";
        focusTarget.set(basePos.x + (undergroundAct ? 0.55 : -0.45), basePos.y + (undergroundAct ? -3.1 : 0.95), basePos.z - 0.9);
      };
      break;
    }

    // 12. MOUNTAIN OF PUDDING (Dense 30-cup tiered pyramid ON HOOK + wire cart + flying barcodes + charity crate + cutaway carton!)
    case "mountain_of_pudding": {
      height = 2.4;
      propWidth = 3.0;
      handlesSceneModes = true;
      const cupBrown = toneMat("#6b3e26");
      const foilGold = toneMat("#fbbf24");
      const labelWhite = toneMat("#f8fafc");
      const cups: THREE.Group[] = [];
      // Dense 5-tier 2-row deep pyramid (30 visible pudding cups!)
      for (let row = 0; row < 5; row++) {
        const cols = 5 - row;
        for (let col = 0; col < cols; col++) {
          for (const rz of [-0.18, 0.18]) {
            const g = new THREE.Group();
            const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.24, 10), cupBrown);
            const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.035, 10), foilGold);
            lid.position.y = 0.13;
            const barcode = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.02), labelWhite);
            barcode.position.set(0, 0, 0.16);
            g.add(cup, lid, barcode);
            g.position.set((col - (cols - 1) * 0.5) * 0.42, 0.15 + row * 0.27, rz);
            animated.add(g);
            cups.push(g);
          }
        }
      }
      // Wire-frame grocery cart beside pyramid
      const cartGrp = new THREE.Group();
      cartGrp.position.set(-1.35, 0, 0.25);
      const cartBasket = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.44, 0.48), steel);
      cartBasket.position.y = 0.52;
      const cartHandle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.52), red);
      cartHandle.position.set(-0.34, 0.84, 0);
      for (const lx of [-0.25, 0.25]) {
        for (const lz of [-0.2, 0.2]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 6), darkIron);
          leg.position.set(lx, 0.2, lz);
          cartGrp.add(leg);
        }
      }
      cartGrp.add(cartBasket, cartHandle);

      // Animated peeling barcode strips soaring into mail envelope (s13-s15)
      const barcodesGroup = new THREE.Group();
      const barcodeStrips: THREE.Mesh[] = [];
      for (let bi = 0; bi < 6; bi++) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.02), labelWhite);
        strip.position.set(-0.4 + bi * 0.16, 1.45, 0.32);
        barcodesGroup.add(strip);
        barcodeStrips.push(strip);
      }

      // Salvation Army donation crate (visible in twist_reveal / garage_drop s16+)
      const charityCrate = new THREE.Group();
      charityCrate.position.set(1.28, 0.0, 0.22);
      const cBox = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.62, 0.62), wood);
      cBox.position.y = 0.31;
      const cLabel = new THREE.Mesh(
        new THREE.PlaneGeometry(0.68, 0.36),
        new THREE.MeshBasicMaterial({ map: makeCanvasLabelTex("CHARITY DROP", "#991b1b", "#fef9c3", "#ef4444", "TAX DEDUCTIBLE") })
      );
      cLabel.position.set(0, 0.34, 0.32);
      cLabel.layers.set(NOINK);
      charityCrate.add(cBox, cLabel);

      // Peelable cardboard bulk shipping carton for cutaway_reveal (s20)
      const shippingCarton = new THREE.Mesh(
        new THREE.BoxGeometry(1.95, 1.38, 1.05),
        new THREE.MeshBasicMaterial({ map: makeCanvasLabelTex("HEALTHY CHOICE", "#b45309", "#fef3c7", "#f59e0b", "12,150 CUPS // LOT") })
      );
      shippingCarton.position.set(0, 0.72, 0.12);
      shippingCarton.layers.set(NOINK);
      shippingCarton.visible = false;
      cutawayPanels.push({
        mesh: shippingCarton,
        closedPos: new THREE.Vector3(0, 0.72, 0.12),
        openOffset: new THREE.Vector3(0, 1.9, 0.85),
        closedRot: new THREE.Euler(0, 0, 0),
        openRot: new THREE.Euler(-0.3, 0.2, 0.15),
      });

      const flightPass = new THREE.Mesh(
        new THREE.BoxGeometry(1.02, 0.44, 0.04),
        new THREE.MeshBasicMaterial({ map: makeCanvasLabelTex("FREE FLIGHT", "#1e3a8a", "#fde047", "#38bdf8", "1.25M LIFETIME MILES") })
      );
      flightPass.position.set(1.08, 1.35, 0.26);
      flightPass.layers.set(NOINK);
      const board = new THREE.Mesh(
        new THREE.PlaneGeometry(1.85, 0.56),
        new THREE.MeshBasicMaterial({ map: makeCanvasLabelTex("12,150 CUPS", "#78350f", "#fde047", "#f59e0b", "25¢ = 1,000 MILES") })
      );
      board.position.set(0, 1.98, 0.1);
      board.layers.set(NOINK);

      animated.add(cartGrp, barcodesGroup, charityCrate, shippingCarton, flightPass, board);
      customUpdate = (t, shot, prog) => {
        const st = normPropState(shot.prop_state, shot);
        const isCut = shot.rig?.type === "cutaway_reveal";
        // Hook MUST show full towering 12,150-cup mountain! action_build zooms on 1->few deal cups; tension/twist/mech show full mountain
        const visCount =
          st === "hook_idle"
            ? cups.length
            : st === "action_build"
              ? Math.max(2, Math.ceil(cups.length * (0.15 + prog * 0.85)))
              : cups.length;
        cups.forEach((c, idx) => {
          c.visible = idx < visCount;
        });
        barcodesGroup.visible = st === "tension_peak" || st === "twist_reveal";
        if (barcodesGroup.visible) {
          barcodeStrips.forEach((s, bi) => {
            const ph = (t * 1.4 + bi * 0.17) % 1;
            s.position.set(-0.5 + ph * 1.5, 1.1 + Math.sin(ph * Math.PI) * 0.65, 0.35);
            s.rotation.z = ph * 3.0;
          });
        }
        charityCrate.visible = st === "twist_reveal" || st === "mechanism_closeup" || shot.scene_mode === "garage_drop";
        flightPass.visible = st === "twist_reveal" || st === "mechanism_closeup";
        flightPass.position.y = 1.35 + Math.sin(t * 4) * 0.08;
        if (!isCut) {
          shippingCarton.visible = false;
          shippingCarton.position.set(0, 0.72, 0.12);
          shippingCarton.rotation.set(0, 0, 0);
        }
        focusTarget.set(basePos.x, basePos.y + 0.98, basePos.z);
      };
      break;
    }

    // 13. VIP BUFFET TICKET LOOP (5-star luxury banquet table + gourmet feast + cloche clearing VIP heading + flipping 300X boarding pass!)
    case "vip_buffet_ticket_loop": {
      height = 2.65;
      propWidth = 2.8;
      // Crisp white linen table + royal burgundy velvet runner + gold trim band
      const cloth = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.76, 1.18), white);
      cloth.position.y = 0.38;
      const runner = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.05, 0.56), toneMat("#881337"));
      runner.position.y = 0.77;
      const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(2.29, 0.06, 1.2), gold);
      goldTrim.position.y = 0.72;
      // Center silver platter with seared steak, golden fries/potatoes & green garnish
      const platter = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.44, 0.05, 22), steel);
      platter.position.set(-0.22, 0.82, 0.04);
      const steak = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.1, 12), toneMat("#7c2d12"));
      steak.position.set(-0.28, 0.89, 0.05);
      const garnish = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), green);
      garnish.position.set(-0.02, 0.89, -0.04);
      // Right-side champagne ice bucket + gold bottle + twin wine goblets
      const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.28, 14), steel);
      bucket.position.set(0.68, 0.92, -0.12);
      const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, 0.38, 10), toneMat("#14532d"));
      bottle.position.set(0.68, 1.1, -0.12);
      bottle.rotation.z = -0.18;
      for (const gx of [0.36, 0.52]) {
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.05, 0.18, 8), steel);
        stem.position.set(gx, 0.88, 0.26);
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.032, 0.12, 10), red);
        cup.position.set(gx, 1.01, 0.26);
        animated.add(stem, cup);
      }
      // Left-side golden candelabra with warm glowing flame
      const candBase = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.1, 0.28, 10), gold);
      candBase.position.set(-0.84, 0.92, -0.14);
      const candFlame = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 8, 8),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 2.0, 0.7) })
      );
      candFlame.position.set(-0.84, 1.12, -0.14);
      candFlame.layers.set(NOINK);

      // Compact golden cloche dome (NEVER hides the raised VIP 1ST CLASS heading!)
      const dome = new THREE.Group();
      const domeBell = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), gold);
      const domeKnob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), gold);
      domeKnob.position.y = 0.42;
      dome.add(domeBell, domeKnob);
      dome.position.set(-0.22, 0.84, 0.04);
      cutawayPanels.push({
        mesh: dome,
        closedPos: new THREE.Vector3(-0.22, 0.84, 0.04),
        openOffset: new THREE.Vector3(-0.55, 0.72, -0.35),
        closedRot: new THREE.Euler(0, 0, 0),
        openRot: new THREE.Euler(0, 0, 0.42),
      });

      // Raised VIP 1ST CLASS boarding-pass heading (y = 2.28 — 100% clear of the cloche!)
      const ticket = new THREE.Mesh(
        new THREE.BoxGeometry(1.42, 0.54, 0.05),
        new THREE.MeshBasicMaterial({ map: makeCanvasLabelTex("VIP 1ST CLASS", "#fef3c7", "#92400e", "#d97706", "300+ FREE REBOOKS") })
      );
      ticket.position.set(0, 2.28, 0.12);
      ticket.layers.set(NOINK);
      const dateFlip = new THREE.Mesh(
        new THREE.PlaneGeometry(0.76, 0.26),
        new THREE.MeshBasicMaterial({ map: makeCanvasLabelTex("NEXT DAY →", "#0f172a", "#38bdf8", "#38bdf8") })
      );
      dateFlip.position.set(-0.42, 1.78, 0.22);
      dateFlip.layers.set(NOINK);
      const refundSeal = new THREE.Mesh(
        new THREE.PlaneGeometry(0.96, 0.34),
        new THREE.MeshBasicMaterial({ map: makeCanvasLabelTex("100% REFUND", "#14532d", "#4ade80", "#22c55e") })
      );
      refundSeal.position.set(0.42, 1.78, 0.24);
      refundSeal.layers.set(NOINK);
      animated.add(cloth, runner, goldTrim, platter, steak, garnish, bucket, bottle, candBase, candFlame, dome, ticket, dateFlip, refundSeal);
      customUpdate = (t, shot, prog) => {
        const st = normPropState(shot.prop_state, shot);
        const isCut = shot.rig?.type === "cutaway_reveal";
        if (!isCut) {
          dome.visible = true;
          const lifted = st !== "hook_idle";
          dome.position.set(lifted ? -0.58 : -0.22, lifted ? 1.12 : 0.84, lifted ? -0.14 : 0.04);
          dome.rotation.set(0, 0, lifted ? 0.32 : 0);
        }
        dateFlip.visible = st === "action_build" || st === "tension_peak" || st === "twist_reveal";
        dateFlip.rotation.x = st === "tension_peak" ? Math.sin(t * 7) * 0.45 : 0;
        refundSeal.visible = st === "twist_reveal" || st === "mechanism_closeup";
        ticket.rotation.y = (st === "twist_reveal" || st === "mechanism_closeup") ? Math.sin(prog * Math.PI * 2) * 0.25 : 0;
        focusTarget.set(basePos.x, basePos.y + 1.32, basePos.z);
      };
      break;
    }

    // 14. WOODEN HUMAN CRATE (slatted planks + metal brackets + air holes + interior seat/flashlight/cans + upside-down flip!)
    case "wooden_human_crate": {
      height = 2.1;
      propWidth = 2.4;
      handlesSceneModes = true;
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

    // 15. EIFFEL SCRAP CONTRACT (Hotel de Crillon briefing table — NO double Eiffel Tower! Forged Ministry Bill of Sale + wax seal + peelable leather briefcase bursting with cash & bribe!)
    case "eiffel_scrap_contract": {
      height = 2.25;
      propWidth = 2.6;
      // Ornate dark walnut hotel briefing table with brass trim
      const tableTop = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.12, 1.12), toneMat("#5c3317"));
      tableTop.position.set(0, 0.78, 0);
      for (const lx of [-0.95, 0.95]) {
        for (const lz of [-0.45, 0.45]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.78, 8), toneMat("#3f2210"));
          leg.position.set(lx, 0.39, lz);
          animated.add(leg);
        }
      }
      // Forged French Ministry Bill of Sale on angled easel + embossed crimson wax seal
      const paper = new THREE.Mesh(
        new THREE.BoxGeometry(0.98, 1.2, 0.04),
        new THREE.MeshBasicMaterial({ map: makeCanvasLabelTex("MINISTRY OF POSTS", "#fffbeb", "#1e293b", "#b91c1c", "BILL OF SALE • 7,000T") })
      );
      paper.position.set(-0.46, 1.44, 0.06);
      paper.rotation.y = 0.14;
      paper.layers.set(NOINK);
      const waxSeal = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 16).rotateX(Math.PI / 2), red);
      waxSeal.position.set(-0.22, 1.06, 0.1);

      // Leather cash briefcase resting on table right, with peelable lid wired to cutawayPanels (s19)!
      const caseBase = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.24, 0.56), toneMat("#5c3317"));
      caseBase.position.set(0.55, 0.96, 0.08);
      const caseLid = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.12, 0.58), toneMat("#78350f"));
      caseLid.position.set(0.55, 1.14, 0.08);
      cutawayPanels.push({
        mesh: caseLid,
        closedPos: new THREE.Vector3(0.55, 1.14, 0.08),
        openOffset: new THREE.Vector3(0.18, 0.65, -0.45),
        closedRot: new THREE.Euler(0, 0, 0),
        openRot: new THREE.Euler(-1.25, 0, 0),
      });

      // Thick bundles of French francs + glowing gold BRIBE envelope (stays visible through s19 mechanism_closeup!)
      const cashGroup = new THREE.Group();
      cashGroup.position.set(0.55, 1.12, 0.08);
      for (const [bx, bz] of [[-0.2, -0.1], [0.18, -0.1], [-0.2, 0.12], [0.18, 0.12]] as const) {
        const bill = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.16), green);
        bill.position.set(bx, 0.04, bz);
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.13, 0.17), gold);
        band.position.set(bx, 0.04, bz);
        cashGroup.add(bill, band);
      }
      const bribeEnv = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.26, 0.04),
        new THREE.MeshBasicMaterial({ map: makeCanvasLabelTex("+ BRIBE", "#fef08a", "#991b1b", "#dc2626") })
      );
      bribeEnv.position.set(0.0, 0.24, 0.12);
      bribeEnv.rotation.z = -0.12;
      bribeEnv.layers.set(NOINK);
      cashGroup.add(bribeEnv);

      const stamp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.22, 14).rotateX(Math.PI / 2), red);
      stamp.position.set(-0.36, 1.32, 0.26);
      animated.add(tableTop, paper, waxSeal, caseBase, caseLid, cashGroup, stamp);
      customUpdate = (_t, shot, prog) => {
        const st = normPropState(shot.prop_state, shot);
        const isCut = shot.rig?.type === "cutaway_reveal";
        // Staged visual storytelling:
        // - hook_idle: clean table only (forged document & briefcase NOT shown prematurely)
        // - action_build: forged Ministry Bill of Sale + wax seal appear
        // - tension_peak: closed leather briefcase appears alongside the document (bribe hidden inside)
        // - twist_reveal / mechanism_closeup: briefcase opens + cash bundles + BRIBE envelope + stamp reveal!
        const showDoc = st !== "hook_idle";
        const showCase = st === "tension_peak" || st === "twist_reveal" || st === "mechanism_closeup";
        const showBribe = st === "twist_reveal" || st === "mechanism_closeup";
        paper.visible = showDoc;
        waxSeal.visible = showDoc;
        stamp.visible = showBribe;
        caseBase.visible = showCase;
        cashGroup.visible = showBribe;
        if (!isCut) {
          caseLid.visible = showCase;
          caseLid.position.set(0.55, showBribe ? 1.48 : 1.14, showBribe ? -0.18 : 0.08);
          caseLid.rotation.set(showBribe ? -1.1 : 0, 0, 0);
        } else {
          caseLid.visible = showCase;
        }
        stamp.position.z = st === "twist_reveal" ? 0.14 + Math.abs(Math.sin(prog * Math.PI)) * 0.16 : 0.26;
        focusTarget.set(basePos.x, basePos.y + 1.2, basePos.z);
      };
      break;
    }

    // 16. DAM GLORY HOLE FUNNEL (flared bell-mouth + dry-vs-flood water + roaring outlet jet + clean s19 cutaway timing!)
    case "dam_glory_hole_funnel": {
      height = 2.4;
      propWidth = 3.0;
      const water = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.48, 0.12, 26), toneMat("#0284c7"));
      water.position.y = 0.88;
      // Flared bell-mouth spillway cone descending into narrow vertical throat
      const bellMouth = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.36, 0.72, 22, 1, true), toneMat("#e2e8f0"));
      bellMouth.position.y = 0.65;
      const verticalPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.05, 18, 1, true), toneMat("#cbd5e1"));
      verticalPipe.position.y = -0.18;
      const outletElbow = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.35, 16).rotateZ(Math.PI / 2), toneMat("#94a3b8"));
      outletElbow.position.set(0.65, -0.68, 0);
      // Animated high-pressure water jet blasting out the horizontal outlet pipe!
      const outletJet = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.36, 1.45, 14).rotateZ(Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: "#7dd3fc", transparent: true, opacity: 0.86 })
      );
      outletJet.position.set(1.82, -0.68, 0);
      outletJet.layers.set(NOINK);
      const darkThroat = new THREE.Mesh(new THREE.CircleGeometry(0.35, 18).rotateX(-Math.PI / 2), darkIron);
      darkThroat.position.y = 0.32;
      const frontSlice = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.55, 0.18), toneMat("#64748b"));
      frontSlice.position.set(0, 0.15, 0.78);
      const vortex = createVortexRings(animated, 4, "#7dd3fc");
      animated.add(water, bellMouth, verticalPipe, outletElbow, outletJet, darkThroat, frontSlice);
      cutawayPanels.push({ mesh: frontSlice, closedPos: new THREE.Vector3(0, 0.15, 0.78), openOffset: new THREE.Vector3(0, -1.9, 0.6) });
      customUpdate = (t, shot, prog) => {
        const st = normPropState(shot.prop_state, shot);
        const isCut = shot.rig?.type === "cutaway_reveal";
        const isDrySummer = shot.id === "s11";
        const isRising = shot.id === "s12";
        water.position.y = isDrySummer ? 0.32 : isRising ? 0.38 + prog * 0.5 : 0.88;
        const swirl = isDrySummer ? 0 : st === "hook_idle" ? 0.8 : 3.2;
        vortex.forEach((r, idx) => {
          r.visible = !isDrySummer;
          r.position.y = 0.94 - ((t * swirl * 0.26 + idx * 0.24) % 0.92);
          r.scale.setScalar(Math.max(0.32, 1.28 - ((0.94 - r.position.y) * 0.95)));
        });
        const showJet = !isDrySummer && (st === "twist_reveal" || st === "mechanism_closeup" || isCut);
        outletJet.visible = showJet;
        if (showJet) {
          outletJet.scale.set(1.0 + Math.sin(t * 14) * 0.12, 0.9 + Math.cos(t * 12) * 0.1, 0.9 + Math.sin(t * 10) * 0.1);
        }
        // Keep frontSlice closed until s19 cutaway_reveal peels it cleanly open (stays open s20+!)
        if (!isCut) {
          const postCutaway = st === "mechanism_closeup" && shot.id !== "s19";
          frontSlice.visible = !postCutaway;
          frontSlice.position.set(0, 0.15, 0.78);
        }
        focusTarget.set(basePos.x, basePos.y + 0.58, basePos.z);
      };
      break;
    }

    // 17. DIMPLED GOLF AIRFLOW (Fixed smooth vs dimpled states + dual-ball flight comparison + wind-tunnel cutaway shroud!)
    case "dimpled_golf_airflow": {
      height = 2.3;
      propWidth = 2.8;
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

      // Hero center golf ball on wooden tee
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 18), smoothMat);
      ball.position.y = 1.15;
      const tee = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.04, 0.52, 10), wood);
      tee.position.y = 0.28;

      // Side-by-side comparison miniature smooth ball (left, short red arc) vs dimpled ball (right, soaring 2x cyan arc)
      const compareGrp = new THREE.Group();
      const smMini = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), smoothMat);
      smMini.position.set(-0.92, 0.92, 0.15);
      const dmMini = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), dimpleMat);
      dmMini.position.set(0.92, 1.55, 0.15);
      const shortArc = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.035, 8, 18, Math.PI * 0.72), red);
      shortArc.position.set(-0.92, 0.48, 0.15);
      const longArc = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.04, 8, 22, Math.PI * 0.85), toneMat("#22c55e"));
      longArc.position.set(0.55, 0.72, 0.15);
      compareGrp.add(smMini, dmMini, shortArc, longArc);
      compareGrp.visible = false;

      // Hammering mallet
      const mallet = new THREE.Group();
      mallet.position.set(0.85, 1.35, 0.15);
      const mHead = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.44, 12).rotateZ(Math.PI / 2), darkIron);
      mHead.position.x = -0.5;
      const mHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.65, 8), wood);
      mHandle.position.set(-0.25, -0.25, 0);
      mallet.add(mHead, mHandle);
      mallet.visible = false;

      // Peelable wind-tunnel test glass shroud for cutaway_reveal (s19)
      const tunnelShroud = new THREE.Mesh(
        new THREE.CylinderGeometry(0.92, 0.92, 2.05, 18, 1, true).rotateZ(Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: "#bae6fd", transparent: true, opacity: 0.42, side: THREE.DoubleSide })
      );
      tunnelShroud.position.set(0, 1.15, 0);
      tunnelShroud.layers.set(NOINK);
      tunnelShroud.visible = false;
      cutawayPanels.push({
        mesh: tunnelShroud,
        closedPos: new THREE.Vector3(0, 1.15, 0),
        openOffset: new THREE.Vector3(0, 1.85, 0.65),
      });

      const redWake = createWindRibbons(animated, 4, "#ef4444", 3.1);
      const cyanFlow = createWindRibbons(animated, 4, "#22d3ee", 2.8);
      const sparks = createSparkCluster(animated, 8);
      animated.add(ball, tee, compareGrp, mallet, tunnelShroud);
      customUpdate = (t, shot, prog) => {
        const st = normPropState(shot.prop_state, shot);
        const isCut = shot.rig?.type === "cutaway_reveal";
        // Match narration accurately:
        // s01-s03 (hook_idle): mallet beats dents into ball!
        // s04-s07 (action_build): brand-new smooth white ball + red drag
        // s08-s13 (tension_peak): mallet dents ball -> transitions to dimpled + comparison flight arcs
        // s17 (twist_reveal, "Smooth spheres drag an invisible parachute"): smooth ball + wide red wake!
        // s14-s16, s18-s23: dimpled ball + tight cyan laminar flow + backspin!
        const isSmoothExplain = shot.id === "s17";
        const isHookHammer = st === "hook_idle";
        const isDentAct = st === "tension_peak" && (shot.id === "s08" || shot.id === "s09");
        const isDimpled = isSmoothExplain
          ? false
          : isHookHammer
            ? prog > 0.4
            : st === "action_build"
              ? false
              : isDentAct
                ? prog > 0.55
                : true;

        ball.material = isDimpled ? dimpleMat : smoothMat;
        ball.rotation.z = isDimpled ? t * 6.0 : t * 1.2;

        mallet.visible = isHookHammer || isDentAct;
        if (mallet.visible) {
          const hit = Math.abs(Math.sin(t * 7.5));
          mallet.rotation.z = -0.8 + hit * 1.15;
          sparks.update(hit > 0.8, (hit - 0.8) / 0.2, 0.25, 1.25, 0.25);
        } else {
          sparks.update(false, 0);
        }

        compareGrp.visible = (st === "tension_peak" && !isDentAct) || st === "mechanism_closeup";
        redWake.update(!isDimpled && st !== "hook_idle", t, 4.4, 0.85, 0.44);
        cyanFlow.update(isDimpled && (st === "twist_reveal" || st === "mechanism_closeup"), t, 4.5, 0.95, 0.14);
        if (!isCut) {
          tunnelShroud.visible = false;
          tunnelShroud.position.set(0, 1.15, 0);
        }
        focusTarget.set(basePos.x, basePos.y + 1.15, basePos.z);
      };
      break;
    }

    // 18. REVOLVING DOOR WINDTUNNEL (Hinged slamming glass doors + flying papers in Act 2-3 -> 4-wing sealed revolving airlock in Act 4-5 + cutaway vestibule!)
    case "revolving_door_windtunnel": {
      height = 2.35;
      propWidth = 2.9;
      const drumMat = toneMat("#d6a442");
      const glassMat = toneMat("#7dd3fc");

      // A) Hinged double glass skyscraper door (for s06-s12 stack-effect wind blast!)
      const hingedGroup = new THREE.Group();
      const hFrameL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.08, 0.16), drumMat);
      hFrameL.position.set(-0.92, 1.04, 0);
      const hFrameR = hFrameL.clone();
      hFrameR.position.x = 0.92;
      const hTop = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.14, 0.18), drumMat);
      hTop.position.set(0, 2.04, 0);
      const hDoorPivotL = new THREE.Group();
      hDoorPivotL.position.set(-0.85, 0, 0);
      const hLeafL = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.92, 0.06), glassMat);
      hLeafL.position.set(0.41, 1.0, 0);
      hDoorPivotL.add(hLeafL);
      const hDoorPivotR = new THREE.Group();
      hDoorPivotR.position.set(0.85, 0, 0);
      const hLeafR = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.92, 0.06), glassMat);
      hLeafR.position.set(-0.41, 1.0, 0);
      hDoorPivotR.add(hLeafR);
      // Swirling loose white papers blown through the lobby!
      const papers: THREE.Mesh[] = [];
      for (let pi = 0; pi < 5; pi++) {
        const pg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.01), white);
        pg.position.set(-0.5 + pi * 0.28, 0.8 + (pi % 3) * 0.35, 0.35);
        hingedGroup.add(pg);
        papers.push(pg);
      }
      hingedGroup.add(hFrameL, hFrameR, hTop, hDoorPivotL, hDoorPivotR);

      // B) 4-Wing sealed brass-and-glass revolving airlock
      const revolvingGroup = new THREE.Group();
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
      // Peelable front glass vestibule drum cover wired to cutawayPanels for s19 cutaway_reveal!
      const vestibuleCover = new THREE.Mesh(
        new THREE.CylinderGeometry(1.0, 1.0, 1.92, 16, 1, true, -Math.PI * 0.28, Math.PI * 0.56),
        new THREE.MeshBasicMaterial({ color: "#bae6fd", transparent: true, opacity: 0.45, side: THREE.DoubleSide })
      );
      vestibuleCover.position.set(0, 1.02, 0);
      vestibuleCover.layers.set(NOINK);
      vestibuleCover.visible = false;
      cutawayPanels.push({
        mesh: vestibuleCover,
        closedPos: new THREE.Vector3(0, 1.02, 0),
        openOffset: new THREE.Vector3(1.65, 0.4, 0.95),
      });
      revolvingGroup.add(baseRing, topRing, canopyRoof, curvedSideL, curvedSideR, shaft, doorGrp, vestibuleCover);

      const galeWind = createWindRibbons(animated, 5, "#38bdf8", 3.4);
      animated.add(hingedGroup, revolvingGroup);
      customUpdate = (t, shot) => {
        const st = normPropState(shot.prop_state, shot);
        const isCut = shot.rig?.type === "cutaway_reveal";
        const showHinged = st === "action_build" || st === "tension_peak";
        hingedGroup.visible = showHinged;
        revolvingGroup.visible = !showHinged;
        if (showHinged) {
          const blast = st === "tension_peak" ? 1.15 : 0.65;
          hDoorPivotL.rotation.y = blast + Math.sin(t * 9) * 0.18;
          hDoorPivotR.rotation.y = -blast - Math.sin(t * 9 + 0.5) * 0.18;
          papers.forEach((p, idx) => {
            const ph = (t * 1.9 + idx * 0.21) % 1;
            p.position.set(-1.1 + ph * 2.4, 0.65 + Math.sin(t * 6 + idx) * 0.55, 0.2 + Math.cos(t * 5 + idx) * 0.35);
            p.rotation.set(t * 5 + idx, t * 4, t * 6);
          });
        } else {
          doorGrp.rotation.y = st === "hook_idle" ? t * 0.85 : t * 2.1;
          if (!isCut) {
            vestibuleCover.visible = false;
            vestibuleCover.position.set(0, 1.02, 0);
          }
        }
        galeWind.update(showHinged, t, 5.2, 0.85, 0.34);
        focusTarget.set(basePos.x, basePos.y + 1.08, basePos.z);
      };
      break;
    }

    // 19. ESCALATOR BRUSH GEARS (yellow step borders + dense nylon bristle brushes + dangling shoelace + lateral foot reflex + clean s19 cutaway!)
    case "escalator_brush_gears": {
      height = 2.3;
      propWidth = 2.5;
      const stepTex = ctex("esc_step_tex", 128, 64, (g) => {
        g.fillStyle = "#64748b";
        g.fillRect(0, 0, 128, 64);
        g.strokeStyle = "#facc15";
        g.lineWidth = 12;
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
      // Sloped skirt walls, glass balustrades, black handrails & dense inward-pointing nylon bristle brushes!
      const bristleMat = toneMat("#111827");
      for (const sx of [-0.54, 0.54]) {
        const skirtWall = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.65, 0.22), steel);
        skirtWall.position.set(sx, 0.88, 0);
        skirtWall.rotation.x = -0.78;
        const brushStrip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.58, 0.08), bristleMat);
        brushStrip.position.set(sx - Math.sign(sx) * 0.08, 0.92, 0.02);
        brushStrip.rotation.x = -0.78;
        // Individual bristle tufts jutting inward along skirt gap
        for (let bi = -5; bi <= 5; bi++) {
          const tuft = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.035, 0.04), bristleMat);
          tuft.position.set(sx - Math.sign(sx) * 0.11, 0.92 + bi * 0.12, -bi * 0.12);
          animated.add(tuft);
        }
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 2.05), darkIron);
        rail.position.set(sx, 1.52, 0);
        rail.rotation.x = -0.68;
        animated.add(skirtWall, brushStrip, rail);
      }
      // Hidden interlocking drive gears underneath the left cutaway skirt!
      const gears: THREE.Mesh[] = [];
      for (const [gi, gy, gz, gr] of [[0, 0.48, 0.25, 0.24], [1, 0.88, -0.18, 0.28], [2, 0.42, -0.35, 0.20]] as const) {
        const gear = new THREE.Mesh(new THREE.CylinderGeometry(gr, gr, 0.1, 10).rotateZ(Math.PI / 2), gi === 1 ? gold : steel);
        gear.position.set(-0.48, gy, gz);
        animated.add(gear);
        gears.push(gear);
      }
      // Red sneaker + bright dangling yellow/white shoelace drifting toward skirt gap!
      const sneaker = new THREE.Group();
      const shoeBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.36), red);
      const shoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.38), white);
      shoeSole.position.y = -0.09;
      const shoelace = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 6, 12, Math.PI * 1.15), white);
      shoelace.position.set(0.14, -0.02, 0.05);
      sneaker.add(shoeBody, shoeSole, shoelace);
      sneaker.position.set(0.2, 0.82, 0.12);

      const sideSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.25, 1.65), steel);
      sideSkirt.position.set(-0.66, 0.72, 0);
      animated.add(sneaker, sideSkirt);
      cutawayPanels.push({ mesh: sideSkirt, closedPos: new THREE.Vector3(-0.66, 0.72, 0), openOffset: new THREE.Vector3(-0.95, 0, 0.5) });
      dynamicAnchors.prop_step = new THREE.Vector3(basePos.x, basePos.y + 0.65, basePos.z + 0.05);

      customUpdate = (t, shot, prog) => {
        const st = normPropState(shot.prop_state, shot);
        const isCut = shot.rig?.type === "cutaway_reveal";
        steps.forEach((step, idx) => {
          const u = ((idx / steps.length) + t * 0.28) % 1;
          step.position.set(0, 0.18 + u * 1.4, 0.68 - u * 1.36);
        });
        gears.forEach((g, idx) => {
          g.rotation.x = t * (idx % 2 === 0 ? 3.2 : -2.6);
        });
        // Keep sideSkirt closed until s19 cutaway_reveal peels it open (stays open s20+)
        if (!isCut) {
          const postCutaway = st === "mechanism_closeup" && shot.id !== "s19";
          sideSkirt.visible = !postCutaway;
          sideSkirt.position.set(-0.66, 0.72, 0);
        }
        let shopperStepX = 0;
        if (st === "tension_peak") {
          sneaker.position.x = 0.2 + prog * 0.24;
          shoelace.rotation.z = Math.sin(t * 10) * 0.25;
          shopperStepX = 0.16 * prog;
        } else if (st === "twist_reveal" || st === "mechanism_closeup") {
          // Bristles tickle shoe -> instinctive reflex pull safely inward!
          const reflex = Math.min(1, prog * 1.6);
          sneaker.position.x = 0.44 - reflex * 0.38;
          shopperStepX = 0.16 - reflex * 0.24;
        } else {
          sneaker.position.x = 0.12;
        }
        dynamicAnchors.prop_step.set(basePos.x + shopperStepX, basePos.y + 0.65, basePos.z + 0.05);
        focusTarget.set(basePos.x, basePos.y + 0.88, basePos.z);
      };
      break;
    }

    // 20. RIDGED GOLD COIN PRESS (Fixed s11-s14 press/ridges visibility + 3D balance scale + screw-press flywheel + clipped-vs-intact comparison + cutaway collar!)
    case "ridged_gold_coin_press": {
      height = 2.4;
      propWidth = 2.6;
      const coinTex = ctex("royal_coin_tex", 256, 256, (g) => {
        g.fillStyle = "#e2e8f0";
        g.fillRect(0, 0, 256, 256);
        g.strokeStyle = "#475569";
        g.lineWidth = 10;
        g.beginPath(); g.arc(128, 128, 108, 0, Math.PI * 2); g.stroke();
        g.fillStyle = "#334155";
        g.font = "900 105px serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText("♛", 128, 130);
      });
      const coinSilver = toneMat("#cbd5e1");
      const coinFaceMat = toneMat("#e2e8f0");
      coinFaceMat.map = coinTex;

      const viseBase = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.35, 0.68), darkIron);
      viseBase.position.y = 0.18;
      const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 0.18, 28).rotateX(Math.PI / 2), [coinSilver, coinFaceMat, coinFaceMat]);
      coin.position.y = 1.12;

      // Gleaming vertical reeding ridges around perimeter
      const grooveRing = new THREE.Group();
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2;
        const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.052, 0.21), gold);
        ridge.position.set(Math.cos(a) * 0.75, 1.12 + Math.sin(a) * 0.75, 0);
        grooveRing.add(ridge);
      }

      // 3D Royal Mint Screw-Press overhead beam, spiral screw & weighted flywheel!
      const pressGroup = new THREE.Group();
      const pressCollar = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.085, 10, 28), steel);
      pressCollar.position.y = 1.12;
      const pressScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.78, 12), darkIron);
      pressScrew.position.y = 2.02;
      const pressLever = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.75, 10).rotateZ(Math.PI / 2), darkIron);
      pressLever.position.y = 2.28;
      for (const bx of [-0.88, 0.88]) {
        const ballW = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), gold);
        ballW.position.set(bx, 2.28, 0);
        pressGroup.add(ballW);
      }
      pressGroup.add(pressCollar, pressScrew, pressLever);

      // Peelable cast-iron front collar cover wired to cutawayPanels for s20 cutaway_reveal!
      const collarCover = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.12, 10, 20, Math.PI), darkIron);
      collarCover.position.set(0, 1.12, 0.16);
      collarCover.visible = false;
      cutawayPanels.push({
        mesh: collarCover,
        closedPos: new THREE.Vector3(0, 1.12, 0.16),
        openOffset: new THREE.Vector3(0, 1.45, 0.95),
      });

      // Clipping knife + metal shaving curls + tilting brass balance scale (for action_build s04-s10)
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.16, 0.06), steel);
      blade.position.set(0.84, 1.35, 0.08);
      const curl = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 6, 12, Math.PI * 1.4), coinSilver);
      curl.position.set(0.82, 0.92, 0.12);
      const scaleGrp = new THREE.Group();
      scaleGrp.position.set(-1.12, 0.35, 0.18);
      const sPost = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 0.82, 8), gold);
      sPost.position.y = 0.41;
      const sBeam = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.05, 0.05), gold);
      sBeam.position.y = 0.82;
      sBeam.rotation.z = -0.26;
      scaleGrp.add(sPost, sBeam);

      // Tampered clipped-edge comparison coin (right side, glaring red shaved gap where ridges are missing!)
      const clippedCoin = new THREE.Group();
      clippedCoin.position.set(1.18, 1.05, 0.18);
      const cDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 20).rotateX(Math.PI / 2), coinSilver);
      const missingNotch = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.46, 0.16), red);
      missingNotch.position.set(0.32, 0.05, 0.01);
      clippedCoin.add(cDisc, missingNotch);
      clippedCoin.visible = false;

      const sparks = createSparkCluster(animated, 8);
      animated.add(viseBase, coin, grooveRing, pressGroup, collarCover, blade, curl, scaleGrp, clippedCoin);
      customUpdate = (t, shot, prog) => {
        const st = normPropState(shot.prop_state, shot);
        const isCut = shot.rig?.type === "cutaway_reveal";
        const isClipPhase = st === "action_build";
        const isPressPhase = st === "tension_peak";
        const isTamperReveal = st === "twist_reveal" || st === "mechanism_closeup";

        blade.visible = isClipPhase;
        curl.visible = isClipPhase && prog > 0.35;
        scaleGrp.visible = isClipPhase;
        if (scaleGrp.visible) sBeam.rotation.z = -0.26 + Math.sin(t * 4) * 0.08;

        // Ridges visible on hook (showing the mystery coin edge!), stamped ON during tension_peak (s11-s14!), and featured in twist/mechanism!
        grooveRing.visible = st === "hook_idle" || isPressPhase || isTamperReveal;
        pressGroup.visible = isPressPhase || isTamperReveal;
        if (isPressPhase) {
          const slam = Math.min(1, prog * 1.45);
          pressLever.rotation.y = slam * Math.PI * 2.2;
          pressScrew.position.y = 2.22 - slam * 0.28;
          pressLever.position.y = 2.48 - slam * 0.28;
        } else {
          pressScrew.position.y = 2.02;
          pressLever.position.y = 2.28;
          pressLever.rotation.y = 0;
        }
        clippedCoin.visible = isTamperReveal;
        if (!isCut) {
          collarCover.visible = false;
          collarCover.position.set(0, 1.12, 0.16);
        }
        if (isClipPhase) {
          blade.position.y = 1.65 - prog * 0.85;
          sparks.update(prog > 0.55, (prog - 0.55) / 0.45, 0.68, 1.15, 0.1);
        } else if (isPressPhase) {
          sparks.update(prog > 0.45, (prog - 0.45) / 0.55, 0, 1.12, 0.18);
        } else {
          sparks.update(false, 0);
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
    thermalTargets,
    handlesSceneModes,
    getWorldPos: () => focusTarget.clone(),
    update: customUpdate,
  };
}

function brassMatFallback(mat: THREE.MeshLambertMaterial) {
  return mat;
}
