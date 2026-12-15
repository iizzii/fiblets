// High-detail modular 3D builders for Battleships, Eiffel Towers, Haussmann Paris facades & Aircraft.
// Reused by both HeroPropRegistry.tsx (foreground hero props) and otherWorlds.ts (world landmarks) with zero duplication.
import * as THREE from "three";
import { twoTone } from "../world/shade";
import { ctex } from "../sets/paint";
import { NOINK } from "../post/ink";

function toneMat(color: string): THREE.MeshLambertMaterial {
  return twoTone(new THREE.MeshLambertMaterial({ color }));
}

function orientSegment(
  mesh: THREE.Mesh,
  a: THREE.Vector3,
  b: THREE.Vector3
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.scale.set(1, len, 1);
  if (len > 1e-5) {
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  }
  return mesh;
}

function addBeam(
  parent: THREE.Object3D,
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
  mat: THREE.Material
) {
  const geo = new THREE.CylinderGeometry(radius, radius, 1, 6);
  const m = orientSegment(new THREE.Mesh(geo, mat), a, b);
  parent.add(m);
  return m;
}

export type EiffelTowerOpts = {
  height: number;
  baseRadius: number;
  mainMat: THREE.Material;
  trimMat: THREE.Material;
  withDecoyLights?: boolean;
  skipTopBulb?: boolean;
};

/** Builds a sculpted 4-legged parabolic lattice Eiffel Tower with arches, 2 main observation decks, cross-bracing & spire. */
export function addEiffelTower(
  parent: THREE.Object3D,
  opts: EiffelTowerOpts
): { root: THREE.Group; bulbs: THREE.Mesh[]; beacon: THREE.Mesh | null } {
  const { height: H, baseRadius: R, mainMat, trimMat, withDecoyLights, skipTopBulb } = opts;
  const root = new THREE.Group();
  const bulbs: THREE.Mesh[] = [];

  // Parabolic profile rings: [yFrac, halfSpanFrac]
  const tiers: [number, number][] = [
    [0.0, 1.0],
    [0.12, 0.72],
    [0.24, 0.50], // Deck 1
    [0.36, 0.35],
    [0.48, 0.24], // Deck 2
    [0.64, 0.14],
    [0.80, 0.08], // Deck 3 lantern base
    [0.90, 0.05], // Top platform
  ];

  const corners = (yf: number, sf: number) => {
    const y = yf * H;
    const s = sf * R;
    return [
      new THREE.Vector3(-s, y, -s),
      new THREE.Vector3(s, y, -s),
      new THREE.Vector3(s, y, s),
      new THREE.Vector3(-s, y, s),
    ];
  };

  const legR = Math.max(0.018, R * 0.07);
  const braceR = legR * 0.48;

  for (let t = 0; t < tiers.length - 1; t++) {
    const c0 = corners(tiers[t][0], tiers[t][1]);
    const c1 = corners(tiers[t + 1][0], tiers[t + 1][1]);
    const rHere = legR * (1 - t * 0.085);

    for (let i = 0; i < 4; i++) {
      const next = (i + 1) % 4;
      // Corner legs
      addBeam(root, c0[i], c1[i], rHere, mainMat);
      // Inner leg chord on lower wide tiers for sturdy Eiffel pylon look
      if (t < 3) {
        const in0 = c0[i].clone().lerp(new THREE.Vector3(0, c0[i].y, 0), 0.18);
        const in1 = c1[i].clone().lerp(new THREE.Vector3(0, c1[i].y, 0), 0.18);
        addBeam(root, in0, in1, braceR * 1.15, trimMat);
      }
      // X-cross diagonal lattice bracing on all 4 faces
      addBeam(root, c0[i], c1[next], braceR, trimMat);
      addBeam(root, c0[next], c1[i], braceR, trimMat);
      // Horizontal girder ring
      addBeam(root, c1[i], c1[next], braceR * 1.1, trimMat);
    }
  }

  // Iconic 4 semi-circular bottom arches connecting the base piers
  const archSpan = R * tiers[1][1] * 1.65;
  const archY = tiers[0][0] * H + H * 0.03;
  const archZ = R * 0.84;
  for (let i = 0; i < 4; i++) {
    const archHolder = new THREE.Group();
    archHolder.rotation.y = (i * Math.PI) / 2;
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(archSpan * 0.5, legR * 0.85, 6, 14, Math.PI),
      trimMat
    );
    arch.position.set(0, archY, archZ);
    archHolder.add(arch);
    root.add(archHolder);
  }

  // 4 solid stone masonry footings under the corner piers
  for (const pt of corners(0, 1)) {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(R * 0.34, H * 0.05, R * 0.34), trimMat);
    foot.position.set(pt.x, H * 0.025, pt.z);
    root.add(foot);
  }

  // Cantilevered Observation Decks (Deck 1, Deck 2, Top Observatory)
  const addDeck = (yf: number, sf: number, thick: number) => {
    const w = sf * R * 2.38;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(w, thick, w), mainMat);
    deck.position.y = yf * H;
    const rim = new THREE.Mesh(new THREE.BoxGeometry(w * 1.07, thick * 0.55, w * 1.07), trimMat);
    rim.position.y = yf * H + thick * 0.45;
    root.add(deck, rim);
  };
  addDeck(0.24, 0.50, H * 0.042);
  addDeck(0.48, 0.24, H * 0.036);
  addDeck(0.90, 0.06, H * 0.032);

  // Upper needle antenna spire
  const needle = new THREE.Mesh(
    new THREE.CylinderGeometry(legR * 0.22, legR * 0.75, H * 0.12, 8),
    trimMat
  );
  needle.position.y = H * 0.95;
  root.add(needle);

  let beacon: THREE.Mesh | null = null;
  if (!skipTopBulb) {
    beacon = new THREE.Mesh(
      new THREE.SphereGeometry(Math.max(0.05, R * 0.10), 10, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 2.1, 0.85) })
    );
    beacon.position.y = H * 1.015;
    beacon.layers.set(NOINK);
    root.add(beacon);
  }

  if (withDecoyLights) {
    const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.9, 0.7) });
    for (const [yf, sf] of [
      [0.14, 0.68],
      [0.24, 0.54],
      [0.38, 0.32],
      [0.48, 0.26],
      [0.68, 0.13],
      [0.82, 0.08],
    ]) {
      for (const pt of corners(yf, sf)) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.03, R * 0.05), 7, 6), bulbMat);
        b.position.copy(pt);
        b.layers.set(NOINK);
        root.add(b);
        bulbs.push(b);
      }
    }
  }

  parent.add(root);
  return { root, bulbs, beacon };
}

/** Textured Parisian Haussmann building block (stone ashlar, arched windows, wrought-iron balconies, mansard roof). */
export function addHaussmannBuilding(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  nightLit = false,
  key = "paris_bldg"
): THREE.Group {
  const grp = new THREE.Group();
  grp.position.set(x, y, z);

  const wallTex = ctex(`${key}_${nightLit ? "n" : "d"}`, 256, 256, (g) => {
    g.fillStyle = nightLit ? "#474a59" : "#f2e4c4";
    g.fillRect(0, 0, 256, 256);
    // Stone course lines
    g.strokeStyle = nightLit ? "#2d303d" : "#d8c49a";
    g.lineWidth = 2;
    for (let cy = 32; cy < 256; cy += 32) {
      g.beginPath();
      g.moveTo(0, cy);
      g.lineTo(256, cy);
      g.stroke();
    }
    // 3x3 grid of tall French windows + wrought-iron balconies
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        const wx = 26 + col * 76;
        const wy = 24 + row * 74;
        g.fillStyle = nightLit ? (row === 1 && col === 1 ? "#1e293b" : "#fbbf24") : "#3b5678";
        g.fillRect(wx, wy, 42, 54);
        g.strokeStyle = "#201628";
        g.lineWidth = 3;
        g.strokeRect(wx, wy, 42, 54);
        // Wrought-iron balcony railing across middle floor
        if (row === 1) {
          g.fillStyle = "#1e293b";
          g.fillRect(wx - 4, wy + 40, 50, 14);
        }
      }
    }
  });

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    twoTone(new THREE.MeshLambertMaterial({ map: wallTex }))
  );
  body.position.y = h * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;

  // Classic Parisian dark-slate mansard roof with trapezoidal slope
  const roofH = h * 0.26;
  const roof = new THREE.Mesh(
    new THREE.CylinderGeometry(Math.min(w, d) * 0.45, Math.max(w, d) * 0.68, roofH, 4).rotateY(Math.PI / 4),
    toneMat("#374151")
  );
  roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
  roof.position.y = h + roofH * 0.5;

  // Chimney pots
  const chim = new THREE.Mesh(new THREE.BoxGeometry(w * 0.14, roofH * 0.7, d * 0.14), toneMat("#9a3412"));
  chim.position.set(w * 0.25, h + roofH * 0.9, 0);

  grp.add(body, roof, chim);
  parent.add(grp);
  return grp;
}

export type WarshipBuildOpts = {
  style: "minesweeper_camo" | "dazzle_dreadnought";
  scale?: number;
};

/** Detailed sculpted warship with pointed ExtrudeGeometry bow, multi-tier superstructure, twin turrets, funnels, lifeboats & optional camo/torpedo. */
export function buildWarshipModel(
  parent: THREE.Object3D,
  opts: WarshipBuildOpts
): {
  root: THREE.Group;
  camoGroup: THREE.Group | null;
  torpedoGroup: THREE.Group | null;
  wakeL: THREE.Mesh;
  wakeR: THREE.Mesh;
  turretFore: THREE.Group;
  turretAft: THREE.Group;
  setDazzleActive: (active: boolean) => void;
} {
  const root = new THREE.Group();
  const S = opts.scale ?? 1;
  root.scale.setScalar(S);

  const plainHullTex = ctex("minesweeper_hull_hd", 512, 256, (g) => {
    g.fillStyle = "#526071";
    g.fillRect(0, 0, 512, 256);
    // Steel plate seams & rivets
    g.strokeStyle = "#334155";
    g.lineWidth = 3;
    for (let x = 0; x < 512; x += 64) {
      g.strokeRect(x, 0, 64, 195);
    }
    // Subtle pale waterline stripe & dark red lower hull
    g.fillStyle = "#e2e8f0";
    g.fillRect(0, 188, 512, 12);
    g.fillStyle = "#991b1b";
    g.fillRect(0, 200, 512, 56);
    // Framed brass/dark steel portholes
    for (let x = 44; x < 455; x += 48) {
      g.fillStyle = "#1e293b";
      g.beginPath();
      g.arc(x, 78, 9, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#94a3b8";
      g.lineWidth = 2.5;
      g.stroke();
    }
  });

  const dazzleHullTex =
    opts.style === "dazzle_dreadnought"
      ? ctex("dazzle_hull_hd", 512, 256, (g) => {
          g.fillStyle = "#f8fafc";
          g.fillRect(0, 0, 512, 256);
          // High-contrast WW1 Wilkinson geometric splinter dazzle stripes
          const polys: [string, [number, number][]][] = [
            ["#0f172a", [[0, 0], [85, 0], [45, 130], [115, 256], [30, 256], [-20, 120]]],
            ["#1e3a8a", [[110, 0], [190, 0], [230, 110], [160, 256], [95, 256], [150, 115]]],
            ["#0d9488", [[215, 0], [275, 0], [240, 150], [310, 256], [250, 256], [190, 145]]],
            ["#0f172a", [[305, 0], [395, 0], [345, 120], [415, 256], [340, 256], [285, 115]]],
            ["#1e3a8a", [[410, 0], [480, 0], [512, 90], [465, 256], [405, 256], [440, 95]]],
          ];
          for (const [col, pts] of polys) {
            g.fillStyle = col;
            g.beginPath();
            pts.forEach(([px, py], i) => (i === 0 ? g.moveTo(px, py) : g.lineTo(px, py)));
            g.closePath();
            g.fill();
          }
          // Red boot-topping waterline + deceptive false white bow wave painted on bow
          g.fillStyle = "#991b1b";
          g.fillRect(0, 212, 512, 44);
          g.fillStyle = "#e0f2fe";
          g.beginPath();
          g.moveTo(410, 212);
          g.lineTo(512, 110);
          g.lineTo(512, 212);
          g.closePath();
          g.fill();
        })
      : plainHullTex;

  const plainBridgeTex = ctex("ship_bridge_plain_grey", 256, 128, (g) => {
    g.fillStyle = "#64748b";
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = "#0f172a";
    for (let x = 20; x <= 215; x += 38) {
      g.fillRect(x, 22, 26, 32);
    }
  });

  const dazzleBridgeTex =
    opts.style === "dazzle_dreadnought"
      ? ctex("ship_bridge_dazzle_dreadnought", 256, 128, (g) => {
          g.fillStyle = "#e2e8f0";
          g.fillRect(0, 0, 256, 128);
          g.fillStyle = "#0f172a";
          g.beginPath();
          g.moveTo(0, 0);
          g.lineTo(90, 0);
          g.lineTo(155, 128);
          g.lineTo(45, 128);
          g.closePath();
          g.fill();
          g.fillStyle = "#0f172a";
          for (let x = 20; x <= 215; x += 38) {
            g.fillRect(x, 22, 26, 32);
          }
        })
      : plainBridgeTex;

  const hullMat = twoTone(new THREE.MeshLambertMaterial({ map: dazzleHullTex }));
  const supMat = twoTone(new THREE.MeshLambertMaterial({ map: dazzleBridgeTex }));
  let dazzleState = opts.style === "dazzle_dreadnought";
  const setDazzleActive = (active: boolean) => {
    if (dazzleState === active) return;
    dazzleState = active;
    hullMat.map = active ? dazzleHullTex : plainHullTex;
    supMat.map = active ? dazzleBridgeTex : plainBridgeTex;
    hullMat.needsUpdate = true;
    supMat.needsUpdate = true;
  };
  const darkMat = toneMat("#1e293b");
  const steelMat = toneMat("#64748b");
  const deckMat = toneMat("#9a7248");
  const redMat = toneMat("#991b1b");
  const whiteMat = toneMat("#f8fafc");
  const brassMat = toneMat("#eab308");

  // True pointed-bow / tapered-stern sculpted hull using ExtrudeGeometry in XZ plane
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-1.35, -0.34);
  hullShape.lineTo(0.75, -0.44);
  hullShape.quadraticCurveTo(1.38, -0.34, 1.72, 0.0);
  hullShape.quadraticCurveTo(1.38, 0.34, 0.75, 0.44);
  hullShape.lineTo(-1.35, 0.34);
  hullShape.quadraticCurveTo(-1.54, 0.22, -1.54, 0.0);
  hullShape.quadraticCurveTo(-1.54, -0.22, -1.35, -0.34);

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.56,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  hullGeo.rotateX(-Math.PI / 2);
  // Project crisp side-profile UVs so hull plating, portholes & dazzle bow-wave map stern->bow cleanly
  const posAttr = hullGeo.attributes.position;
  const uvAttr = hullGeo.attributes.uv;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    uvAttr.setXY(i, (vx + 1.54) / 3.26, Math.max(0, Math.min(1, vy / 0.60)));
  }
  uvAttr.needsUpdate = true;
  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  hullMesh.position.y = 0.06;
  root.add(hullMesh);

  // Lower crimson waterline keel skirt
  const keelMesh = new THREE.Mesh(hullGeo, redMat);
  keelMesh.scale.set(0.99, 0.34, 0.99);
  keelMesh.position.y = 0.02;
  root.add(keelMesh);

  // Raised forecastle bow deck + dark wooden planked main deck
  const deckShape = new THREE.Shape();
  deckShape.moveTo(-1.30, -0.29);
  deckShape.lineTo(0.72, -0.38);
  deckShape.quadraticCurveTo(1.30, -0.28, 1.62, 0.0);
  deckShape.quadraticCurveTo(1.30, 0.28, 0.72, 0.38);
  deckShape.lineTo(-1.30, 0.29);
  deckShape.closePath();
  const deckMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(deckShape, { depth: 0.05, bevelEnabled: false }).rotateX(-Math.PI / 2),
    deckMat
  );
  deckMesh.position.y = 0.62;
  root.add(deckMesh);

  // Multi-tiered bridge superstructure + bridge wings + radar tripod mast
  const tier1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.32, 0.58), supMat);
  tier1.position.set(-0.18, 0.80, 0);
  const tier2 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.44), supMat);
  tier2.position.set(-0.08, 1.12, 0);
  const bridgeWing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.76), supMat);
  bridgeWing.position.set(0.05, 1.24, 0);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.95, 8), darkMat);
  mast.position.set(-0.02, 1.68, 0);
  const crowsNest = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.14, 10), steelMat);
  crowsNest.position.set(-0.02, 1.88, 0);
  const yardarm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.48), darkMat);
  yardarm.position.set(-0.02, 1.98, 0);
  root.add(tier1, tier2, bridgeWing, mast, crowsNest, yardarm);

  // Angled smokestacks with dark soot crowns
  const funnelPositions = opts.style === "dazzle_dreadnought" ? [-0.52, -0.84] : [-0.55];
  for (const fx of funnelPositions) {
    const fGrp = new THREE.Group();
    fGrp.position.set(fx, 0.96, 0);
    fGrp.rotation.z = 0.14;
    const fBody = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.48, 12), opts.style === "dazzle_dreadnought" ? supMat : steelMat);
    const fCap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.10, 12), darkMat);
    fCap.position.y = 0.24;
    fGrp.add(fBody, fCap);
    root.add(fGrp);
  }

  // Slung lifeboats on both sides
  for (const side of [-0.34, 0.34]) {
    const boat = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.24, 4, 8).rotateZ(Math.PI / 2), whiteMat);
    boat.position.set(-0.35, 0.96, side);
    root.add(boat);
  }

  // Rotating Fore & Aft Twin-Barrel Naval Gun Turrets
  const makeTurret = (tx: number, yaw = 0) => {
    const tg = new THREE.Group();
    tg.position.set(tx, 0.72, 0);
    tg.rotation.y = yaw;
    const house = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.28), opts.style === "dazzle_dreadnought" ? supMat : steelMat);
    for (const bz of [-0.065, 0.065]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.46, 8).rotateZ(Math.PI / 2), darkMat);
      b.position.set(0.30, 0.02, bz);
      b.rotation.z = 0.06;
      tg.add(b);
    }
    tg.add(house);
    root.add(tg);
    return tg;
  };
  const turretFore = makeTurret(0.76, 0);
  const turretAft = makeTurret(-1.08, Math.PI);

  // Bow Wake V-Foam
  const wakeL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 0.18), whiteMat);
  wakeL.position.set(1.38, 0.07, -0.34);
  wakeL.rotation.y = 0.44;
  const wakeR = wakeL.clone();
  wakeR.position.z = 0.34;
  wakeR.rotation.y = -0.44;
  root.add(wakeL, wakeR);

  // Lush Tropical Jungle & Camo Netting Canopy for `palm_tree_warship`
  let camoGroup: THREE.Group | null = null;
  if (opts.style === "minesweeper_camo") {
    camoGroup = new THREE.Group();
    const leafDark = toneMat("#15803d");
    const leafBright = toneMat("#22c55e");
    const bark = toneMat("#784824");
    const netTex = ctex("camo_net_tex", 128, 128, (g) => {
      g.fillStyle = "#166534";
      g.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 45; i++) {
        g.fillStyle = i % 2 === 0 ? "#4d7c0f" : "#14532d";
        g.fillRect((i * 29) % 116, (i * 47) % 116, 18, 12);
      }
    });
    const netMat = twoTone(new THREE.MeshLambertMaterial({ map: netTex, side: THREE.DoubleSide }));
    // Draped jungle netting skirt hugging the upper deck & bridge
    const tarp = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 2.1, 10, 1, true).rotateZ(Math.PI / 2), netMat);
    tarp.scale.set(0.65, 1.0, 0.88);
    tarp.position.set(-0.08, 0.72, 0);
    camoGroup.add(tarp);

    // 5 multi-frond curved palm trees across the deck
    const palmSpots: [number, number, number][] = [
      [-0.85, 0.75, 0.05],
      [-0.35, 1.05, -0.10],
      [0.12, 1.15, 0.08],
      [0.58, 0.78, -0.05],
      [1.02, 0.68, 0.0],
    ];
    for (const [px, py, pz] of palmSpots) {
      const palm = new THREE.Group();
      palm.position.set(px, py, pz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 0.72, 7), bark);
      trunk.position.y = 0.35;
      trunk.rotation.z = px > 0 ? -0.14 : 0.14;
      palm.add(trunk);
      // 7 arching fanned palm fronds per tree!
      for (let f = 0; f < 7; f++) {
        const ang = (f / 7) * Math.PI * 2;
        const frondPivot = new THREE.Group();
        frondPivot.position.set(px > 0 ? 0.05 : -0.05, 0.72, 0);
        frondPivot.rotation.y = ang;
        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(0.46, 0.03, 0.15),
          f % 2 === 0 ? leafBright : leafDark
        );
        blade.position.set(0.22, -0.04, 0);
        blade.rotation.z = -0.32;
        frondPivot.add(blade);
        palm.add(frondPivot);
      }
      // Mossy foliage bush clumps at the base
      const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 0), leafDark);
      bush.scale.set(1.2, 0.75, 1.1);
      bush.position.y = 0.08;
      palm.add(bush);
      camoGroup.add(palm);
    }
    root.add(camoGroup);
  }

  // Cylinder + Hemisphere-Dome Torpedo + Tail Fins + Bubble Wake for `dazzle_dreadnought`
  let torpedoGroup: THREE.Group | null = null;
  if (opts.style === "dazzle_dreadnought") {
    torpedoGroup = new THREE.Group();
    const torpSteel = toneMat("#334155");
    const tBody = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.10, 0.88, 16).rotateZ(Math.PI / 2), torpSteel);
    // Smooth rounded hemisphere warhead dome on the front (+X) of the cylinder
    const tDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ(-Math.PI / 2),
      redMat
    );
    tDome.position.x = 0.44;
    const tBand = new THREE.Mesh(new THREE.CylinderGeometry(0.114, 0.114, 0.08, 16).rotateZ(Math.PI / 2), brassMat);
    tBand.position.x = 0.36;
    const tTail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 0.03), darkMat);
    tTail.position.x = -0.42;
    const tTailH = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.26), darkMat);
    tTailH.position.x = -0.42;
    const tProp = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.045), brassMat);
    tProp.position.x = -0.50;
    torpedoGroup.add(tBody, tDome, tBand, tTail, tTailH, tProp);
    for (let bi = 0; bi < 7; bi++) {
      const bub = new THREE.Mesh(new THREE.SphereGeometry(0.06 - bi * 0.006, 7, 7), whiteMat);
      bub.position.set(-0.62 - bi * 0.22, 0, Math.sin(bi * 2) * 0.05);
      bub.layers.set(NOINK);
      torpedoGroup.add(bub);
    }
    torpedoGroup.position.set(0.45, 0.22, 3.2);
    torpedoGroup.visible = false;
    root.add(torpedoGroup);
  }

  parent.add(root);
  return { root, camoGroup, torpedoGroup, wakeL, wakeR, turretFore, turretAft, setDazzleActive };
}

/** Detailed monoplane/bomber aircraft for world skies (replaces bare box planks in island_cove and night_decoy). */
export function addPropPlane(
  parent: THREE.Object3D,
  color = "#475569",
  accent = "#ef4444",
  scale = 1
): { root: THREE.Group; prop: THREE.Mesh } {
  const root = new THREE.Group();
  root.scale.setScalar(scale);
  const bodyMat = toneMat(color);
  const trimMat = toneMat(accent);
  const glassMat = toneMat("#bae6fd");
  const darkMat = toneMat("#1e293b");

  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.08, 1.35, 10).rotateZ(-Math.PI / 2), bodyMat);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), trimMat);
  nose.position.x = 0.68;
  const wing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 1.85), bodyMat);
  wing.position.set(0.12, 0.02, 0);
  const tailH = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.62), trimMat);
  tailH.position.set(-0.58, 0.04, 0);
  const tailV = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.04), trimMat);
  tailV.position.set(-0.56, 0.16, 0);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), glassMat);
  canopy.scale.set(1.6, 0.8, 0.85);
  canopy.position.set(0.05, 0.14, 0);
  const prop = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.54, 0.06), darkMat);
  prop.position.set(0.84, 0, 0);

  root.add(fuse, nose, wing, tailH, tailV, canopy, prop);
  parent.add(root);
  return { root, prop };
}

/** Detailed Commercial / Cargo Airliner with cockpit visor, cabin window livery, swept wings & twin jet pods. */
export function addAirlinerModel(
  parent: THREE.Object3D,
  bodyCol = "#f8fafc",
  stripeCol = "#dc2626",
  scale = 1
): { root: THREE.Group; spinners: THREE.Mesh[] } {
  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const fuseTex = ctex(`airliner_${stripeCol}`, 256, 128, (g) => {
    g.fillStyle = bodyCol;
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = stripeCol;
    g.fillRect(0, 62, 256, 14);
    g.fillStyle = "#1e293b";
    for (let x = 22; x < 236; x += 18) {
      g.beginPath();
      g.arc(x, 48, 4.5, 0, Math.PI * 2);
      g.fill();
    }
  });
  const fuseMat = twoTone(new THREE.MeshLambertMaterial({ map: fuseTex }));
  const wingMat = toneMat("#cbd5e1");
  const stripeMat = toneMat(stripeCol);
  const darkMat = toneMat("#1e293b");
  const goldMat = toneMat("#fbbf24");

  // Long cylindrical fuselage + rounded cockpit nose + tapered tail cone
  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 2.35, 16).rotateZ(-Math.PI / 2), fuseMat);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), fuseMat);
  nose.scale.set(1.45, 1, 1);
  nose.position.x = 1.18;
  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.72, 14).rotateZ(Math.PI / 2), fuseMat);
  tailCone.position.x = -1.52;
  // Dark cockpit windshield wrap
  const cockpit = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.22, 12, 1, false, -Math.PI * 0.35, Math.PI * 0.7).rotateZ(-Math.PI / 2), darkMat);
  cockpit.position.set(1.24, 0.08, 0);

  // Swept main wings + wingtip winglets
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 1.55), wingMat);
    wing.position.set(-0.08, -0.06, side * 0.92);
    wing.rotation.y = side * 0.24;
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.05), stripeMat);
    tip.position.set(-0.26, 0.05, side * 1.68);
    // Underwing jet engine pod + spinning fan
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.11, 0.48, 12).rotateZ(Math.PI / 2), wingMat);
    pod.position.set(0.18, -0.18, side * 0.68);
    const intake = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.06, 12).rotateZ(Math.PI / 2), stripeMat);
    intake.position.set(0.41, -0.18, side * 0.68);
    root.add(wing, tip, pod, intake);
  }
  const fanL = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.20, 0.04), goldMat);
  fanL.position.set(0.44, -0.18, 0.68);
  const fanR = fanL.clone();
  fanR.position.z = -0.68;

  // Swept vertical tailfin + horizontal stabilizers
  const tailV = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.06), stripeMat);
  tailV.position.set(-1.28, 0.44, 0);
  tailV.rotation.z = 0.28;
  const tailH = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.95), wingMat);
  tailH.position.set(-1.38, 0.12, 0);

  root.add(fuse, nose, tailCone, cockpit, tailV, tailH, fanL, fanR);
  parent.add(root);
  return { root, spinners: [fanL, fanR] };
}

/** Festive reusable Birthday Celebration set: tiered cake with candles, gifts, floating balloons & colorful bunting. */
export function addBirthdayDecorSet(
  parent: THREE.Object3D
): { root: THREE.Group; balloons: THREE.Group[]; flames: THREE.Mesh[] } {
  const root = new THREE.Group();
  const balloons: THREE.Group[] = [];
  const flames: THREE.Mesh[] = [];

  const clothTex = ctex("party_cloth", 128, 128, (g) => {
    g.fillStyle = "#fef2f2";
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = "#fb7185";
    for (let y = 0; y < 128; y += 32) {
      for (let x = 0; x < 128; x += 32) {
        if ((x + y) % 64 === 0) g.fillRect(x, y, 32, 32);
      }
    }
  });
  const tableMat = twoTone(new THREE.MeshLambertMaterial({ map: clothTex }));
  const cakeMat = toneMat("#fff1f2");
  const frostMat = toneMat("#f43f5e");
  const woodMat = toneMat("#7c4724");

  // Party table slightly back center (behind Reg & Daughter at y=0, z=+0.3)
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 0.95), tableMat);
  tableTop.position.set(0, 0.78, -0.85);
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.24, 0.9), tableMat);
  skirt.position.set(0, 0.62, -0.85);
  for (const [lx, lz] of [[-0.72, -1.2], [0.72, -1.2], [-0.72, -0.5], [0.72, -0.5]] as const) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.08), woodMat);
    leg.position.set(lx, 0.36, lz);
    root.add(leg);
  }
  root.add(tableTop, skirt);

  // 2-tier Birthday Cake + 5 glowing candles
  const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.40, 0.28, 18), cakeMat);
  tier1.position.set(0, 0.99, -0.82);
  const trim1 = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.04, 6, 18).rotateX(Math.PI / 2), frostMat);
  trim1.position.set(0, 1.12, -0.82);
  const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.26, 0.22, 16), cakeMat);
  tier2.position.set(0, 1.24, -0.82);
  root.add(tier1, trim1, tier2);

  const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 1.9, 0.4) });
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2;
    const cx = Math.cos(ang) * 0.14;
    const cz = -0.82 + Math.sin(ang) * 0.14;
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 6), toneMat("#38bdf8"));
    stick.position.set(cx, 1.43, cz);
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), flameMat);
    fl.position.set(cx, 1.54, cz);
    fl.layers.set(NOINK);
    root.add(stick, fl);
    flames.push(fl);
  }

  // Wrapped Gift Boxes flanking cake
  for (const [gx, gz, boxCol, ribCol] of [[-0.58, -0.78, "#3b82f6", "#fde047"], [0.58, -0.78, "#a855f7", "#f43f5e"]] as const) {
    const gBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.30), toneMat(boxCol));
    gBox.position.set(gx, 0.98, gz);
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, 0.06), toneMat(ribCol));
    rib.position.set(gx, 0.98, gz);
    root.add(gBox, rib);
  }

  // 6 Floating Colorful Balloons + Strings
  const balCols = ["#ef4444", "#fbbf24", "#3b82f6", "#22c55e", "#ec4899", "#a855f7"];
  const balPos: [number, number, number][] = [
    [-1.55, 2.05, -0.95], [-1.25, 2.35, -1.15], [-0.95, 1.95, -0.85],
    [1.05, 2.05, -0.95], [1.35, 2.38, -1.15], [1.62, 1.92, -0.85],
  ];
  balPos.forEach(([bx, by, bz], idx) => {
    const bg = new THREE.Group();
    bg.position.set(bx, by, bz);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), toneMat(balCols[idx]));
    orb.scale.set(1, 1.22, 1);
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.25, 4), toneMat("#cbd5e1"));
    str.position.y = -0.78;
    bg.add(orb, str);
    root.add(bg);
    balloons.push(bg);
  });

  // Colorful Bunting Flags Strung Overhead
  for (let i = 0; i < 9; i++) {
    const fx = -2.0 + i * 0.5;
    const fy = 2.95 - Math.sin((i / 8) * Math.PI) * 0.45;
    const flag = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.28, 3).rotateX(Math.PI), toneMat(balCols[i % balCols.length]));
    flag.position.set(fx, fy, -1.35);
    root.add(flag);
  }

  parent.add(root);
  return { root, balloons, flames };
}
