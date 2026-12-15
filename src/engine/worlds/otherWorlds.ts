// Worlds 3, 4, 5, 6: facility_interior, battlefield_outpost, city_station, ocean_vessel.
// Every world supports rich bespoke WorldConfig sub-modes with safe backward-compatible defaults.
import * as THREE from "three";
import { Batch, V, boxGeo, lam, quad } from "../sets/build";
import { plasterWallHD, sidewalkHD, woodFloorHD } from "../sets/paint";
import {
  brickWallHD,
  concreteBlockHD,
  mudFieldHD,
  oceanWavesHD,
  skyscraperGlassHD,
  stationBannerTex,
  steelPlateHD,
  treeBarkHD,
} from "./textures";
import { NOINK } from "../post/ink";
import { addAirlinerModel, addBirthdayDecorSet, addEiffelTower, addHaussmannBuilding, addPropPlane, buildWarshipModel } from "../props/bespokeBuilders";
import type { Shot, WorldConfig } from "../../schema/episode.schema";
import type { BuiltWorld, CutawayPanel, V3 } from "./types";

// ==================== 3. FACILITY INTERIOR ====================
export function buildFacilityInterior(root: THREE.Object3D, config: WorldConfig): BuiltWorld {
  const defaultGroup = new THREE.Group();
  root.add(defaultGroup);
  const shell = new Batch();
  const props = new Batch();
  const thermalTargets: THREE.Mesh[] = [];
  const cutawayPanels: CutawayPanel[] = [];

  const concreteM = lam("facConcrete", () => ({ map: concreteBlockHD() }));
  const brickM = lam("facBrick", () => ({ map: brickWallHD() }));
  const floorM = lam("facFloor", () => ({ map: steelPlateHD() }));
  const ironM = lam("facIron", () => ({ color: "#3a404f" }));
  const brassM = lam("facBrass", () => ({ color: "#d6a442" }));
  const goldM = lam("facGold", () => ({ color: "#e5b84b" }));
  const woodM = lam("facWood", () => ({ map: woodFloorHD() }));

  const mode = config.facility_mode;
  let extraAnchors: Record<string, V3> = {};

  if (mode === "exhibition_shaft") {
    // 1854 Crystal Palace / Great Exhibition Hall:
    // Deep open center shaft plunging down to y = -11.5 (NO floor directly beneath elevator!)
    // Side balconies + catwalks at x = +-3.2, y = 0; floor tiers at y = -3, -6, -9; distant floor at y = -11.5.
    shell.add(quad(V(-7.5, -11.5, 9), V(7.5, -11.5, 9), V(7.5, -11.5, -6), V(-7.5, -11.5, -6), 7, 7), floorM);
    // Deep side perimeter walls down into shaft (tall 8.5m upper exhibition ceiling down to -11.5)
    shell.add(quad(V(-7.2, -11.5, -5.2), V(7.2, -11.5, -5.2), V(7.2, 8.5, -5.2), V(-7.2, 8.5, -5.2), 6, 8), brickM);
    shell.add(quad(V(-7.2, -11.5, 9), V(-7.2, -11.5, -5.2), V(-7.2, 8.5, -5.2), V(-7.2, 8.5, 9), 6, 8), brickM);
    shell.add(quad(V(7.2, -11.5, -5.2), V(7.2, -11.5, 9), V(7.2, 8.5, 9), V(7.2, 8.5, -5.2), 6, 8), brickM);

    // Upper left/right observation decks flanking open shaft void (-1.5 .. +1.5 left OPEN!)
    shell.add(boxGeo(V(-7.2, -0.35, -5.0), V(-1.65, 0.0, 5.5), 2.5), woodM);
    shell.add(boxGeo(V(1.65, -0.35, -5.0), V(7.2, 0.0, 5.5), 2.5), woodM);

    // Ornate vintage exhibition iron arch columns & clerestory sunlit windows high on y = 4.2..7.5
    for (const ax of [-5.2, -2.0, 2.0, 5.2]) {
      props.add(boxGeo(V(ax - 0.14, 0, -5.05), V(ax + 0.14, 8.4, -4.75)), ironM);
    }
    for (const wx of [-4.6, 0.0, 4.6]) {
      props.add(boxGeo(V(wx - 1.35, 4.4, -5.15), V(wx + 1.35, 7.6, -4.95)), lam("exhClerestory", () => ({ color: "#cce6ff" })));
    }

    // Balcony/floor tier ledges with iron railings every 3.0 units down (-3, -6, -9) for vertigo depth!
    for (const ty of [-3.0, -6.0, -9.0]) {
      props.add(boxGeo(V(-7.0, ty - 0.16, -4.8), V(-1.7, ty, 3.2)), woodM);
      props.add(boxGeo(V(1.7, ty - 0.16, -4.8), V(7.0, ty, 3.2)), woodM);
      props.add(boxGeo(V(-1.72, ty + 0.72, -4.5), V(-1.64, ty + 0.82, 2.8)), ironM);
      props.add(boxGeo(V(1.64, ty + 0.72, -4.5), V(1.72, ty + 0.82, 2.8)), ironM);
    }
    // Side viewing catwalk safety railings on main y = 0 floor
    for (const rx of [-1.72, 1.72]) {
      props.add(boxGeo(V(rx - 0.04, 0.85, -4.6), V(rx + 0.04, 0.94, 4.8)), brassM);
      for (let rz = -4.2; rz <= 4.2; rz += 1.4) {
        props.add(boxGeo(V(rx - 0.04, 0, rz - 0.04), V(rx + 0.04, 0.94, rz + 0.04)), ironM);
      }
    }

    // Overhead dramatic exhibition spotlight beams
    for (const lx of [-2.2, 0, 2.2]) {
      const lamp = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.34, 0.42, 12),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.0, 1.35) })
      );
      lamp.position.set(lx, 7.8, -0.8);
      lamp.layers.set(NOINK);
      defaultGroup.add(lamp);
    }
    extraAnchors = {
      surface_left: [-2.85, 0, 0.35],
      surface_mid: [0.0, 0, -1.05],
      surface_right: [2.85, 0, 0.35],
      vault_front: [2.85, 0, 0.25],
      cliff_edge: [-2.1, 0, 0.4],
      cutaway_center: [0.0, -3.5, -0.5],
    };
  } else {
    shell.add(quad(V(-6, 0, 9), V(6, 0, 9), V(6, 0, -4.5), V(-6, 0, -4.5), 6, 6.5), floorM);
    shell.add(quad(V(-6, 0, -4.5), V(6, 0, -4.5), V(6, 4.8, -4.5), V(-6, 4.8, -4.5), 6, 2.4), concreteM);
    shell.add(quad(V(-6, 0, 9), V(-6, 0, -4.5), V(-6, 4.8, -4.5), V(-6, 4.8, 9), 6.5, 2.4), concreteM);
    shell.add(quad(V(6, 0, -4.5), V(6, 0, 9), V(6, 4.8, 9), V(6, 4.8, -4.5), 6.5, 2.4), concreteM);

    if (mode === "bank_vault") {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.34, 28).rotateX(Math.PI / 2), goldM);
      disc.position.set(0, 1.65, -4.1);
      disc.castShadow = true;
      defaultGroup.add(disc);
      thermalTargets.push(disc);
      props.add(new THREE.TorusGeometry(0.52, 0.06, 10, 20).translate(0, 1.65, -3.88), ironM);
      props.add(boxGeo(V(1.75, 0, -2.5), V(2.95, 0.72, -1.7)), ironM);
      for (let i = 0; i < 4; i++) {
        props.add(boxGeo(V(1.88 + i * 0.24, 0.72, -2.35), V(2.08 + i * 0.24, 0.92, -1.85)), goldM);
      }
    } else if (mode === "war_room") {
      // Shifted wooden war-room briefing table so hero_prop (bomber_blueprint_board) sits unobstructed center-back
      props.add(boxGeo(V(-4.1, 0.72, -2.6), V(-1.6, 0.84, -1.2)), woodM);
      for (const lx of [-3.9, -1.8]) {
        for (const lz of [-2.45, -1.35]) props.add(boxGeo(V(lx - 0.06, 0, lz - 0.06), V(lx + 0.06, 0.72, lz + 0.06)), woodM);
      }
      props.add(boxGeo(V(-3.8, 0.84, -2.35), V(-1.9, 0.88, -1.45)), lam("mapPaper", () => ({ color: "#efe3c2" })));
      // Green shaded banker/war-room lamp + side chart board + banner plaque
      props.add(new THREE.CylinderGeometry(0.12, 0.24, 0.22, 10).translate(-2.7, 1.25, -1.85), lam("greenLamp", () => ({ color: "#15803d" })));
      props.add(boxGeo(V(2.1, 1.1, -4.35), V(4.6, 2.8, -4.2)), lam("warChalk", () => ({ color: "#1e3a3a" })));
      const warBanner = new THREE.Mesh(
        new THREE.PlaneGeometry(3.2, 0.68),
        new THREE.MeshBasicMaterial({ map: stationBannerTex(config.banner_text || "WAR ROOM 1943", "#1e293b", "#fde68a") })
      );
      warBanner.position.set(0, 3.65, -4.35);
      warBanner.layers.set(NOINK);
      defaultGroup.add(warBanner);
    } else if (mode === "cargo_warehouse") {
      // Air-freight hangar: stacked wooden crates, steel roller conveyor, hazard stripes, hanging AIR CARGO sign
      for (const cx of [-4.2, -3.0, 3.2, 4.3]) {
        props.add(boxGeo(V(cx - 0.52, 0, -3.5), V(cx + 0.52, 1.04, -2.5)), woodM);
      }
      props.add(boxGeo(V(-3.9, 1.04, -3.4), V(-3.0, 1.85, -2.6)), woodM);
      // Steel roller conveyor along back floor
      props.add(boxGeo(V(-2.4, 0.28, -3.6), V(2.6, 0.38, -2.95)), ironM);
      for (let rx = -2.2; rx <= 2.4; rx += 0.38) {
        props.add(new THREE.CylinderGeometry(0.055, 0.055, 0.62, 8).rotateX(Math.PI / 2).translate(rx, 0.41, -3.28), lam(`roll_${rx}`, () => ({ color: "#cbd5e1" })));
      }
      props.add(boxGeo(V(-4.6, 0.01, -0.8), V(4.6, 0.03, -0.62)), lam("hazYellow", () => ({ color: "#eab308" })));
      props.add(boxGeo(V(-4.6, 0.015, -0.62), V(4.6, 0.035, -0.52)), ironM);
      // Open hangar bay doors & sky panel
      props.add(boxGeo(V(-1.6, 0.2, -4.45), V(1.6, 3.3, -4.35)), lam("runwaySky", () => ({ color: "#87ceeb" })));
      const cargoBanner = new THREE.Mesh(
        new THREE.PlaneGeometry(3.4, 0.82),
        new THREE.MeshBasicMaterial({ map: stationBannerTex("AIR CARGO TERMINAL", "#1e3a8a", "#fde047") })
      );
      cargoBanner.position.set(0, 3.7, -4.15);
      cargoBanner.layers.set(NOINK);
      defaultGroup.add(cargoBanner);
    } else if (mode === "mint_workshop") {
      // 17th-century Royal Mint: brick walls, glowing forge hearth left, oak workbench + brass scale + coin trays
      props.add(boxGeo(V(-4.8, 0, -4.2), V(-2.4, 2.4, -2.8)), brickM);
      const forgeGlow = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.85, 0.2),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 1.15, 0.35) })
      );
      forgeGlow.position.set(-3.6, 0.75, -2.72);
      forgeGlow.layers.set(NOINK);
      defaultGroup.add(forgeGlow);
      props.add(boxGeo(V(1.8, 0, -3.4), V(4.4, 0.85, -2.2)), woodM);
      for (const tx of [2.3, 3.9]) {
        props.add(new THREE.CylinderGeometry(0.18, 0.18, 0.24, 14).translate(tx, 0.98, -2.75), goldM);
      }
      // Brass balance scale on workbench center
      props.add(new THREE.CylinderGeometry(0.03, 0.05, 0.65, 8).translate(3.1, 1.18, -2.75), brassM);
      props.add(boxGeo(V(2.75, 1.48, -2.77), V(3.45, 1.52, -2.73)), brassM);
      props.add(new THREE.CylinderGeometry(0.15, 0.12, 0.04, 12).translate(2.76, 1.24, -2.75), goldM);
      props.add(new THREE.CylinderGeometry(0.15, 0.12, 0.04, 12).translate(3.44, 1.24, -2.75), goldM);
      for (const lx of [-2.6, 2.6]) {
        const bLamp = new THREE.Mesh(
          new THREE.ConeGeometry(0.28, 0.24, 12),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.8, 1.0) })
        );
        bLamp.position.set(lx, 3.85, -2.2);
        bLamp.layers.set(NOINK);
        defaultGroup.add(bLamp);
      }
      const mintBanner = new THREE.Mesh(
        new THREE.PlaneGeometry(3.6, 0.72),
        new THREE.MeshBasicMaterial({ map: stationBannerTex(config.banner_text || "ROYAL MINT 1696", "#451a03", "#fde68a") })
      );
      mintBanner.position.set(0, 3.65, -4.35);
      mintBanner.layers.set(NOINK);
      defaultGroup.add(mintBanner);
    } else if (mode === "workshop") {
      props.add(boxGeo(V(-4.4, 0, -3.4), V(-2.0, 0.85, -2.2)), woodM);
      props.add(boxGeo(V(2.0, 0.9, -4.35), V(4.6, 2.9, -4.2)), lam("draftBoard", () => ({ color: "#1d3557" })));
    } else if (mode === "security_lane") {
      props.add(boxGeo(V(-4.5, 0, -1.8), V(4.5, 0.68, -0.9)), ironM);
      props.add(boxGeo(V(-0.9, 0.68, -1.9), V(0.9, 1.85, -0.8)), lam("scannerBody", () => ({ color: "#d6dce6" })));
    } else {
      for (let bx = -4.2; bx <= 4.2; bx += 0.34) {
        props.add(boxGeo(V(bx - 0.035, 0, -2.65), V(bx + 0.035, 3.2, -2.55)), ironM);
      }
      props.add(boxGeo(V(-4.4, 3.1, -2.7), V(4.4, 3.3, -2.5)), ironM);
      props.add(boxGeo(V(-4.4, 1.5, -2.68), V(4.4, 1.62, -2.52)), ironM);
    }

    const lamp = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 0.5),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.55, 1.35), side: THREE.DoubleSide })
    );
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0, 4.3, -1.2);
    lamp.layers.set(NOINK);
    defaultGroup.add(lamp);
  }

  shell.build(defaultGroup, false, true);
  props.build(defaultGroup, true, true);

  // ---- REUSABLE SUB-SCENE 1: PLANE SKY FLIGHT (for scene_mode="plane_sky") ----
  const planeSkyGroup = new THREE.Group();
  planeSkyGroup.visible = false;
  const isWarRoomSky = config.facility_mode === "war_room";
  const skyDome = new THREE.Mesh(
    new THREE.PlaneGeometry(42, 26),
    new THREE.MeshBasicMaterial({ color: isWarRoomSky ? "#2c394b" : "#38bdf8", side: THREE.DoubleSide })
  );
  skyDome.position.set(0, 4.5, -14);
  skyDome.layers.set(NOINK);
  planeSkyGroup.add(skyDome);
  const clouds: THREE.Group[] = [];
  const cloudMat = lam(isWarRoomSky ? "warSkyCloudMat" : "skyCloudMat", () => ({
    color: isWarRoomSky ? "#64748b" : "#ffffff",
  }));
  for (let ci = 0; ci < 5; ci++) {
    const cg = new THREE.Group();
    cg.position.set(-4 + ci * 2.2, 0.4 + (ci % 3) * 1.4, -4.5 - (ci % 2) * 2.5);
    for (const [ox, oy, r] of [[0, 0, 0.65], [-0.55, -0.1, 0.48], [0.55, -0.08, 0.5]] as const) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), cloudMat);
      puff.position.set(ox, oy, 0);
      cg.add(puff);
    }
    planeSkyGroup.add(cg);
    clouds.push(cg);
  }
  const airliner = isWarRoomSky ? null : addAirlinerModel(planeSkyGroup, "#f8fafc", "#dc2626", 1.18);
  if (airliner) {
    airliner.root.position.set(0, 1.55, -1.2);
  }

  // WW2 Allied Bombers Crashing Down with Thick Black Smoke & Flak Bursts (for war_room + plane_sky)
  type CrashingBomber = {
    root: THREE.Group;
    prop: THREE.Mesh;
    flames: THREE.Mesh[];
    smokePuffs: THREE.Mesh[];
    startPos: [number, number, number];
    endPos: [number, number, number];
    diveDir: 1 | -1;
    basePitch: number;
    rollRate: number;
    phase: number;
  };
  const crashingBombers: CrashingBomber[] = [];
  const flakBursts: Array<{ group: THREE.Group; flash: THREE.Mesh; phase: number }> = [];
  if (isWarRoomSky) {
    const smokeMatDark = new THREE.MeshLambertMaterial({ color: "#111827" });
    const smokeMatMid = new THREE.MeshLambertMaterial({ color: "#1f2937" });
    const fireCoreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.9, 1.05, 0.18) });
    const fireOuterMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.45, 0.08) });

    const bomberSpecs: Array<{
      color: string;
      accent: string;
      scale: number;
      startPos: [number, number, number];
      endPos: [number, number, number];
      diveDir: 1 | -1;
      basePitch: number;
      rollRate: number;
      phase: number;
    }> = [
      // Hero crashing bomber foreground-center diving left-to-right
      {
        color: "#4b5a4d",
        accent: "#cbd5e1",
        scale: 1.02,
        startPos: [-1.45, 3.35, -1.35],
        endPos: [0.95, 0.55, -1.1],
        diveDir: 1,
        basePitch: -0.68,
        rollRate: 1.3,
        phase: 0.0,
      },
      // Second crashing bomber upper-right diving right-to-left
      {
        color: "#525d69",
        accent: "#eab308",
        scale: 0.86,
        startPos: [1.65, 3.85, -2.55],
        endPos: [-0.75, 1.05, -2.35],
        diveDir: -1,
        basePitch: -0.74,
        rollRate: -1.6,
        phase: 1.4,
      },
      // Third distant crashing bomber upper-left diving steeply
      {
        color: "#3f4b44",
        accent: "#94a3b8",
        scale: 0.72,
        startPos: [-1.7, 4.25, -4.1],
        endPos: [-0.05, 1.55, -3.9],
        diveDir: 1,
        basePitch: -0.82,
        rollRate: 2.0,
        phase: 2.6,
      },
      // Fourth damaged bomber background-right trailing heavy black smoke
      {
        color: "#475569",
        accent: "#cbd5e1",
        scale: 0.62,
        startPos: [1.9, 2.95, -4.8],
        endPos: [0.25, 0.65, -4.6],
        diveDir: -1,
        basePitch: -0.62,
        rollRate: -1.1,
        phase: 3.7,
      },
    ];

    for (const sp of bomberSpecs) {
      const plane = addPropPlane(planeSkyGroup, sp.color, sp.accent, sp.scale);
      // Add twin bomber wing engine pods + burning orange flames on damaged engines
      const flames: THREE.Mesh[] = [];
      for (const ez of [-0.46, 0.46]) {
        const pod = new THREE.Mesh(
          new THREE.CylinderGeometry(0.085, 0.075, 0.36, 8).rotateZ(Math.PI / 2),
          ironM
        );
        pod.position.set(0.24, -0.02, ez);
        plane.root.add(pod);
        if (ez > 0) {
          const flOuter = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.46, 8).rotateZ(Math.PI / 2), fireOuterMat);
          flOuter.position.set(-0.08, -0.01, ez);
          flOuter.layers.set(NOINK);
          const flCore = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.32, 8).rotateZ(Math.PI / 2), fireCoreMat);
          flCore.position.set(-0.02, -0.01, ez);
          flCore.layers.set(NOINK);
          plane.root.add(flOuter, flCore);
          flames.push(flOuter, flCore);
        }
      }
      // Billowing black smoke trail (11 dark volumetric puffs streaming behind each crashing bomber)
      const smokePuffs: THREE.Mesh[] = [];
      for (let si = 0; si < 11; si++) {
        const rad = (0.14 + si * 0.042) * sp.scale;
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(rad, 9, 8),
          si % 2 === 0 ? smokeMatDark : smokeMatMid
        );
        puff.layers.set(NOINK);
        planeSkyGroup.add(puff);
        smokePuffs.push(puff);
      }
      crashingBombers.push({
        root: plane.root,
        prop: plane.prop,
        flames,
        smokePuffs,
        startPos: sp.startPos,
        endPos: sp.endPos,
        diveDir: sp.diveDir,
        basePitch: sp.basePitch,
        rollRate: sp.rollRate,
        phase: sp.phase,
      });
    }

    // Anti-aircraft flak black smoke bursts popping around the falling bombers
    const flakPos: Array<[number, number, number, number]> = [
      [-1.1, 2.6, -2.2, 0.0],
      [0.95, 3.1, -3.0, 1.3],
      [-0.25, 1.65, -2.8, 2.5],
      [1.35, 1.9, -3.5, 3.8],
      [-0.85, 3.6, -3.8, 5.1],
    ];
    for (const [fx, fy, fz, fphase] of flakPos) {
      const fg = new THREE.Group();
      fg.position.set(fx, fy, fz);
      for (const [ox, oy, oz, r] of [
        [0, 0, 0, 0.28],
        [-0.18, 0.1, 0.06, 0.21],
        [0.19, -0.08, -0.04, 0.22],
        [0.05, 0.18, 0.05, 0.17],
      ] as const) {
        const fp = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 7), smokeMatDark);
        fp.position.set(ox, oy, oz);
        fp.layers.set(NOINK);
        fg.add(fp);
      }
      const flash = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 7), fireCoreMat);
      flash.layers.set(NOINK);
      fg.add(flash);
      planeSkyGroup.add(fg);
      flakBursts.push({ group: fg, flash, phase: fphase });
    }
  }
  root.add(planeSkyGroup);

  // ---- REUSABLE SUB-SCENE 2: AIRCRAFT CARGO HOLD INTERIOR (for scene_mode="plane_interior") ----
  const planeInteriorGroup = new THREE.Group();
  planeInteriorGroup.visible = false;
  const holdFloor = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.16, 11), floorM);
  holdFloor.position.set(0, -0.08, 0.5);
  holdFloor.receiveShadow = true;
  // Curved ribbed fuselage walls & overhead arch (y >= 0, z along hold)
  const hullShell = new THREE.Mesh(
    new THREE.CylinderGeometry(3.6, 3.6, 10, 20, 1, true, -Math.PI * 0.5, Math.PI).rotateX(-Math.PI / 2),
    lam("cargoSkin", () => ({ color: "#94a3b8", side: THREE.DoubleSide }))
  );
  hullShell.position.set(0, 0.0, -0.2);
  planeInteriorGroup.add(holdFloor, hullShell);
  for (let rz = -4.2; rz <= 2.4; rz += 1.6) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(3.48, 0.12, 8, 22, Math.PI), ironM);
    rib.position.set(0, 0.0, rz);
    planeInteriorGroup.add(rib);
  }
  const bulkhead = new THREE.Mesh(new THREE.CircleGeometry(3.55, 22, 0, Math.PI), ironM);
  bulkhead.position.set(0, 0.0, -4.8);
  planeInteriorGroup.add(bulkhead);
  // Side tied-down aluminum cargo containers & glowing red/amber bay beacons
  for (const cx of [-2.4, 2.45]) {
    const pallet = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.35, 1.4), lam(`aluCrate_${cx}`, () => ({ color: "#64748b" })));
    pallet.position.set(cx, 0.68, -2.5);
    planeInteriorGroup.add(pallet);
  }
  const bayBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 10, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.45, 0.35) })
  );
  bayBeacon.position.set(0, 3.32, -1.6);
  bayBeacon.layers.set(NOINK);
  planeInteriorGroup.add(bayBeacon);
  root.add(planeInteriorGroup);

  // ---- REUSABLE SUB-SCENE 3: BIRTHDAY PARTY CELEBRATION (for scene_mode="birthday_party") ----
  const birthdayGroup = new THREE.Group();
  birthdayGroup.visible = false;
  const partyFloor = new THREE.Mesh(new THREE.BoxGeometry(14, 0.14, 14), lam("partyFloor", () => ({ color: "#fef3c7" })));
  partyFloor.position.set(0, -0.07, 1.0);
  partyFloor.receiveShadow = true;
  const partyWall = new THREE.Mesh(new THREE.BoxGeometry(14, 6.5, 0.2), lam("partyWall", () => ({ color: "#fde68a" })));
  partyWall.position.set(0, 3.2, -3.5);
  birthdayGroup.add(partyFloor, partyWall);
  const partyDecor = addBirthdayDecorSet(birthdayGroup);
  root.add(birthdayGroup);

  return {
    name: "facility_interior",
    isIndoor: true,
    anchors: {
      surface_left: [-1.45, 0, 0.2],
      surface_mid: [0.0, 0, 0.2],
      surface_right: [1.45, 0, 0.2],
      room_left: [-1.45, 0, 0.2],
      room_mid: [0.0, 0, 0.2],
      room_right: [1.45, 0, 0.2],
      vault_front: [0.0, 0, -1.1],
      sky_crash: [0.0, 1.75, -1.6],
      ...extraAnchors,
    },
    thermalTargets,
    cutawayPanels,
    update: (timeSec, shot, shotProg = 0) => {
      const sm = shot?.scene_mode ?? "default";
      defaultGroup.visible = sm === "default";
      planeSkyGroup.visible = sm === "plane_sky";
      planeInteriorGroup.visible = sm === "plane_interior";
      birthdayGroup.visible = sm === "birthday_party";

      if (sm === "plane_sky") {
        clouds.forEach((c, idx) => {
          c.position.x = -(((timeSec * (isWarRoomSky ? 1.8 : 3.5) + idx * 2.4) % 14) - 7);
        });
        if (isWarRoomSky) {
          // Animate all 4 crashing WW2 bombers diving downward with billowing black smoke trails & flak bursts
          const p = Math.max(0, Math.min(1, shotProg));
          for (const b of crashingBombers) {
            const x = b.startPos[0] + (b.endPos[0] - b.startPos[0]) * p;
            const y = b.startPos[1] + (b.endPos[1] - b.startPos[1]) * (p * 0.92 + p * p * 0.08);
            const z = b.startPos[2] + (b.endPos[2] - b.startPos[2]) * p;
            b.root.position.set(x, y, z);
            // Point nose along diveDir (+X or -X), pitch nose steeply downward, and spiral-bank while falling
            b.root.rotation.order = "YXZ";
            b.root.rotation.y = b.diveDir > 0 ? -0.18 : Math.PI + 0.18;
            b.root.rotation.z = b.basePitch - p * 0.22;
            b.root.rotation.x = Math.sin(timeSec * 3.8 + b.phase) * 0.35 + p * b.rollRate * 0.6;
            b.prop.rotation.x = timeSec * 24;
            b.flames.forEach((fl, fi) => {
              fl.scale.set(
                0.85 + Math.sin(timeSec * 26 + b.phase + fi) * 0.28,
                0.85 + Math.cos(timeSec * 22 + b.phase) * 0.22,
                0.85 + Math.sin(timeSec * 24 + b.phase) * 0.22
              );
            });
            // Trail billowing dark black smoke puffs behind each crashing bomber up along its flight path
            const dx = b.startPos[0] - b.endPos[0];
            const dy = b.startPos[1] - b.endPos[1];
            const dz = b.startPos[2] - b.endPos[2];
            const len = Math.hypot(dx, dy, dz) || 1;
            const ux = dx / len;
            const uy = dy / len;
            const uz = dz / len;
            b.smokePuffs.forEach((puff, si) => {
              const dist = 0.32 + si * 0.24 + ((timeSec * 1.4 + si * 0.13) % 0.18);
              const wobble = Math.sin(timeSec * 5.0 + si * 0.9 + b.phase) * (0.04 + si * 0.015);
              puff.position.set(
                x + ux * dist + wobble,
                y + uy * dist + si * 0.035,
                z + uz * dist - 0.05
              );
              const s = 0.85 + si * 0.09 + Math.sin(timeSec * 6 + si) * 0.08;
              puff.scale.setScalar(s);
            });
          }
          for (const fb of flakBursts) {
            const cycle = (timeSec * 1.15 + fb.phase) % 2.4;
            const burstGrow = Math.min(1, cycle / 0.35);
            fb.group.scale.setScalar(0.45 + burstGrow * 0.85);
            fb.flash.visible = cycle < 0.28;
            fb.flash.scale.setScalar(1.3 - cycle * 3.2);
          }
        } else if (airliner) {
          const isTilting = shot?.prop_state === "tension_peak" || shot?.id === "s12";
          airliner.root.position.set(-0.6 + shotProg * 1.2, 1.55 + Math.sin(timeSec * 2.5) * 0.14, -1.2);
          airliner.root.rotation.z = isTilting ? -0.45 * Math.sin(Math.min(1, shotProg * 1.15) * Math.PI * 0.5) : 0.08 + Math.sin(timeSec * 1.6) * 0.06;
          airliner.root.rotation.x = isTilting ? -0.18 : 0.04;
          airliner.spinners.forEach((sp) => { sp.rotation.x = timeSec * 28; });
        }
      } else if (sm === "plane_interior") {
        planeInteriorGroup.rotation.z = Math.sin(timeSec * 4.5) * (shot?.prop_state === "tension_peak" ? 0.11 : 0.03);
      } else if (sm === "birthday_party") {
        partyDecor.balloons.forEach((b, idx) => {
          b.position.y += Math.sin(timeSec * 3 + idx) * 0.002;
        });
        partyDecor.flames.forEach((fl, idx) => {
          fl.scale.setScalar(0.88 + Math.sin(timeSec * 14 + idx * 1.7) * 0.22);
        });
      }
    },
  };
}

// ==================== 4. BATTLEFIELD OUTPOST ====================
export function buildBattlefieldOutpost(root: THREE.Object3D, config: WorldConfig): BuiltWorld {
  const ground = new Batch();
  const props = new Batch();
  const thermalTargets: THREE.Mesh[] = [];
  const cutawayPanels: CutawayPanel[] = [];

  const mudM = lam("mudField", () => ({ map: mudFieldHD() }));
  const bagM = lam("sandbag", () => ({ color: "#c9b38b" }));
  const woodM = lam("trenchWood", () => ({ color: "#6e4b32" }));
  const steelM = lam("armorSteel", () => ({ map: steelPlateHD() }));
  const barkM = lam("treeBark", () => ({ map: treeBarkHD() }));

  const outMode = config.outpost_mode ?? "ww1_trench";
  let flagMesh: THREE.Mesh | null = null;

  if (outMode === "golf_fairway") {
    // Vibrant sunlit emerald golf fairway, tee box, tee markers, rolling horizon hills, sand bunker & fluttering red flag
    ground.add(quad(V(-45, 0, 20), V(45, 0, 20), V(45, 0, -50), V(-45, 0, -50), 16, 16), lam("fairwayGreen", () => ({ color: "#44a64a" })));
    ground.add(quad(V(-3.2, 0.015, 2.2), V(3.2, 0.015, 2.2), V(3.2, 0.015, -1.8), V(-3.2, 0.015, -1.8), 2, 2), lam("teeGreen", () => ({ color: "#58c456" })));
    for (const tx of [-1.5, 1.5]) {
      props.add(new THREE.SphereGeometry(0.1, 8, 8).translate(tx, 0.08, 0.4), lam("teeMarker", () => ({ color: "#f8fafc" })));
    }
    // Rolling green hills on distant horizon
    for (const [hx, hz, hr, hh] of [[-12, -28, 10, 5.5], [11, -30, 11, 6.0], [0, -36, 14, 5.0]] as const) {
      props.add(new THREE.SphereGeometry(hr, 16, 10).translate(hx, hh * 0.25 - hr * 0.55, hz), lam(`hill_${hx}`, () => ({ color: "#348a3a" })));
    }
    // White sand bunker mid-right
    props.add(new THREE.CylinderGeometry(2.4, 2.6, 0.06, 18).translate(3.8, 0.03, -6.5), lam("golfSand", () => ({ color: "#f5e6c4" })));
    // Distant green + fluttering red flagstick
    props.add(new THREE.CylinderGeometry(3.2, 3.4, 0.08, 22).translate(-2.2, 0.04, -14), lam("distGreen", () => ({ color: "#3b9641" })));
    props.add(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 8).translate(-2.2, 1.3, -14), lam("flagPole", () => ({ color: "#f8fafc" })));
    flagMesh = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.38, 0.04), lam("flagRed", () => ({ color: "#e11d48" })));
    flagMesh.position.set(-1.86, 2.38, -14);
    root.add(flagMesh);
    if (config.banner_text) {
      props.add(boxGeo(V(-3.4, 0, -3.1), V(-3.3, 1.55, -3.0)), woodM);
      props.add(boxGeo(V(-1.7, 0, -3.1), V(-1.6, 1.55, -3.0)), woodM);
      const linksSign = new THREE.Mesh(
        new THREE.PlaneGeometry(1.9, 0.52),
        new THREE.MeshBasicMaterial({ map: stationBannerTex(config.banner_text, "#14532d", "#fef9c3") })
      );
      linksSign.position.set(-2.5, 1.32, -2.96);
      linksSign.layers.set(NOINK);
      root.add(linksSign);
    }
  } else {
    ground.add(quad(V(-45, 0, 20), V(45, 0, 20), V(45, 0, -50), V(-45, 0, -50), 16, 16), mudM);
    for (let row = 0; row < 3; row++) {
      for (let x = -4.5; x <= 4.5; x += 0.72) {
        props.add(new THREE.BoxGeometry(0.66, 0.24, 0.36).translate(x + (row % 2) * 0.25, 0.12 + row * 0.22, -2.6), bagM);
      }
    }
    for (const px of [-3.4, -1.9, 2.2, 3.8]) {
      props.add(boxGeo(V(px - 0.05, 0, -4.8), V(px + 0.05, 1.15, -4.7)), woodM);
    }

    if (config.landmark === "armored_tree") {
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 3.6, 16).translate(0, 1.8, -2.0), steelM);
      core.castShadow = true;
      root.add(core);
      thermalTargets.push(core);
      for (let i = 0; i < 3; i++) {
        const a0 = -Math.PI * 0.35 + i * ((Math.PI * 2) / 3);
        const panelGeo = new THREE.CylinderGeometry(0.76, 0.88, 3.85, 10, 1, false, a0, (Math.PI * 2) / 3 - 0.06);
        const panel = new THREE.Mesh(panelGeo, barkM);
        panel.position.set(0, 1.9, -2.0);
        panel.castShadow = true;
        root.add(panel);
        const midA = a0 + Math.PI / 3;
        cutawayPanels.push({
          mesh: panel,
          closedPos: new THREE.Vector3(0, 1.9, -2.0),
          openOffset: new THREE.Vector3(Math.sin(midA) * 1.45, 0.35, Math.cos(midA) * 1.45),
          closedRot: new THREE.Euler(0, 0, 0),
          openRot: new THREE.Euler(0.15 * Math.cos(midA), 0, -0.15 * Math.sin(midA)),
        });
      }
    } else if (config.landmark !== "none") {
      props.add(boxGeo(V(-0.85, 0, -2.8), V(0.85, 3.2, -1.4)), woodM);
    }
  }

  ground.build(root, false, true);
  props.build(root, true, true);

  return {
    name: "battlefield_outpost",
    isIndoor: false,
    anchors: {
      surface_left: [-1.45, 0, 0.35],
      surface_mid: [0.0, 0, 0.35],
      surface_right: [1.45, 0, 0.35],
      trench_left: [-1.5, 0, 0.3],
      trench_right: [1.5, 0, 0.3],
      landmark_base: [0.0, 0, -0.9],
      landmark_center: [0.0, 1.8, -1.2],
    },
    thermalTargets,
    cutawayPanels,
    update: (timeSec) => {
      if (flagMesh) {
        flagMesh.rotation.y = Math.sin(timeSec * 6.5) * 0.25;
      }
    },
  };
}

// ==================== 5. CITY STATION ====================
export function buildCityStation(root: THREE.Object3D, config: WorldConfig): BuiltWorld {
  const ground = new Batch();
  const props = new Batch();
  const floorM = lam("stationFloor", () => ({ map: sidewalkHD() }));
  const brickM = lam("stationBrick", () => ({ map: brickWallHD() }));
  const ironM = lam("stationIron", () => ({ color: "#343b4a" }));
  const steelM = lam("citySteel", () => ({ map: steelPlateHD() }));

  const cm = config.city_mode ?? "train_station";
  let updateFn: (timeSec: number, shot?: Shot, shotProgress?: number) => void = () => {};
  let isIndoor = false;

  if (cm === "skyscraper_core") {
    isIndoor = true;
    // Open high-altitude 88th-floor observation deck overlooking a dramatic 3D illuminated skyscraper skyline!
    // Extended foreground deck (+Z to +22, X ±18) + deep underside parapet so two_shot_connected never exposes an inverted city void!
    const steelDeckM = lam("skySteelDeck", () => ({ map: steelPlateHD(), color: "#94a3b8" }));
    ground.add(quad(V(-18, 0, 22), V(18, 0, 22), V(18, 0, -4.6), V(-18, 0, -4.6), 12, 10), steelDeckM);
    props.add(boxGeo(V(-18, -14, -4.85), V(18, -0.02, -4.55)), ironM);
    // Safety edge curb & low waist-high handrail framing the panoramic glass drop-off
    props.add(boxGeo(V(-8.4, 0, -4.75), V(8.4, 0.16, -4.45)), lam("skyCurb", () => ({ color: "#f59e0b" })));
    props.add(boxGeo(V(-8.4, 1.05, -4.66), V(8.4, 1.13, -4.56)), ironM);
    // Slim vertical steel mullions & overhead observation-deck truss beam (ZERO opaque blocking glass wall!)
    for (const sx of [-6.8, -4.0, 4.0, 6.8]) {
      props.add(boxGeo(V(sx - 0.16, 0, -4.75), V(sx + 0.16, 8.2, -4.48)), ironM);
    }
    props.add(boxGeo(V(-8.4, 6.6, -4.85), V(8.4, 7.1, -4.4)), ironM);
    // Translucent panoramic glass window (lets the entire city skyline shine cleanly through)
    const panoGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(16.4, 6.4),
      new THREE.MeshBasicMaterial({ color: "#bae6fd", transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide })
    );
    panoGlass.position.set(0, 3.35, -4.62);
    panoGlass.layers.set(NOINK);
    root.add(panoGlass);

    // Overhead observation floor banner
    const deckBanner = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 0.72),
      new THREE.MeshBasicMaterial({ map: stationBannerTex(config.banner_text || "FLOOR 88 — OBSERVATION", "#0f2744", "#fde68a") })
    );
    deckBanner.position.set(0, 5.75, -4.35);
    deckBanner.layers.set(NOINK);
    root.add(deckBanner);

    // Dramatic 12-building illuminated 3D Skyscraper Skyline outside (rising ABOVE horizon so towers are unmistakable in every shot!)
    const towerTexA = skyscraperGlassHD("skyTowerA", "#1e3a5f", "#fde68a", "#7dd3fc");
    const towerTexB = skyscraperGlassHD("skyTowerB", "#263850", "#fef08a", "#bae6fd");
    const towerTexC = skyscraperGlassHD("skyTowerC", "#1b2e46", "#fcd34d", "#93c5fd");
    const towerMats = [
      lam("skyTowerMatA", () => ({ map: towerTexA })),
      lam("skyTowerMatB", () => ({ map: towerTexB })),
      lam("skyTowerMatC", () => ({ map: towerTexC })),
    ];
    const beaconMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 0.25, 0.25) });
    const spireMat = lam("skySpireMat", () => ({ color: "#cbd5e1" }));
    const skylineSpecs: Array<[number, number, number, number, number, boolean, number]> = [
      // [x, z, width, depth, topY, hasSpire, matIdx]
      [-13.5, -16, 3.2, 3.0, 7.8, true, 0],
      [-9.2, -13.5, 2.7, 2.6, 5.8, true, 1],
      [-5.6, -15.5, 2.5, 2.4, 8.6, true, 2],
      [-2.8, -19.5, 2.8, 2.6, 6.2, false, 0],
      [2.9, -19.0, 2.9, 2.6, 7.4, true, 1],
      [5.8, -15.0, 2.6, 2.5, 9.2, true, 0],
      [9.4, -13.8, 2.8, 2.6, 6.4, true, 2],
      [13.8, -16.5, 3.4, 3.0, 8.2, false, 1],
      [-7.4, -22.5, 3.6, 3.0, 10.5, true, 0],
      [0.2, -25.0, 3.8, 3.2, 9.8, true, 2],
      [7.8, -23.0, 3.5, 3.0, 11.0, true, 1],
      [-15.5, -23.0, 3.8, 3.2, 9.4, false, 2],
    ];
    const beacons: THREE.Mesh[] = [];
    for (const [bx, bz, bw, bd, topY, hasSpire, mIdx] of skylineSpecs) {
      const baseY = -18;
      const bh = topY - baseY;
      const bMesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), towerMats[mIdx % towerMats.length]);
      bMesh.position.set(bx, baseY + bh * 0.5, bz);
      root.add(bMesh);
      // Stepped crown setback for unmistakable skyscraper silhouette
      const crown = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.68, 1.35, bd * 0.68), towerMats[(mIdx + 1) % towerMats.length]);
      crown.position.set(bx, topY + 0.65, bz);
      root.add(crown);
      if (hasSpire) {
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.14, 2.4, 8), spireMat);
        spire.position.set(bx, topY + 2.45, bz);
        root.add(spire);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), beaconMat);
        beacon.position.set(bx, topY + 3.65, bz);
        beacon.layers.set(NOINK);
        root.add(beacon);
        beacons.push(beacon);
      }
    }

    // Low storm clouds & high-altitude typhoon wind streaks whipping past outside the windows
    const cloudMat = new THREE.MeshBasicMaterial({ color: "#cbd5e1", transparent: true, opacity: 0.34, depthWrite: false });
    const clouds: THREE.Group[] = [];
    for (let ci = 0; ci < 6; ci++) {
      const cg = new THREE.Group();
      for (const [ox, oy, r] of [[-0.9, 0, 0.85], [0, 0.25, 1.15], [1.0, -0.05, 0.8]]) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), cloudMat);
        puff.scale.set(1.8, 0.55, 0.7);
        puff.position.set(ox, oy, 0);
        puff.layers.set(NOINK);
        cg.add(puff);
      }
      cg.position.set(-14 + ci * 5.6, -2.5 + (ci % 3) * 3.1, -10.5 - (ci % 2) * 3.0);
      root.add(cg);
      clouds.push(cg);
    }

    const stormStreaks: THREE.Mesh[] = [];
    const streakMat = new THREE.MeshBasicMaterial({ color: "#e0f2fe", transparent: true, opacity: 0.68 });
    for (let wi = 0; wi < 10; wi++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.045, 0.045), streakMat);
      st.position.set(-7 + wi * 1.5, 0.8 + (wi % 5) * 1.15, -6.4 - (wi % 3) * 1.2);
      st.layers.set(NOINK);
      root.add(st);
      stormStreaks.push(st);
    }

    updateFn = (t) => {
      stormStreaks.forEach((st, i) => {
        st.position.x = ((t * 7.5 + i * 2.1) % 16) - 8;
      });
      clouds.forEach((cg, i) => {
        cg.position.x = (((t * 0.9 + i * 5.2) % 30) - 15);
      });
      beacons.forEach((b, i) => {
        const pulse = 0.75 + 0.45 * Math.sin(t * 4.0 + i * 1.3);
        b.scale.setScalar(pulse);
      });
    };
  } else if (cm === "skyscraper_lobby") {
    isIndoor = true;
    ground.add(quad(V(-8, 0, 8), V(8, 0, 8), V(8, 0, -5), V(-8, 0, -5), 6, 6), lam("marbleFloor", () => ({ color: "#e8e3d9" })));
    props.add(boxGeo(V(-7.5, 0, -5.2), V(-2.4, 7.2, -4.6)), lam("lobbyStone", () => ({ color: "#cbd5e1" })));
    props.add(boxGeo(V(2.4, 0, -5.2), V(7.5, 7.2, -4.6)), lam("lobbyStoneR", () => ({ color: "#cbd5e1" })));
    // Indoor brass elevator bank doors on left
    props.add(boxGeo(V(-4.8, 0, -4.58), V(-3.2, 2.8, -4.5)), lam("elevBronze", () => ({ color: "#d6a442" })));
    // Translucent glass facade looking out onto real neighboring skyscrapers!
    const lobbyGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(4.8, 4.2),
      new THREE.MeshBasicMaterial({ color: "#93c5fd", transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide })
    );
    lobbyGlass.position.set(0, 5.1, -4.92);
    lobbyGlass.layers.set(NOINK);
    root.add(lobbyGlass);
    for (const mx of [-2.4, 0, 2.4]) {
      props.add(boxGeo(V(mx - 0.08, 0, -5.05), V(mx + 0.08, 7.2, -4.75)), ironM);
    }
    // Outside skyscrapers visible through lobby glass
    const outSkyMat = lam("lobbyOutSkyMat", () => ({ map: skyscraperGlassHD("lobbyOutSky", "#1e3a5f", "#fde68a", "#bae6fd") }));
    for (const [ox, oz, ow, oh] of [[-5.2, -14, 3.0, 14], [-1.2, -16, 2.8, 16], [2.4, -15, 3.2, 15], [6.2, -14, 2.9, 13]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(ow, oh, 2.6), outSkyMat);
      m.position.set(ox, oh * 0.5 - 1.0, oz);
      root.add(m);
    }
    const towerBanner = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 0.72),
      new THREE.MeshBasicMaterial({ map: stationBannerTex(config.banner_text || "TOWER LOBBY", "#1e293b", "#f8fafc") })
    );
    towerBanner.position.set(0, 3.6, -4.45);
    towerBanner.layers.set(NOINK);
    root.add(towerBanner);

    // Rising warm-air stack-effect chimney arrows up the elevator shaft (visible during action_build / tension_peak)
    const stackArrowsGroup = new THREE.Group();
    const stackArrowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.75, 0.25) });
    const stackArrows: THREE.Group[] = [];
    for (let ai = 0; ai < 4; ai++) {
      const ag = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.42, 8), stackArrowMat);
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.26, 8), stackArrowMat);
      head.position.y = 0.3;
      shaft.layers.set(NOINK);
      head.layers.set(NOINK);
      ag.add(shaft, head);
      ag.position.set(-4.0 + (ai % 2 === 0 ? -0.32 : 0.32), 0.5 + ai * 0.9, -4.35);
      stackArrowsGroup.add(ag);
      stackArrows.push(ag);
    }
    root.add(stackArrowsGroup);

    const windStreaks: THREE.Mesh[] = [];
    const streakMat = new THREE.MeshBasicMaterial({ color: "#e0f2fe", transparent: true, opacity: 0.7 });
    for (let wi = 0; wi < 6; wi++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 0.05), streakMat);
      st.position.set(-4 + wi * 1.4, 4.0 + (wi % 3) * 0.8, -6.2);
      st.layers.set(NOINK);
      root.add(st);
      windStreaks.push(st);
    }
    updateFn = (t, shot) => {
      windStreaks.forEach((st, i) => {
        st.position.x = ((t * 5.5 + i * 1.6) % 10) - 5;
      });
      const stState = shot?.prop_state ?? "hook_idle";
      const showStack = stState === "action_build" || stState === "tension_peak" || stState === "mechanism_closeup";
      stackArrowsGroup.visible = showStack;
      if (showStack) {
        stackArrows.forEach((ag, i) => {
          ag.position.y = 0.4 + ((t * 1.9 + i * 0.9) % 3.6);
        });
      }
    };
  } else if (cm === "night_decoy") {
    // Dark nocturnal clearing with miniature Haussmann fake city avenue, Seine glow, searchlight beams & circling bomber
    ground.add(quad(V(-35, 0, 16), V(35, 0, 16), V(35, 0, -35), V(-35, 0, -35), 14, 14), lam("nightDirt", () => ({ color: "#1e2230" })));
    // Glowing fake Seine curve in background
    ground.add(quad(V(-24, 0.03, -15), V(24, 0.03, -15), V(24, 0.03, -21), V(-24, 0.03, -21), 6, 2), lam("fakeSeine", () => ({ color: "#0f294a" })));
    for (let z = -6; z >= -24; z -= 4.5) {
      for (const lx of [-3.2, 3.2]) {
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.1, 0.85) }));
        dot.position.set(lx, 0.25, z);
        dot.layers.set(NOINK);
        root.add(dot);
      }
      if (z >= -18) {
        addHaussmannBuilding(root, 1.8, 2.1, 1.4, -6.2, 0, z, true, `decoy_hl_${z}`);
        addHaussmannBuilding(root, 1.8, 2.3, 1.4, 6.2, 0, z, true, `decoy_hr_${z}`);
      }
    }
    const beamL = new THREE.Mesh(
      new THREE.ConeGeometry(1.8, 12, 14, 1, true),
      new THREE.MeshBasicMaterial({ color: "#fef08a", transparent: true, opacity: 0.16, side: THREE.DoubleSide })
    );
    beamL.position.set(-4.5, 6, -8);
    beamL.rotation.z = -0.35;
    beamL.layers.set(NOINK);
    root.add(beamL);
    const beamR = new THREE.Mesh(
      new THREE.ConeGeometry(1.6, 12, 14, 1, true),
      new THREE.MeshBasicMaterial({ color: "#fef08a", transparent: true, opacity: 0.12, side: THREE.DoubleSide })
    );
    beamR.position.set(4.5, 6, -10);
    beamR.rotation.z = 0.32;
    beamR.layers.set(NOINK);
    root.add(beamR);
    const bomber = addPropPlane(root, "#334155", "#f59e0b", 1.35);
    bomber.root.position.set(-10, 6.8, -10);
    updateFn = (t) => {
      beamL.rotation.z = Math.sin(t * 1.4) * 0.45;
      beamR.rotation.z = -Math.sin(t * 1.1 + 1) * 0.4;
      bomber.root.position.x = ((t * 3.5 + 12) % 26) - 13;
      bomber.prop.rotation.x = t * 24;
    };
  } else if (cm === "supermarket_aisle") {
    isIndoor = true;
    const marketGroup = new THREE.Group();
    const marketProps = new Batch();
    ground.add(quad(V(-7, 0, 8), V(7, 0, 8), V(7, 0, -8), V(-7, 0, -8), 6, 6), lam("aisleTile", () => ({ color: "#f1f5f9" })));
    for (const sx of [-3.8, 3.8]) {
      marketProps.add(boxGeo(V(sx - 0.55, 0, -6.5), V(sx + 0.55, 2.7, 2.5)), lam(`shelf_${sx}`, () => ({ color: "#475569" })));
      for (let sy = 0.5; sy <= 2.3; sy += 0.6) {
        marketProps.add(boxGeo(V(sx - 0.6, sy, -6.2), V(sx + 0.6, sy + 0.28, 2.2)), lam(`prod_${sx}_${sy}`, () => ({ color: sy > 1.5 ? "#f43f5e" : "#fbbf24" })));
      }
    }
    // Overhead fluorescent ceiling tubes + rear checkout counter
    marketProps.add(boxGeo(V(-2.4, 0, -6.9), V(2.4, 0.92, -6.1)), lam("chkCounter", () => ({ color: "#334155" })));
    marketProps.build(marketGroup, true, true);
    for (const lz of [-1.2, -4.2]) {
      const tube = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.1, 0.24), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 2.0, 1.9) }));
      tube.position.set(0, 4.3, lz);
      tube.layers.set(NOINK);
      marketGroup.add(tube);
    }
    const saleSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 0.8),
      new THREE.MeshBasicMaterial({ map: stationBannerTex(config.banner_text || "SALE 25¢ PUDDING!", "#dc2626", "#fef08a") })
    );
    saleSign.position.set(0, 3.4, -3.5);
    saleSign.layers.set(NOINK);
    marketGroup.add(saleSign);
    root.add(marketGroup);

    // Alternate sub-scene for garage_drop (garage storage / Salvation Army charity drop-off)
    const garageGroup = new THREE.Group();
    garageGroup.visible = false;
    const garBatch = new Batch();
    garBatch.add(boxGeo(V(-6.8, 0, -5.2), V(6.8, 4.6, -4.9)), lam("garWall", () => ({ color: "#cbd5e1" })));
    for (let gy = 0.55; gy <= 3.1; gy += 0.65) {
      garBatch.add(boxGeo(V(-3.4, gy, -4.88), V(3.4, gy + 0.08, -4.82)), ironM);
    }
    for (const px of [-4.2, -3.1, 3.2, 4.3]) {
      garBatch.add(boxGeo(V(px - 0.5, 0, -3.8), V(px + 0.5, 1.15, -2.8)), lam(`garBox_${px}`, () => ({ color: "#c28c56" })));
    }
    garBatch.build(garageGroup, true, true);
    const garageBanner = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 0.82),
      new THREE.MeshBasicMaterial({ map: stationBannerTex("CHARITY & GARAGE DROP", "#991b1b", "#fef9c3") })
    );
    garageBanner.position.set(0, 3.7, -4.72);
    garageBanner.layers.set(NOINK);
    garageGroup.add(garageBanner);
    root.add(garageGroup);

    updateFn = (_t, shot) => {
      const isGarage = shot?.scene_mode === "garage_drop";
      marketGroup.visible = !isGarage;
      garageGroup.visible = isGarage;
    };
  } else if (cm === "airport_lounge") {
    isIndoor = true;
    // 5-star luxury airport VIP restaurant: polished marble floor, mahogany wainscot, panoramic runway glass, warm chandeliers & rebooking counter
    ground.add(quad(V(-10, 0, 10), V(10, 0, 10), V(10, 0, -5.2), V(-10, 0, -5.2), 8, 8), lam("loungeMarble", () => ({ color: "#e5dccb" })));
    // Plush royal burgundy carpet runner down the center
    ground.add(quad(V(-2.6, 0.01, 6.5), V(2.6, 0.01, 6.5), V(2.6, 0.01, -4.6), V(-2.6, 0.01, -4.6), 2, 5), lam("loungeRunner", () => ({ color: "#6d1b32" })));
    // Rich mahogany lower wainscot wall + gold trim rail under panoramic glass
    props.add(boxGeo(V(-9.5, 0, -5.1), V(9.5, 1.15, -4.65)), lam("loungeWood", () => ({ color: "#4a2518" })));
    props.add(boxGeo(V(-9.5, 1.15, -5.05), V(9.5, 1.24, -4.6)), lam("loungeGoldTrim", () => ({ color: "#d4a438" })));
    // Translucent panoramic runway glass + dark steel mullions (no flat opaque cyan wall!)
    const runwayGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(18.5, 4.4),
      new THREE.MeshBasicMaterial({ color: "#93c5fd", transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide })
    );
    runwayGlass.position.set(0, 3.45, -4.85);
    runwayGlass.layers.set(NOINK);
    root.add(runwayGlass);
    for (const mx of [-6.0, -3.0, 0.0, 3.0, 6.0]) {
      props.add(boxGeo(V(mx - 0.1, 1.2, -4.95), V(mx + 0.1, 5.8, -4.72)), ironM);
    }
    props.add(boxGeo(V(-9.5, 5.5, -5.1), V(9.5, 6.0, -4.5)), lam("loungeCeiling", () => ({ color: "#1e1b2e" })));

    // Warm golden pendant chandeliers hanging over the restaurant
    const lampGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.0, 0.95) });
    for (const lx of [-3.4, 0.0, 3.4]) {
      props.add(new THREE.CylinderGeometry(0.025, 0.025, 1.35, 8).translate(lx, 4.85, -2.0), lam(`lampCord_${lx}`, () => ({ color: "#d4a438" })));
      props.add(new THREE.ConeGeometry(0.42, 0.28, 14).translate(lx, 4.18, -2.0), lam(`lampShade_${lx}`, () => ({ color: "#eab308" })));
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), lampGlow);
      bulb.position.set(lx, 4.02, -2.0);
      bulb.layers.set(NOINK);
      root.add(bulb);
    }

    // Flanking luxury dining tables with white tablecloths & glowing table candles
    const linenM = lam("diningLinen", () => ({ color: "#f8fafc" }));
    const goldM = lam("diningGold", () => ({ color: "#eab308" }));
    for (const [tx, tz] of [[3.2, -2.4], [4.6, -0.6]] as const) {
      props.add(new THREE.CylinderGeometry(0.68, 0.72, 0.76, 16).translate(tx, 0.38, tz), linenM);
      props.add(new THREE.CylinderGeometry(0.06, 0.08, 0.24, 8).translate(tx, 0.88, tz), goldM);
      const cFlame = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), lampGlow);
      cFlame.position.set(tx, 1.04, tz);
      cFlame.layers.set(NOINK);
      root.add(cFlame);
    }

    // Prominent Airline Rebooking Counter on left (x = -2.85, z = -1.35) where flyer walks up to reschedule!
    props.add(boxGeo(V(-4.1, 0, -1.95), V(-1.75, 1.02, -1.1)), lam("checkinDesk", () => ({ color: "#1e293b" })));
    props.add(boxGeo(V(-4.15, 1.02, -2.0), V(-1.7, 1.1, -1.05)), goldM);
    props.add(boxGeo(V(-3.35, 1.1, -1.62), V(-2.55, 1.66, -1.5)), ironM);
    const counterSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 0.42),
      new THREE.MeshBasicMaterial({ map: stationBannerTex("REBOOKING COUNTER", "#0f172a", "#fbbf24") })
    );
    counterSign.position.set(-2.92, 0.56, -1.08);
    counterSign.layers.set(NOINK);
    root.add(counterSign);
    const checkinAlert = new THREE.Mesh(
      new THREE.PlaneGeometry(0.72, 0.46),
      new THREE.MeshBasicMaterial({ map: stationBannerTex("ALERT: 300 REBOOKS!", "#dc2626", "#fef08a") })
    );
    checkinAlert.position.set(-2.95, 1.38, -1.48);
    checkinAlert.layers.set(NOINK);
    root.add(checkinAlert);

    // Velvet stanchion posts & departures board
    for (const px of [-1.2, 0.6, 2.4]) {
      props.add(new THREE.CylinderGeometry(0.045, 0.075, 0.9, 8).translate(px, 0.45, -3.1), goldM);
    }
    props.add(boxGeo(V(-1.2, 0.68, -3.12), V(2.4, 0.74, -3.08)), lam("velvetRope", () => ({ color: "#be123c" })));
    const depBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 0.72),
      new THREE.MeshBasicMaterial({ map: stationBannerTex("FLIGHT 101 // REBOOKED", "#0f172a", "#4ade80") })
    );
    depBoard.position.set(2.9, 2.75, -4.55);
    depBoard.layers.set(NOINK);
    root.add(depBoard);

    // Stylized airliner parked outside the runway window
    const runwayJet = addAirlinerModel(root, "#f8fafc", "#2563eb", 1.1);
    runwayJet.root.position.set(2.2, 1.65, -9.5);
    runwayJet.root.rotation.y = -0.35;

    const vipSign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 0.8),
      new THREE.MeshBasicMaterial({ map: stationBannerTex(config.banner_text || "FIRST CLASS VIP LOUNGE", "#1e1b4b", "#fbbf24") })
    );
    vipSign.position.set(0, 4.75, -4.45);
    vipSign.layers.set(NOINK);
    root.add(vipSign);
    updateFn = (t, shot) => {
      const alertOn = shot?.prop_state === "tension_peak" || shot?.id === "s13";
      checkinAlert.visible = alertOn ? Math.sin(t * 14) > -0.35 : false;
    };
  } else if (cm === "paris_plaza") {
    ground.add(quad(V(-24, 0, 14), V(24, 0, 14), V(24, 0, -16), V(-24, 0, -16), 12, 8), floorM);
    addHaussmannBuilding(root, 6.2, 5.2, 2.6, -7.2, 0, -6.2, false, "plaza_haus_l");
    addHaussmannBuilding(root, 6.2, 5.4, 2.6, 7.2, 0, -6.2, false, "plaza_haus_r");
    // Sculpted parabolic open-lattice iron Eiffel Tower rising over Champ de Mars
    const plazaTower = new THREE.Group();
    plazaTower.position.set(0, 0, -13.5);
    addEiffelTower(plazaTower, {
      height: 10.5,
      baseRadius: 2.5,
      mainMat: ironM,
      trimMat: steelM,
    });
    root.add(plazaTower);
    for (const lx of [-3.6, 3.6]) {
      props.add(new THREE.CylinderGeometry(0.05, 0.08, 3.4, 10).translate(lx, 1.7, -3.2), lam("parisLamp", () => ({ color: "#14532d" })));
    }
    if (config.banner_text) {
      const parisPlaque = new THREE.Mesh(
        new THREE.PlaneGeometry(2.1, 0.54),
        new THREE.MeshBasicMaterial({ map: stationBannerTex(config.banner_text, "#1e3a8a", "#fef3c7") })
      );
      parisPlaque.position.set(-3.6, 2.65, -3.08);
      parisPlaque.layers.set(NOINK);
      root.add(parisPlaque);
    }
  } else if (cm === "mall_escalator") {
    isIndoor = true;
    ground.add(quad(V(-8, 0, 8), V(8, 0, 8), V(8, 0, -6), V(-8, 0, -6), 6, 6), lam("mallTile", () => ({ color: "#f8fafc" })));
    props.add(boxGeo(V(-6.5, 0, -4.8), V(6.5, 5.5, -4.6)), steelM);
    // Upper atrium glass balcony railing & warm ceiling strip lights
    props.add(boxGeo(V(-6.2, 2.95, -4.5), V(6.2, 3.12, -3.95)), ironM);
    props.add(boxGeo(V(-6.2, 3.12, -4.35), V(6.2, 3.9, -4.28)), lam("atriumGlass", () => ({ color: "#bae6fd" })));
    const mallSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 0.8),
      new THREE.MeshBasicMaterial({ map: stationBannerTex(config.banner_text || "METRO MALL", "#0f172a", "#38bdf8") })
    );
    mallSign.position.set(0, 4.25, -3.4);
    mallSign.layers.set(NOINK);
    root.add(mallSign);
  } else {
    // Default train_station
    ground.add(quad(V(-24, 0, 14), V(24, 0, 14), V(24, 0, -16), V(-24, 0, -16), 12, 8), floorM);
    props.add(boxGeo(V(-14, 0, -7.2), V(14, 7.2, -5.8), 3), brickM);
    for (const ax of [-8, -2.7, 2.7, 8]) {
      props.add(boxGeo(V(ax - 1.5, 0.2, -5.9), V(ax + 1.5, 4.6, -5.7)), lam("archGlass", () => ({ color: "#6c8cc4" })));
    }
    const bannerMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 1.3),
      new THREE.MeshBasicMaterial({ map: stationBannerTex(config.banner_text), side: THREE.DoubleSide })
    );
    bannerMesh.position.set(0, 3.85, -2.8);
    bannerMesh.layers.set(NOINK);
    root.add(bannerMesh);
    for (const bx of [-2.4, 2.4]) {
      props.add(boxGeo(V(bx - 0.04, 3.85, -2.84), V(bx + 0.04, 6.2, -2.76)), ironM);
    }
    for (const lx of [-3.6, 3.6]) {
      props.add(new THREE.CylinderGeometry(0.055, 0.08, 3.6, 10).translate(lx, 1.8, -2.4), ironM);
    }
    const trolley = new THREE.Mesh(boxGeo(V(-2.4, 0.2, -0.9), V(2.4, 2.2, 0.9)), lam("trolleyCol", () => ({ color: "#d45a46" })));
    trolley.position.set(-10, 0, -4.2);
    trolley.castShadow = true;
    root.add(trolley);
    updateFn = (timeSec) => {
      trolley.position.x = ((timeSec * 2.2 + 12) % 28) - 14;
    };
  }

  ground.build(root, false, true);
  props.build(root, true, true);

  return {
    name: "city_station",
    isIndoor,
    anchors: {
      surface_left: [-1.45, 0, 0.2],
      surface_mid: [0.0, 0, 0.2],
      surface_right: [1.45, 0, 0.2],
      station_mid: [0.0, 0, 0.2],
    },
    thermalTargets: [],
    cutawayPanels: [],
    update: updateFn,
  };
}

// ==================== 6. OCEAN VESSEL ====================
export function buildOceanVessel(root: THREE.Object3D, config: WorldConfig): BuiltWorld {
  const defaultOceanGroup = new THREE.Group();
  root.add(defaultOceanGroup);
  const props = new Batch();
  const thermalTargets: THREE.Mesh[] = [];
  const cutawayPanels: CutawayPanel[] = [];

  const oceanM = lam("oceanMat", () => ({ map: oceanWavesHD() }));
  const deckM = lam("shipDeck", () => ({ map: woodFloorHD() }));
  const hullM = lam("shipHull", () => ({ color: "#3d495e" }));
  const cabinM = lam("shipCabin", () => ({ color: "#f2eadc" }));
  const redM = lam("lighthouseRed", () => ({ color: "#cc453b" }));

  const om = config.ocean_mode ?? "ship_deck";
  const baseOceanY = om === "dam_reservoir" ? -0.1 : -1.6;
  const oceanMesh = new THREE.Mesh(quad(V(-60, 0, 40), V(60, 0, 40), V(60, 0, -60), V(-60, 0, -60), 12, 12), oceanM);
  oceanMesh.position.y = baseOceanY;
  oceanMesh.receiveShadow = true;
  defaultOceanGroup.add(oceanMesh);

  let scoutPlane: THREE.Group | null = null;
  let scoutProp: THREE.Mesh | null = null;
  let damCatwalkGroup: THREE.Group | null = null;
  let extraAnchors: Record<string, V3> = {};

  if (om === "dam_reservoir") {
    // Sweeping concrete dam wall + lush hills + deep vertical spillway shaft below y=0 + actor-only full-span observation catwalk
    const damWall = lam("damConcrete", () => ({ color: "#cbd5e1" }));
    props.add(boxGeo(V(-18, -10, -7.5), V(18, 2.2, -5.2)), damWall);
    props.add(new THREE.ConeGeometry(12, 9, 6).translate(-14, 2.5, -18), lam("hillL", () => ({ color: "#3f7d4e" })));
    props.add(new THREE.ConeGeometry(14, 11, 6).translate(15, 3.0, -20), lam("hillR", () => ({ color: "#356e43" })));
    // Deep concrete shaft rings below y = 0 for vertical_dive
    props.add(new THREE.CylinderGeometry(0.95, 0.82, 8.8, 18, 1, true).translate(0, -4.5, -0.6), lam("damShaftWall", () => ({ color: "#334155", side: THREE.DoubleSide })));
    if (config.banner_text) {
      const damSign = new THREE.Mesh(
        new THREE.PlaneGeometry(3.4, 0.72),
        new THREE.MeshBasicMaterial({ map: stationBannerTex(config.banner_text, "#0f2744", "#e0f2fe") })
      );
      damSign.position.set(0, 1.45, -5.12);
      damSign.layers.set(NOINK);
      defaultOceanGroup.add(damSign);
    }
    // Actor-only foreground concrete observation walkway with lowered railing (y=0.52) so it never slices ships or actors!
    damCatwalkGroup = new THREE.Group();
    const walkDeck = new THREE.Mesh(boxGeo(V(-4.4, -0.32, 0.55), V(2.9, -0.04, 2.05)), damWall);
    const walkRail = new THREE.Mesh(boxGeo(V(-4.35, 0.44, 0.58), V(2.85, 0.52, 0.66)), hullM);
    damCatwalkGroup.add(walkDeck, walkRail);
    for (const px of [-4.2, -2.1, 0.0, 2.1, 2.8]) {
      const post = new THREE.Mesh(boxGeo(V(px - 0.05, -0.04, 0.58), V(px + 0.05, 0.52, 0.66)), hullM);
      damCatwalkGroup.add(post);
    }
    defaultOceanGroup.add(damCatwalkGroup);
    extraAnchors = {
      surface_left: [-2.6, -0.04, 1.05],
      surface_mid: [-1.1, -0.04, 1.05],
      deck_mid: [-0.65, -0.04, 1.05],
      surface_right: [1.85, -0.04, 1.05],
      cutaway_center: [0.0, -2.5, -0.5],
    };
  } else if (om === "island_cove") {
    // Jagged green cliffs + circling scout monoplane (wooden pier/plank removed — all crew conversations happen on the warship deck!)
    props.add(new THREE.ConeGeometry(8, 12, 5).translate(-12, 4, -18), lam("coveCliffL", () => ({ color: "#2d5a3b" })));
    props.add(new THREE.ConeGeometry(9, 14, 5).translate(13, 5, -22), lam("coveCliffR", () => ({ color: "#264d32" })));
    extraAnchors = {
      surface_left: [-0.82, 0.86, -0.96],
      surface_mid: [0.05, 0.86, -0.96],
      deck_mid: [0.05, 0.86, -0.96],
      surface_right: [0.88, 0.86, -0.96],
      cockpit_seat: [1.45, 0.0, 0.3],
      sub_station: [1.65, 0.0, 0.3],
    };
    const builtScout = addPropPlane(defaultOceanGroup, "#475569", "#ef4444", 1.15);
    scoutPlane = builtScout.root;
    scoutProp = builtScout.prop;
    scoutPlane.position.set(0, 6.2, -8.5);
  } else if (om === "open_convoy") {
    // Clean Atlantic horizon + full fleet of 6 zebra-striped dazzle convoy warships sailing in formation!
    const convoySpecs: Array<[number, number, number, number]> = [
      [-4.6, -5.2, 0.86, 0.08],
      [4.8, -5.8, 0.84, -0.06],
      [-7.8, -10.2, 0.76, 0.12],
      [0.8, -11.4, 0.78, -0.04],
      [8.0, -10.8, 0.75, -0.10],
      [-2.8, -15.2, 0.70, 0.05],
    ];
    for (const [cx, cz, sc, ry] of convoySpecs) {
      const convoy = buildWarshipModel(defaultOceanGroup, { style: "dazzle_dreadnought", scale: sc });
      convoy.setDazzleActive(true);
      if (convoy.torpedoGroup) convoy.torpedoGroup.visible = false;
      convoy.root.position.set(cx, -1.6, cz);
      convoy.root.rotation.y = ry;
    }
    extraAnchors = {
      surface_left: [-0.82, 0.86, -0.96],
      surface_mid: [0.05, 0.86, -0.96],
      deck_mid: [0.05, 0.86, -0.96],
      surface_right: [0.88, 0.86, -0.96],
      cockpit_seat: [1.45, 0.0, 0.3],
      sub_station: [1.65, 0.0, 0.3],
    };
  } else {
    // Default ship_deck
    props.add(boxGeo(V(-5.5, -0.25, -2.4), V(5.5, 0.0, 2.2), 2), deckM);
    props.add(boxGeo(V(-5.6, 0.0, -2.45), V(5.6, 0.85, -2.25)), hullM);
    props.add(boxGeo(V(-4.8, 0.0, -2.2), V(-2.0, 2.4, -0.4)), cabinM);
    props.add(boxGeo(V(-5.4, -2.2, -2.3), V(5.4, -0.25, -1.9)), hullM);
    if (config.hull_cutaway) {
      const hullFront = new THREE.Mesh(boxGeo(V(-5.2, -2.1, 1.85), V(5.2, -0.2, 2.15)), hullM);
      defaultOceanGroup.add(hullFront);
      cutawayPanels.push({
        mesh: hullFront,
        closedPos: new THREE.Vector3(0, 0, 0),
        openOffset: new THREE.Vector3(0, -2.6, 0.6),
      });
    }
    props.add(new THREE.CylinderGeometry(0.9, 1.3, 8.5, 14).translate(11, 2.5, -18), cabinM);
    props.add(new THREE.CylinderGeometry(1.05, 1.15, 2.2, 14).translate(11, 4.2, -18), redM);
  }

  props.build(defaultOceanGroup, true, true);

  // ---- REUSABLE SUB-SCENE A: AERIAL RECON COCKPIT / SKY (scene_mode="plane_sky") ----
  const oceanPlaneSkyGroup = new THREE.Group();
  oceanPlaneSkyGroup.visible = false;
  const skyPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 28),
    new THREE.MeshBasicMaterial({ color: "#38bdf8", side: THREE.DoubleSide })
  );
  skyPanel.position.set(0, 4.0, -14);
  skyPanel.layers.set(NOINK);
  oceanPlaneSkyGroup.add(skyPanel);
  const seaBelow = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 22),
    new THREE.MeshBasicMaterial({ color: "#0369a1", side: THREE.DoubleSide })
  );
  seaBelow.rotation.x = -Math.PI / 2;
  seaBelow.position.set(0, -2.8, -6);
  seaBelow.layers.set(NOINK);
  oceanPlaneSkyGroup.add(seaBelow);
  // Tiny deceptive palm-island silhouette far below on the sea (with palm canopy tufts!)
  const tinyIsle = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.35, 0.38, 10), lam("tinyIsle", () => ({ color: "#15803d" })));
  tinyIsle.position.set(-0.6, -2.55, -4.5);
  const tinyPalmMat = lam("tinyPalm", () => ({ color: "#16a34a" }));
  for (const [px, pz, r] of [[-0.95, -4.3, 0.42], [-0.45, -4.65, 0.48], [-0.15, -4.25, 0.38]] as const) {
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 7), tinyPalmMat);
    tuft.position.set(px, -2.22, pz);
    oceanPlaneSkyGroup.add(tuft);
  }
  oceanPlaneSkyGroup.add(tinyIsle);
  // Open-cockpit scout plane fuselage, curved canopy frame & nose cowling framing the pilot watching down!
  const cockpitSill = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.52, 1.55), lam("reconCockpit", () => ({ color: "#334155" })));
  cockpitSill.position.set(1.2, 0.26, 0.3);
  const cockpitDash = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 1.35), lam("reconDash", () => ({ color: "#1e293b" })));
  cockpitDash.position.set(0.35, 0.68, 0.3);
  const canopyArch = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.06, 8, 16, Math.PI), lam("reconCanopy", () => ({ color: "#475569" })));
  canopyArch.position.set(1.45, 0.92, 0.3);
  const reconWing = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.14, 1.3), lam("reconWing", () => ({ color: "#64748b" })));
  reconWing.position.set(1.2, 0.15, -1.6);
  const reconRoundel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 0.16, 16),
    new THREE.MeshBasicMaterial({ color: "#dc2626" })
  );
  reconRoundel.position.set(-1.3, 0.16, -1.6);
  reconRoundel.layers.set(NOINK);
  oceanPlaneSkyGroup.add(cockpitSill, cockpitDash, canopyArch, reconWing, reconRoundel);
  const skyClouds: THREE.Group[] = [];
  const skyCloudM = lam("oceanSkyCloud", () => ({ color: "#ffffff" }));
  for (let ci = 0; ci < 5; ci++) {
    const cg = new THREE.Group();
    cg.position.set(-5 + ci * 2.6, 1.2 + (ci % 3) * 1.1, -5.0 - (ci % 2) * 2.2);
    for (const [ox, oy, r] of [[0, 0, 0.65], [-0.5, -0.1, 0.46], [0.52, -0.08, 0.48]] as const) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), skyCloudM);
      p.position.set(ox, oy, 0);
      cg.add(p);
    }
    oceanPlaneSkyGroup.add(cg);
    skyClouds.push(cg);
  }
  const reconDrone = addPropPlane(oceanPlaneSkyGroup, "#475569", "#ef4444", 0.95);
  reconDrone.root.position.set(-1.4, 2.35, -3.4);
  root.add(oceanPlaneSkyGroup);

  // ---- REUSABLE SUB-SCENE B: U-BOAT SUBMARINE PERISCOPE INTERIOR (scene_mode="submarine_periscope") ----
  const subPeriscopeGroup = new THREE.Group();
  subPeriscopeGroup.visible = false;
  const subSteel = lam("subSteel", () => ({ color: "#27343c" }));
  const subBrass = lam("subBrass", () => ({ color: "#d4a438" }));
  const subFloor = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.16, 8.2), lam("subFloor", () => ({ color: "#1e293b" })));
  subFloor.position.set(0.8, -0.08, 0.2);
  subFloor.receiveShadow = true;
  const subTube = new THREE.Mesh(
    new THREE.CylinderGeometry(3.4, 3.4, 8.5, 20, 1, true, -Math.PI * 0.5, Math.PI).rotateX(-Math.PI / 2),
    lam("subWall", () => ({ color: "#2d3b43", side: THREE.DoubleSide }))
  );
  subTube.position.set(0.8, 0.0, -0.2);
  const subBulkhead = new THREE.Mesh(new THREE.CircleGeometry(3.38, 20, 0, Math.PI), subSteel);
  subBulkhead.position.set(0.8, 0.0, -4.0);
  subPeriscopeGroup.add(subFloor, subTube, subBulkhead);
  for (let rz = -3.4; rz <= 2.2; rz += 1.4) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(3.28, 0.11, 8, 22, Math.PI), subSteel);
    rib.position.set(0.8, 0.0, rz);
    subPeriscopeGroup.add(rib);
  }
  // Brass periscope column + twin handles + eyepiece directly beside uboat actor (surface_right x=1.8)
  const periGroup = new THREE.Group();
  periGroup.position.set(1.15, 0, -0.25);
  const periTube = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.6, 14), subBrass);
  periTube.position.y = 1.8;
  const periBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.28), subSteel);
  periBox.position.set(0, 1.55, 0.1);
  const handleL = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.36, 8).rotateZ(Math.PI / 2), subBrass);
  handleL.position.set(-0.24, 1.48, 0.16);
  const handleR = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.36, 8).rotateZ(Math.PI / 2), subBrass);
  handleR.position.set(0.24, 1.48, 0.16);
  periGroup.add(periTube, periBox, handleL, handleR);
  subPeriscopeGroup.add(periGroup);
  // Pressure gauges & red submarine tactical lamp
  for (const gx of [-0.4, 0.2, 2.2, 2.8]) {
    const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 14).rotateX(Math.PI / 2), subBrass);
    gauge.position.set(gx, 1.95, -3.88);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.15, 12), new THREE.MeshBasicMaterial({ color: "#ecfccb" }));
    face.position.set(gx, 1.95, -3.83);
    face.layers.set(NOINK);
    subPeriscopeGroup.add(gauge, face);
  }
  const subRedLamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 10, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.32, 0.22) })
  );
  subRedLamp.position.set(0.8, 3.05, -1.2);
  subRedLamp.layers.set(NOINK);
  subPeriscopeGroup.add(subRedLamp);
  root.add(subPeriscopeGroup);

  return {
    name: "ocean_vessel",
    isIndoor: false,
    anchors: {
      surface_left: [-1.1, 0, 0.3],
      surface_mid: [0.3, 0, 0.3],
      surface_right: [1.8, 0, 0.3],
      deck_mid: [0.3, 0, 0.3],
      hull_mid: [0.0, -2.0, 0.0],
      ...extraAnchors,
    },
    thermalTargets,
    cutawayPanels,
    update: (timeSec, shot, shotProg = 0) => {
      const sm = shot?.scene_mode ?? "default";
      defaultOceanGroup.visible = sm === "default";
      oceanPlaneSkyGroup.visible = sm === "plane_sky";
      subPeriscopeGroup.visible = sm === "submarine_periscope";

      if (sm === "plane_sky") {
        skyClouds.forEach((c, idx) => {
          c.position.x = -(((timeSec * 3.8 + idx * 2.6) % 15) - 7.5);
        });
        reconDrone.root.position.set(-1.6 + shotProg * 1.4, 2.25 + Math.sin(timeSec * 2.6) * 0.12, -3.4);
        reconDrone.root.rotation.z = 0.08 + Math.sin(timeSec * 1.8) * 0.07;
        reconDrone.prop.rotation.x = timeSec * 28;
      } else if (sm === "submarine_periscope") {
        periGroup.rotation.y = Math.sin(timeSec * 1.8) * 0.45;
        subPeriscopeGroup.rotation.z = Math.sin(timeSec * 1.4) * 0.025;
      } else {
        let levelOffset = 0;
        if (om === "dam_reservoir" && shot) {
          const isDry = shot.id === "s11" || (shot.prop_state === "action_build" && shot.id !== "s12");
          const isRising = shot.id === "s12";
          if (isDry) levelOffset = -0.68;
          else if (isRising) levelOffset = -0.58 + shotProg * 0.58;
        }
        oceanMesh.position.y = baseOceanY + levelOffset + Math.sin(timeSec * 1.8) * (om === "dam_reservoir" ? 0.06 : 0.14);
        if (oceanM.map) oceanM.map.offset.x = (timeSec * 0.04) % 1;
        if (scoutPlane) scoutPlane.position.x = Math.sin(timeSec * 1.2) * 8.5;
        if (scoutProp) scoutProp.rotation.x = timeSec * 24;
        if (damCatwalkGroup && shot) {
          damCatwalkGroup.visible = (shot.actors || []).some((a) => a.visible !== false);
        }
      }
    },
  };
}
