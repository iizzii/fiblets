// World 2: canyon_bridge (High-Scale Adventure World)
// Deep stratified red/orange canyon walls, vivid cobalt sky, towering trestle bridge,
// twin steel rails with procedural buckle_wave + ThermalGlowShader support, and moving stylized 3D train.
import * as THREE from "three";
import { Batch, V, boxGeo, lam, quad } from "../sets/build";
import { woodFloorHD } from "../sets/paint";
import { canyonRockHD, stationBannerTex, steelPlateHD } from "./textures";
import { NOINK } from "../post/ink";
import type { WorldConfig } from "../../schema/episode.schema";
import type { BuiltWorld, V3 } from "./types";

export function buildCanyonBridge(root: THREE.Object3D, config: WorldConfig): BuiltWorld {
  const staticBatch = new Batch();
  const thermalTargets: THREE.Mesh[] = [];

  const rockM = lam("canyonRock", () => ({ map: canyonRockHD() }));
  const timberM = lam("trestleTimber", () => ({ map: woodFloorHD("trestleWood", ["#9c6338", "#8a552e", "#ab7042"]) }));
  const steelM = lam("railSteel", () => ({ map: steelPlateHD() }));
  const locoRed = lam("locoRed", () => ({ color: "#c9443a" }));
  const locoDark = lam("locoDark", () => ({ color: "#2e3440" }));
  const locoGold = lam("locoGold", () => ({ color: "#e8be54" }));
  const gorgeM = lam("canyonFloor", () => ({ color: "#56709e" }));

  // Deep canyon gorge floor far below (picks up blue canyon haze!)
  staticBatch.add(quad(V(-60, -18, 40), V(60, -18, 40), V(60, -18, -60), V(-60, -18, -60), 10, 10), gorgeM);

  // Left and right stratified canyon cliffs framing the bridge abutments
  staticBatch.add(boxGeo(V(-42, -18, -14), V(-10.5, 0.0, 10), 6), rockM);
  staticBatch.add(boxGeo(V(10.5, -18, -14), V(42, 0.0, 10), 6), rockM);
  // Towering distant canyon mesa backdrop
  staticBatch.add(boxGeo(V(-55, -18, -42), V(-14, 14, -22), 8), rockM);
  staticBatch.add(boxGeo(V(12, -18, -44), V(55, 16, -24), 8), rockM);
  staticBatch.add(boxGeo(V(-22, -18, -56), V(24, 11, -38), 8), rockM);

  // Towering trestle bridge deck & wooden bents (x: -11 to +11, y = 0)
  staticBatch.add(boxGeo(V(-12, -0.45, -1.8), V(12, -0.05, 1.8), 2.5, true), timberM);
  for (const px of [-8.5, -4.25, 0, 4.25, 8.5]) {
    staticBatch.add(boxGeo(V(px - 0.28, -18, -1.55), V(px + 0.28, -0.45, -1.05)), timberM);
    staticBatch.add(boxGeo(V(px - 0.28, -18, 1.05), V(px + 0.28, -0.45, 1.55)), timberM);
    // Cross-bracing horizontal beams
    for (const py of [-4.5, -9.0, -13.5]) {
      staticBatch.add(boxGeo(V(px - 0.2, py, -1.6), V(px + 0.2, py + 0.35, 1.6)), timberM);
    }
  }
  // Wooden railway ties across span
  for (let rx = -14; rx <= 14; rx += 0.65) {
    staticBatch.add(boxGeo(V(rx - 0.12, -0.05, -1.35), V(rx + 0.12, 0.06, 1.35)), timberM);
  }
  // Back safety railing only (front z=+1.72 omitted so camera sight-lines to characters are 100% unobstructed)
  for (const rz of [-1.72]) {
    staticBatch.add(boxGeo(V(-11.5, 0.9, rz - 0.05), V(11.5, 1.0, rz + 0.05)), timberM);
    for (let rx = -11; rx <= 11; rx += 2.2) {
      staticBatch.add(boxGeo(V(rx - 0.06, -0.05, rz - 0.06), V(rx + 0.06, 1.0, rz + 0.06)), timberM);
    }
  }

  // Dynamic segmented twin steel rails (supports procedural buckle_wave + ThermalGlowShader!)
  const RAIL_SEGS = 48;
  const rails: THREE.Mesh[] = [];
  for (const rz of [-0.72, 0.72]) {
    const geo = new THREE.BoxGeometry(28, 0.11, 0.11, RAIL_SEGS, 1, 1);
    const rail = new THREE.Mesh(geo, steelM.clone());
    rail.position.set(0, 0.12, rz);
    rail.castShadow = true;
    rail.receiveShadow = true;
    root.add(rail);
    rails.push(rail);
    thermalTargets.push(rail);
  }
  const railBasePos = rails.map((r) => new Float32Array((r.geometry.attributes.position as THREE.BufferAttribute).array));

  // Stylized 3D Steam Train Prop (glides along rails when shot.world_fx.train_move is true)
  const train = new THREE.Group();
  const tb = new Batch();
  tb.add(boxGeo(V(-2.2, 0.32, -0.95), V(2.2, 0.62, 0.95)), locoDark); // chassis
  tb.add(new THREE.CylinderGeometry(0.68, 0.68, 2.7, 16).rotateZ(Math.PI / 2).translate(0.5, 1.25, 0), locoRed); // boiler
  tb.add(boxGeo(V(-2.1, 0.62, -0.92), V(-0.6, 2.35, 0.92)), locoRed); // cab
  tb.add(boxGeo(V(-2.25, 2.32, -1.04), V(-0.45, 2.52, 1.04)), locoDark); // cab roof
  tb.add(new THREE.CylinderGeometry(0.24, 0.16, 0.9, 12).translate(1.45, 2.1, 0), locoDark); // smokestack
  tb.add(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 14).rotateZ(Math.PI / 2).translate(1.9, 1.35, 0), locoGold); // headlamp bezel
  for (const wx of [-1.5, -0.4, 0.7, 1.6]) {
    for (const wz of [-0.96, 0.96]) {
      tb.add(new THREE.CylinderGeometry(0.32, 0.32, 0.12, 14).rotateX(Math.PI / 2).translate(wx, 0.34, wz), locoGold);
    }
  }
  // Trailing passenger car
  tb.add(boxGeo(V(-6.8, 0.42, -0.92), V(-2.7, 2.2, 0.92)), lam("trainCar", () => ({ color: "#436d9c" })));
  tb.add(boxGeo(V(-6.95, 2.18, -1.0), V(-2.55, 2.38, 1.0)), locoDark);
  tb.build(train, true, true);
  // Billowing white steam puffs rising from the locomotive smokestack
  const steamMat = new THREE.MeshBasicMaterial({ color: "#f8fafc", transparent: true, opacity: 0.82 });
  const steamPuffs: THREE.Mesh[] = [];
  for (let si = 0; si < 6; si++) {
    const sp = new THREE.Mesh(new THREE.SphereGeometry(0.22 + si * 0.07, 9, 8), steamMat);
    sp.position.set(1.4 - si * 0.45, 2.65 + si * 0.22, 0);
    sp.layers.set(NOINK);
    train.add(sp);
    steamPuffs.push(sp);
  }
  train.position.set(-16, 0.1, 0);
  train.visible = false;
  root.add(train);

  // Subtle curved inspection rail spur near z = -0.45 for conical_train_wheels storytelling + distant trestle piers
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    const cx = -3.5 + t * 7.0;
    const cz = -0.45 + Math.sin(t * Math.PI) * 0.32;
    staticBatch.add(boxGeo(V(cx - 0.5, 0.08, cz - 0.52), V(cx + 0.5, 0.14, cz - 0.44)), steelM);
    staticBatch.add(boxGeo(V(cx - 0.5, 0.08, cz + 0.44), V(cx + 0.5, 0.14, cz + 0.52)), steelM);
  }
  for (const dx of [-16, 16]) {
    staticBatch.add(boxGeo(V(dx - 0.35, -18, -16), V(dx + 0.35, 0.0, -14.8)), steelM);
  }

  // Rustic canyon line trestle board mounted on the back bridge post
  if (config.banner_text) {
    staticBatch.add(boxGeo(V(-6.2, 0.0, -1.78), V(-6.08, 2.35, -1.66)), timberM);
    staticBatch.add(boxGeo(V(-3.4, 0.0, -1.78), V(-3.28, 2.35, -1.66)), timberM);
    const lineSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.95, 0.65),
      new THREE.MeshBasicMaterial({ map: stationBannerTex(config.banner_text, "#451a03", "#fef3c7") })
    );
    lineSign.position.set(-4.74, 2.05, -1.64);
    lineSign.layers.set(NOINK);
    root.add(lineSign);
  }

  staticBatch.build(root, true, true);

  const anchors: Record<string, V3> = {
    surface_left: [-1.05, 0.05, 0.2],
    surface_mid: [0.0, 0.05, 0.2],
    surface_right: [1.05, 0.05, 0.2],
    bridge_mid: [0.0, 0.05, 0.2],
    cliff_left: [-8.8, 0.05, 0.35],
    cliff_right: [8.8, 0.05, 0.35],
  };

  return {
    name: "canyon_bridge",
    isIndoor: false,
    anchors,
    thermalTargets,
    cutawayPanels: [],
    update: (timeSec, shot, shotProgress) => {
      const moving = !!shot.world_fx?.train_move;
      const buckleVal = shot.world_fx?.buckle_wave ?? 0;
      const isBentCurve = moving && buckleVal > 0.05;
      const bendAmp = isBentCurve ? buckleVal * 1.15 : 0;

      // Moving locomotive animation — follows the exact curved/bent canyon railway track!
      if (moving) {
        train.visible = true;
        const tx = -9.5 + shotProgress * 19.0;
        if (isBentCurve) {
          const curveZ = bendAmp * Math.sin(tx * 0.28);
          const slope = bendAmp * 0.28 * Math.cos(tx * 0.28);
          train.position.set(tx, 0.12, curveZ);
          train.rotation.y = -Math.atan(slope);
        } else {
          train.position.set(tx, 0.12, 0);
          train.rotation.y = 0;
        }
        steamPuffs.forEach((sp, si) => {
          const cyc = (timeSec * 3.2 + si * 0.45) % 2.2;
          sp.position.set(1.42 - cyc * 1.15, 2.6 + cyc * 0.72, Math.sin(timeSec * 4 + si) * 0.12);
          sp.scale.setScalar(0.75 + cyc * 0.48);
        });
      } else {
        train.visible = false;
      }

      // Procedural steel rail bend (smooth canyon curve during train_move OR thermal buckle_wave!)
      const amp = buckleVal * 0.48;
      rails.forEach((rail, ri) => {
        const attr = rail.geometry.attributes.position as THREE.BufferAttribute;
        const base = railBasePos[ri];
        for (let i = 0; i < attr.count; i++) {
          const bx = base[i * 3];
          const by = base[i * 3 + 1];
          const bz = base[i * 3 + 2];
          if (isBentCurve) {
            const curveZ = bendAmp * Math.sin(bx * 0.28);
            attr.setXYZ(i, bx, by, bz + curveZ);
          } else {
            const env = Math.max(0, 1 - Math.abs(bx) / 10);
            const waveZ = amp * env * Math.sin(bx * 0.85 + shotProgress * 5.0);
            const waveY = amp * 0.35 * env * Math.abs(Math.sin(bx * 0.85));
            attr.setXYZ(i, bx, by + waveY, bz + waveZ);
          }
        }
        attr.needsUpdate = true;
        rail.geometry.computeVertexNormals();
      });
    },
  };
}
