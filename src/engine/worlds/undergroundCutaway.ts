// World 1: underground_cutaway (Flagship Split-Level Viral World)
// Supports underground_mode:
//   - "tunnel_vault" / "vault_tunnel" / "hidden_bunker" / "brick_chute" (Prison/Vault tunnel)
//   - "turf_shop_bank" (Fake Grass Shop storefront left + City Bank columns right -> earth tunnel to vault)
//   - "factory_rooftop" (Sunny fake suburb roof lawn above + steel truss divider -> WW2 bomber factory below!)
import * as THREE from "three";
import { Batch, V, boxGeo, lam, quad } from "../sets/build";
import { facadeHD, sidewalkHD, woodFloorHD } from "../sets/paint";
import { concreteBlockHD, darkEarthTunnelHD, earthStrataHD, stationBannerTex, steelPlateHD } from "./textures";
import { NOINK } from "../post/ink";
import type { WorldConfig } from "../../schema/episode.schema";
import type { BuiltWorld, CutawayPanel, V3 } from "./types";

export function buildUndergroundCutaway(root: THREE.Object3D, config: WorldConfig): BuiltWorld {
  const staticBatch = new Batch();
  const shellBatch = new Batch();
  const thermalTargets: THREE.Mesh[] = [];
  const cutawayPanels: CutawayPanel[] = [];

  const strataM = lam("earthStrata", () => ({ map: earthStrataHD() }));
  const tunnelEarthM = lam("tunnelRawEarth", () => ({ map: darkEarthTunnelHD() }));
  const concreteM = lam("prisonConcrete", () => ({ map: concreteBlockHD() }));
  const sidewalkM = lam("cutSidewalk", () => ({ map: sidewalkHD() }));
  const woodM = lam("tunnelTimber", () => ({ map: woodFloorHD("timberTex", ["#8a5933", "#7a4d2b", "#96633b"]) }));
  const dirtFloorM = lam("tunnelDirtFloor", () => ({ color: "#694430" }));
  const ironM = lam("cutIron", () => ({ color: "#3b4252" }));
  const goldM = lam("vaultGold", () => ({ color: "#e3b549" }));
  const steelM = lam("vaultSteel", () => ({ map: steelPlateHD() }));
  const dirtM = lam("dirtMound", () => ({ color: "#7d4f34" }));
  const grassM = lam("suburbGrass", () => ({ color: "#5cb848" }));
  const whiteM = lam("picketWhite", () => ({ color: "#f6f5f0" }));
  const silverM = lam("bomberSilver", () => ({ color: "#b8c4d4" }));

  const mode = config.underground_mode;
  let vaultLootGroup: THREE.Group | null = null;

  if (mode === "factory_rooftop") {
    // ---- UPPER SURFACE: Sunny Fake Suburb Roof Lawn + Houses + Picket Fence ----
    shellBatch.add(quad(V(-14, 0, 3.2), V(14, 0, 3.2), V(14, 0, -5.5), V(-14, 0, -5.5), 7, 2.2), grassM);
    // Painted dark gray "suburban road" stripe across back lawn
    shellBatch.add(quad(V(-12, 0.015, -2.1), V(12, 0.015, -2.1), V(12, 0.015, -3.1), V(-12, 0.015, -3.1), 4, 1), lam("fakeRoad", () => ({ color: "#4e5663" })));
    // White picket fence
    staticBatch.add(boxGeo(V(-7.5, 0.35, -3.3), V(7.5, 0.44, -3.22)), whiteM);
    for (let fx = -7.2; fx <= 7.2; fx += 0.45) {
      staticBatch.add(boxGeo(V(fx - 0.06, 0, -3.32), V(fx + 0.06, 0.72, -3.2)), whiteM);
    }
    // Stylized pastel miniature clapboard decoy houses & wooden trees
    const houseSpec: [number, string, string][] = [
      [-5.0, "#f2b880", "#b84b3e"],
      [-2.1, "#98c9e8", "#48596e"],
      [2.4, "#f5dc82", "#9e533e"],
      [5.2, "#c8b8eb", "#4c4666"],
    ];
    for (const [hx, bodyCol, roofCol] of houseSpec) {
      staticBatch.add(boxGeo(V(hx - 0.9, 0, -4.9), V(hx + 0.9, 1.45, -3.55)), lam(`hB_${hx}`, () => ({ color: bodyCol })));
      staticBatch.add(new THREE.ConeGeometry(1.35, 0.85, 4).rotateY(Math.PI / 4).translate(hx, 1.88, -4.22), lam(`hR_${hx}`, () => ({ color: roofCol })));
    }
    // Parked decoy stylized car on fake road
    staticBatch.add(boxGeo(V(-0.7, 0.08, -2.85), V(0.7, 0.62, -2.35)), lam("decoyCar", () => ({ color: "#d6453a" })));

    // ---- MIDDLE CORRUGATED STEEL ROOF TRUSS DIVIDER (y = 0 .. -1.45, NO dirt!) ----
    staticBatch.add(boxGeo(V(-14, -1.45, -6.0), V(14, -0.02, 0.95), 2.5), steelM);
    staticBatch.add(boxGeo(V(-14, -5.8, -6.0), V(-4.35, -1.45, 0.95), 2.5), concreteM);
    staticBatch.add(boxGeo(V(3.85, -5.8, -6.0), V(14, -1.45, 0.95), 2.5), concreteM);
    staticBatch.add(boxGeo(V(-14, -5.8, -6.0), V(14, -4.18, 1.1), 2.5), concreteM);

    // Steel truss cutaway slice panel
    const slicePanel = new THREE.Mesh(
      boxGeo(V(-4.35, -4.2, 0.88), V(3.85, -1.42, 1.08), 2.5),
      lam("trussSliceMat", () => ({ map: steelPlateHD() }))
    );
    slicePanel.receiveShadow = true;
    root.add(slicePanel);
    cutawayPanels.push({
      mesh: slicePanel,
      closedPos: new THREE.Vector3(0, 0, 0),
      openOffset: new THREE.Vector3(0, -3.4, 0.25),
    });

    // ---- LOWER LEVEL: Sprawling WW2 Aircraft Factory Floor ----
    staticBatch.add(quad(V(-4.4, -4.2, -2.1), V(3.9, -4.2, -2.1), V(3.9, -1.45, -2.1), V(-4.4, -1.45, -2.1), 4, 2), concreteM);
    shellBatch.add(quad(V(-4.4, -4.17, 1.0), V(3.9, -4.17, 1.0), V(3.9, -4.17, -2.1), V(-4.4, -4.17, -2.1), 4, 2), steelM);
    // Steel girders + overhead factory lamps + bomber wing fuselage jigs
    for (const gx of [-3.4, -1.1, 1.2, 3.2]) {
      staticBatch.add(boxGeo(V(gx - 0.1, -4.18, -1.96), V(gx + 0.1, -1.45, -1.72)), ironM);
      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.12, 0.25),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.9, 1.25) })
      );
      lamp.position.set(gx, -1.62, -0.6);
      lamp.layers.set(NOINK);
      root.add(lamp);
    }
    // Silver WW2 bomber wing & fuselage on assembly jig
    staticBatch.add(boxGeo(V(-2.4, -3.65, -1.45), V(2.4, -3.45, -0.85)), silverM);
    staticBatch.add(new THREE.CylinderGeometry(0.42, 0.36, 2.2, 14).rotateX(Math.PI / 2).translate(0, -3.35, -1.0), silverM);
    staticBatch.add(boxGeo(V(-1.6, -4.17, -1.2), V(-1.42, -3.65, -0.95)), lam("jigYel", () => ({ color: "#e8b438" })));
    staticBatch.add(boxGeo(V(1.42, -4.17, -1.2), V(1.6, -3.65, -0.95)), lam("jigYel2", () => ({ color: "#e8b438" })));
  } else if (mode === "turf_shop_bank") {
    // ---- UPPER SURFACE: Left = "TURF & SOD SHOP" storefront, Right = Grand Stone "CITY BANK" ----
    shellBatch.add(quad(V(-14, 0, 3.2), V(14, 0, 3.2), V(14, 0, -5.5), V(-14, 0, -5.5), 7, 2.2), sidewalkM);
    // Left Half: Green Turf & Sod Storefront (NO prison bars!)
    staticBatch.add(boxGeo(V(-7.6, 0, -5.4), V(-0.3, 4.4, -3.4), 2), lam("turfBrick", () => ({ color: "#b85f42" })));
    const shopSign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 0.95),
      new THREE.MeshBasicMaterial({ map: stationBannerTex(config.banner_text || "TURF & SOD SHOP", "#14532d", "#dcfce7") })
    );
    shopSign.position.set(-3.9, 3.3, -3.34);
    shopSign.layers.set(NOINK);
    root.add(shopSign);
    for (let rx = -4.8; rx <= -2.2; rx += 0.55) {
      staticBatch.add(new THREE.CylinderGeometry(0.2, 0.2, 0.72, 10).rotateX(Math.PI / 2).translate(rx, 0.2, -2.55), grassM);
    }
    // Right Half: Grand Stone City Bank with classical columns
    staticBatch.add(boxGeo(V(0.2, 0, -5.4), V(7.8, 5.2, -3.4), 2), lam("bankStone", () => ({ color: "#dfd5c0" })));
    for (const cx of [1.1, 2.6, 4.1, 5.6]) {
      staticBatch.add(new THREE.CylinderGeometry(0.22, 0.26, 3.6, 12).translate(cx, 1.8, -3.22), lam("colCream", () => ({ color: "#f5efe0" })));
    }
    const bankSign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 0.95),
      new THREE.MeshBasicMaterial({ map: stationBannerTex("CITY CENTRAL BANK", "#1e293b", "#fde047") })
    );
    bankSign.position.set(3.8, 4.35, -3.32);
    bankSign.layers.set(NOINK);
    root.add(bankSign);

    // ---- EARTH STRATA & RAW EXCAVATED TUNNEL TO GOLD BANK VAULT ----
    staticBatch.add(boxGeo(V(-14, -1.75, -6.0), V(14, -0.02, 0.95), 3.0), strataM);
    staticBatch.add(boxGeo(V(-14, -5.8, -6.0), V(-4.35, -1.75, 0.95), 3.0), strataM);
    staticBatch.add(boxGeo(V(3.85, -5.8, -6.0), V(14, -1.75, 0.95), 3.0), strataM);
    staticBatch.add(boxGeo(V(-14, -5.8, -6.0), V(14, -4.18, 1.1), 3.0), strataM);
    const slicePanel = new THREE.Mesh(boxGeo(V(-4.35, -4.2, 0.88), V(3.85, -1.72, 1.08), 3.0), strataM);
    root.add(slicePanel);
    cutawayPanels.push({ mesh: slicePanel, closedPos: new THREE.Vector3(0, 0, 0), openOffset: new THREE.Vector3(0, -3.4, 0.25) });

    staticBatch.add(quad(V(-4.4, -4.2, -2.1), V(3.9, -4.2, -2.1), V(3.9, -1.7, -2.1), V(-4.4, -1.7, -2.1), 3.5, 1.4), tunnelEarthM);
    shellBatch.add(quad(V(-4.4, -4.17, 1.0), V(3.9, -4.17, 1.0), V(3.9, -4.17, -2.1), V(-4.4, -4.17, -2.1), 4, 1.6), dirtFloorM);
    for (const tx of [-3.5, -1.75, 0.0, 1.75]) {
      staticBatch.add(boxGeo(V(tx - 0.11, -4.18, -1.96), V(tx + 0.11, -1.75, -1.74)), woodM);
      staticBatch.add(boxGeo(V(tx - 0.11, -1.92, -1.98), V(tx + 0.11, -1.75, 0.8)), woodM);
      const tBulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 8, 8),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 2.0, 0.9) })
      );
      tBulb.position.set(tx, -1.98, -0.55);
      tBulb.layers.set(NOINK);
      root.add(tBulb);
    }
    // Reinforced steel Bank Vault chamber on the right end + dynamic gold bars (emptied on twist_reveal / mechanism_closeup!)
    staticBatch.add(quad(V(1.9, -4.16, 0.95), V(3.9, -4.16, 0.95), V(3.9, -4.16, -2.05), V(1.9, -4.16, -2.05), 2, 2), steelM);
    staticBatch.add(quad(V(1.9, -4.16, -2.05), V(3.9, -4.16, -2.05), V(3.9, -1.72, -2.05), V(1.9, -1.72, -2.05), 2, 2), steelM);
    vaultLootGroup = new THREE.Group();
    for (let gi = 0; gi < 4; gi++) {
      vaultLootGroup.add(new THREE.Mesh(boxGeo(V(2.15 + gi * 0.34, -4.16, -1.1), V(2.43 + gi * 0.34, -3.96, -0.68)), goldM));
    }
    root.add(vaultLootGroup);
    const vaultDoor = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.24, 24).rotateX(Math.PI / 2), goldM);
    vaultDoor.position.set(3.15, -3.0, -1.58);
    vaultDoor.castShadow = true;
    root.add(vaultDoor);
    thermalTargets.push(vaultDoor);
  } else {
    // ---- DEFAULT PRISON / VAULT TUNNEL ----
    shellBatch.add(quad(V(-14, 0, 3.2), V(14, 0, 3.2), V(14, 0, -5.5), V(-14, 0, -5.5), 7, 2.2), sidewalkM);
    staticBatch.add(boxGeo(V(-8.5, 0, -5.4), V(8.5, 6.2, -3.4), 2.5), concreteM);
    staticBatch.add(boxGeo(V(-8.8, 6.1, -5.6), V(8.8, 6.65, -3.2), 2), lam("roofCap", () => ({ color: "#768092" })));
    staticBatch.add(boxGeo(V(-7.8, 6.5, -5.0), V(-5.2, 9.2, -3.5), 2), concreteM);
    staticBatch.add(boxGeo(V(-8.1, 9.1, -5.2), V(-4.9, 9.6, -3.3), 2), ironM);

    for (const wx of [-5.2, -2.6, 0.0, 2.6, 5.2]) {
      staticBatch.add(boxGeo(V(wx - 0.65, 2.1, -3.44), V(wx + 0.65, 3.55, -3.32)), lam("winDark", () => ({ color: "#2d3b54" })));
      staticBatch.add(boxGeo(V(wx - 0.72, 2.0, -3.42), V(wx + 0.72, 2.12, -3.28)), lam("winSill", () => ({ color: "#cfd6e0" })));
      for (let b = -2; b <= 2; b++) {
        staticBatch.add(boxGeo(V(wx + b * 0.24 - 0.03, 2.1, -3.34), V(wx + b * 0.24 + 0.03, 3.55, -3.28)), ironM);
      }
    }
    staticBatch.add(boxGeo(V(1.75, 0, -3.45), V(3.55, 2.8, -3.3)), lam("gateRecess", () => ({ color: "#2b3242" })));
    for (let gx = 1.9; gx <= 3.4; gx += 0.25) {
      staticBatch.add(boxGeo(V(gx - 0.035, 0, -3.32), V(gx + 0.035, 2.8, -3.24)), ironM);
    }
    for (const lx of [-4.2, 4.4]) {
      staticBatch.add(new THREE.CylinderGeometry(0.055, 0.085, 3.4, 10).translate(lx, 1.7, -2.4), ironM);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.85, 1.15) }));
      globe.position.set(lx, 3.52, -2.4);
      globe.layers.set(NOINK);
      root.add(globe);
    }
    const bgFac = lam("bgCityFac", () => ({ map: facadeHD("bgCity", 10, 9, "#d9b996", "#45688f") }));
    staticBatch.add(quad(V(-18, 0, -14), V(18, 0, -14), V(18, 11, -14), V(-18, 11, -14), 3, 1), bgFac);
    staticBatch.add(new THREE.ConeGeometry(0.52, 0.36, 12).translate(-2.05, 0.18, -0.35), dirtM);
    staticBatch.add(boxGeo(V(-1.75, 0.0, -0.35), V(-0.9, 0.07, 0.45)), woodM);

    staticBatch.add(boxGeo(V(-14, -1.75, -6.0), V(14, -0.02, 0.95), 3.0), strataM);
    staticBatch.add(boxGeo(V(-14, -5.8, -6.0), V(-4.35, -1.75, 0.95), 3.0), strataM);
    staticBatch.add(boxGeo(V(3.85, -5.8, -6.0), V(14, -1.75, 0.95), 3.0), strataM);
    staticBatch.add(boxGeo(V(-14, -5.8, -6.0), V(14, -4.18, 1.1), 3.0), strataM);
    const slicePanel = new THREE.Mesh(
      boxGeo(V(-4.35, -4.2, 0.88), V(3.85, -1.72, 1.08), 3.0),
      lam("earthSliceMat", () => ({ map: earthStrataHD() }))
    );
    slicePanel.castShadow = false;
    slicePanel.receiveShadow = true;
    root.add(slicePanel);
    cutawayPanels.push({
      mesh: slicePanel,
      closedPos: new THREE.Vector3(0, 0, 0),
      openOffset: new THREE.Vector3(0, -3.4, 0.25),
    });

    staticBatch.add(quad(V(-4.4, -4.2, -2.1), V(3.9, -4.2, -2.1), V(3.9, -1.7, -2.1), V(-4.4, -1.7, -2.1), 3.5, 1.4), tunnelEarthM);
    staticBatch.add(quad(V(-4.38, -4.2, 0.95), V(-4.38, -4.2, -2.1), V(-4.38, -1.7, -2.1), V(-4.38, -1.7, 0.95), 1.5, 1.2), tunnelEarthM);
    staticBatch.add(quad(V(3.88, -4.2, -2.1), V(3.88, -4.2, 0.95), V(3.88, -1.7, 0.95), V(3.88, -1.7, -2.1), 1.5, 1.2), tunnelEarthM);
    shellBatch.add(quad(V(-4.4, -4.17, 1.0), V(3.9, -4.17, 1.0), V(3.9, -4.17, -2.1), V(-4.4, -4.17, -2.1), 4, 1.6), dirtFloorM);

    for (const tx of [-3.5, -1.75, 0.0, 1.75]) {
      staticBatch.add(boxGeo(V(tx - 0.11, -4.18, -1.96), V(tx + 0.11, -1.75, -1.74)), woodM);
      staticBatch.add(boxGeo(V(tx - 0.11, -1.92, -1.98), V(tx + 0.11, -1.75, 0.8)), woodM);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.8, 0.85) }));
      bulb.position.set(tx, -2.02, -0.5);
      bulb.layers.set(NOINK);
      root.add(bulb);
    }
    for (let ly = -3.9; ly <= -0.1; ly += 0.36) {
      staticBatch.add(boxGeo(V(-3.4, ly, -1.65), V(-2.75, ly + 0.06, -1.58)), woodM);
    }
    staticBatch.add(boxGeo(V(-3.44, -4.15, -1.66), V(-3.36, -0.05, -1.56)), woodM);
    staticBatch.add(boxGeo(V(-2.82, -4.15, -1.66), V(-2.74, -0.05, -1.56)), woodM);

    if (mode === "hidden_bunker") {
      staticBatch.add(boxGeo(V(1.6, -4.17, -1.8), V(3.5, -3.35, -0.7)), woodM);
      staticBatch.add(boxGeo(V(2.8, -4.17, -1.9), V(3.7, -2.7, -1.3)), ironM);
    } else {
      const vaultFrame = new THREE.Mesh(boxGeo(V(2.45, -4.17, -2.02), V(3.85, -1.8, -1.68)), steelM);
      vaultFrame.castShadow = true;
      vaultFrame.receiveShadow = true;
      root.add(vaultFrame);
      thermalTargets.push(vaultFrame);
      const doorDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.24, 24).rotateX(Math.PI / 2), goldM);
      doorDisc.position.set(3.15, -3.0, -1.58);
      doorDisc.castShadow = true;
      root.add(doorDisc);
      thermalTargets.push(doorDisc);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.048, 8, 18), ironM);
      wheel.position.set(3.15, -3.0, -1.42);
      root.add(wheel);
      staticBatch.add(boxGeo(V(1.25, -4.17, -1.82), V(1.98, -3.52, -1.12)), woodM);
      staticBatch.add(new THREE.DodecahedronGeometry(0.32, 0).translate(0.75, -3.96, -1.45), lam("tunnelRock", () => ({ color: "#6b615d" })));
    }
    staticBatch.add(new THREE.ConeGeometry(0.58, 0.42, 12).translate(-1.2, -3.96, -1.45), dirtM);
    staticBatch.add(new THREE.ConeGeometry(0.42, 0.30, 10).translate(-2.45, -4.02, -1.5), dirtM);
  }

  shellBatch.build(root, false, true);
  staticBatch.build(root, true, true);

  const anchors: Record<string, V3> = {
    surface_left: [-1.15, 0, 0.25],
    surface_mid: [0.0, 0, 0.25],
    surface_right: [1.15, 0, 0.25],
    surface_gate: [2.55, 0, 0.35],
    tunnel_left: [-2.2, -4.16, -0.35],
    tunnel_mid: [-0.35, -4.16, -0.35],
    tunnel_right: [1.45, -4.16, -0.35],
    vault_front: [2.15, -4.16, -0.35],
    cutaway_center: [0.0, -1.85, 0.0],
  };

  return {
    name: "underground_cutaway",
    isIndoor: false,
    anchors,
    thermalTargets,
    cutawayPanels,
    update: (_timeSec, shot, _shotProgress) => {
      if (vaultLootGroup) {
        const ps = (shot.prop_state || "").toLowerCase();
        vaultLootGroup.visible = ps !== "twist_reveal" && ps !== "mechanism_closeup";
      }
      if (!shot.rig || shot.rig.type !== "cutaway_reveal") {
        const open = shot.world_fx?.cutaway_alpha ?? 1;
        for (const p of cutawayPanels) {
          p.mesh.position.copy(p.closedPos).addScaledVector(p.openOffset, open);
          p.mesh.visible = open < 0.99;
        }
      }
    },
  };
}
