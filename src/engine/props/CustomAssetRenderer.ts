// Declarative 3D Procedural Asset Renderer (powered by src/data/custom_assets.json).
// Enables the Studio Portal (via user's .env LLM) to forge new 3D props/scenes (limos, cars, trees,
// aircraft, buildings, signs) that render safely in Three.js + Remotion with zero TypeScript crashes.
import * as THREE from "three";
import customAssetsFile from "../../data/custom_assets.json";
import { twoTone } from "../world/shade";
import { ctex } from "../sets/paint";
import { NOINK } from "../post/ink";
import { brickWallHD, concreteBlockHD, skyscraperGlassHD, steelPlateHD } from "../worlds/textures";
import type { Shot, WorldName } from "../../schema/episode.schema";
import type { CutawayPanel } from "../worlds/types";
import type { HeroPropInstance } from "./HeroPropRegistry";

export type CustomPartKind =
  | "box"
  | "cylinder"
  | "cone"
  | "sphere"
  | "hemisphere"
  | "torus"
  | "plane_label"
  | "wheel"
  | "tree"
  | "building"
  | "glow";

export type CustomAnimType =
  | "none"
  | "bob"
  | "spin_y"
  | "spin_x"
  | "sway_z"
  | "drive_x"
  | "drive_x_fast"
  | "lift_y"
  | "pulse";

export type CustomAssetPart = {
  kind: CustomPartKind;
  pos: [number, number, number];
  size: [number, number, number];
  rot?: [number, number, number];
  color: string;
  accent?: string;
  tex?: "none" | "steel" | "brick" | "glass_tower" | "wood" | "concrete" | "label";
  label?: string;
  sublabel?: string;
  anim?: CustomAnimType;
  visible_states?: string[];
  cutaway?: boolean;
};

export type CustomAssetBlueprint = {
  id: string;
  name: string;
  description?: string;
  category?: string;
  height?: number;
  propWidth?: number;
  focusY?: number;
  anchors?: Record<string, [number, number, number]>;
  parts: CustomAssetPart[];
  code?: string;
};

type CustomAssetsRegistry = {
  version?: number;
  assets: Record<string, CustomAssetBlueprint>;
};

const REGISTRY = customAssetsFile as unknown as CustomAssetsRegistry;

export function getCustomAsset(assetId: string): CustomAssetBlueprint | null {
  return REGISTRY?.assets?.[assetId] ?? null;
}

export function hasCustomAsset(assetId: string): boolean {
  return Boolean(REGISTRY?.assets?.[assetId]);
}

function preserveTrueAssetColor(mat: THREE.Material): void {
  const m = mat as THREE.MeshStandardMaterial & THREE.MeshLambertMaterial;
  if (!m || !("color" in m) || !(m.color instanceof THREE.Color)) return;
  if ("metalness" in m && typeof m.metalness === "number") {
    // ComedyWorld has no IBL envMap; high metalness reflects black and looks dark/muddy.
    m.metalness = Math.min(m.metalness, 0.15);
    if ("roughness" in m && typeof m.roughness === "number") {
      m.roughness = Math.max(0.35, m.roughness);
    }
  }
  if ("emissive" in m && m.emissive instanceof THREE.Color) {
    // Add true-hue self-fill so warm/golden episode lights never turn custom assets dark yellowish.
    // CRITICAL: When a texture `map` is present (e.g. CanvasTexture document/label), also bind
    // `emissiveMap = m.map` so solid white emissive never washes out the texture into a blank page!
    const existingEmissive = m.emissive.r + m.emissive.g + m.emissive.b;
    if (existingEmissive < 0.05) {
      if (m.map && "emissiveMap" in m && !m.emissiveMap) {
        m.emissiveMap = m.map;
      }
      m.emissive.copy(m.color);
      m.emissiveIntensity = Math.max(m.emissiveIntensity || 0, m.map ? 0.22 : 0.28);
    }
  }
}

function makeToneMat(color: string, tex?: CustomAssetPart["tex"]): THREE.MeshLambertMaterial {
  let mat: THREE.MeshLambertMaterial;
  if (tex === "steel") mat = new THREE.MeshLambertMaterial({ map: steelPlateHD(), color });
  else if (tex === "brick") mat = new THREE.MeshLambertMaterial({ map: brickWallHD(), color });
  else if (tex === "concrete") mat = new THREE.MeshLambertMaterial({ map: concreteBlockHD(), color });
  else if (tex === "glass_tower") {
    mat = new THREE.MeshLambertMaterial({
      map: skyscraperGlassHD(`customGlass_${color}`, color, "#fde68a", "#7dd3fc"),
    });
  } else {
    mat = new THREE.MeshLambertMaterial({ color });
  }
  preserveTrueAssetColor(mat);
  return mat;
}

function makeLabelTex(id: string, title: string, bg: string, fg: string, sub?: string): THREE.CanvasTexture {
  return ctex(`custom_lbl_${id}_${title}_${sub || ""}`, 512, 160, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 160);
    g.strokeStyle = fg;
    g.lineWidth = 8;
    g.strokeRect(8, 8, 496, 144);
    g.fillStyle = fg;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `900 ${sub ? 44 : 54}px 'Arial Black', sans-serif`;
    g.fillText(title.toUpperCase().slice(0, 22), 256, sub ? 62 : 82);
    if (sub) {
      g.font = "bold 24px sans-serif";
      g.fillStyle = "#f8fafc";
      g.fillText(sub.toUpperCase().slice(0, 32), 256, 118);
    }
  });
}

function buildPartObject(part: CustomAssetPart, assetId: string, idx: number): THREE.Object3D {
  const [sx, sy, sz] = part.size;
  const mat = makeToneMat(part.color || "#64748b", part.tex);

  if (part.kind === "wheel") {
    const grp = new THREE.Group();
    const r = Math.max(0.08, sx);
    const w = Math.max(0.05, sy);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 16).rotateX(Math.PI / 2), mat);
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.56, r * 0.56, w + 0.02, 12).rotateX(Math.PI / 2),
      makeToneMat(part.accent || "#cbd5e1")
    );
    grp.add(tire, hub);
    return grp;
  }

  if (part.kind === "tree") {
    const grp = new THREE.Group();
    const h = Math.max(1.2, sy);
    const trunkMat = makeToneMat(part.accent || "#784928");
    const leafMat = makeToneMat(part.color || "#16a34a");
    const leafLight = makeToneMat("#22c55e");
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * sx, 0.24 * sx, h * 0.52, 10), trunkMat);
    trunk.position.y = h * 0.26;
    const c1 = new THREE.Mesh(new THREE.SphereGeometry(0.72 * sx, 12, 10), leafMat);
    c1.position.set(0, h * 0.66, 0);
    const c2 = new THREE.Mesh(new THREE.SphereGeometry(0.56 * sx, 10, 8), leafLight);
    c2.position.set(-0.46 * sx, h * 0.56, 0.22 * sz);
    const c3 = new THREE.Mesh(new THREE.SphereGeometry(0.58 * sx, 10, 8), leafMat);
    c3.position.set(0.48 * sx, h * 0.58, -0.18 * sz);
    const c4 = new THREE.Mesh(new THREE.SphereGeometry(0.48 * sx, 10, 8), leafLight);
    c4.position.set(0.08 * sx, h * 0.84, 0.14 * sz);
    grp.add(trunk, c1, c2, c3, c4);
    return grp;
  }

  if (part.kind === "building") {
    const bMat = makeToneMat(part.color || "#1e3a5f", "glass_tower");
    return new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), bMat);
  }

  if (part.kind === "glow") {
    const col = new THREE.Color(part.color || "#fde047").multiplyScalar(2.4);
    const m = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.04, sx), 10, 8), new THREE.MeshBasicMaterial({ color: col }));
    m.layers.set(NOINK);
    return m;
  }

  if (part.kind === "plane_label") {
    const tex = makeLabelTex(`${assetId}_${idx}`, part.label || assetId, part.color || "#0f172a", part.accent || "#fbbf24", part.sublabel);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sy), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
    m.layers.set(NOINK);
    return m;
  }

  if (part.kind === "cylinder") {
    return new THREE.Mesh(new THREE.CylinderGeometry(sx, sz || sx, sy, 16), mat);
  }
  if (part.kind === "cone") {
    return new THREE.Mesh(new THREE.ConeGeometry(sx, sy, 14), mat);
  }
  if (part.kind === "sphere") {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), mat);
    m.scale.set(sx, sy, sz);
    return m;
  }
  if (part.kind === "hemisphere") {
    const m = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.05, sx), 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), mat);
    return m;
  }
  if (part.kind === "torus") {
    return new THREE.Mesh(new THREE.TorusGeometry(sx, Math.max(0.02, sy), 10, 22), mat);
  }

  return new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
}

export type BuiltCustomProp = {
  group: THREE.Group;
  height: number;
  propWidth: number;
  focusY: number;
  cutawayPanels: CutawayPanel[];
  update: (timeSec: number, shot: Shot, shotProgress: number) => void;
};

export function assembleCustomAssetGroup(bp: CustomAssetBlueprint): BuiltCustomProp {
  const root = new THREE.Group();
  const cutawayPanels: CutawayPanel[] = [];

  type AnimEntry = {
    obj: THREE.Object3D;
    basePos: THREE.Vector3;
    baseRot: THREE.Euler;
    anim: CustomAnimType;
    visibleStates?: Set<string>;
    isCutaway: boolean;
  };
  const entries: AnimEntry[] = [];

  let codeUpdate: ((t: number, shot: Shot, prog: number) => void) | null = null;
  if (bp.code && bp.code.trim()) {
    try {
      const fn = new Function("THREE", "root", "helpers", bp.code);
      const res = fn(THREE, root, { twoTone, ctex, NOINK });
      if (res instanceof THREE.Object3D && res !== root) {
        root.add(res);
      } else if (res && typeof res === "object") {
        if (res.object instanceof THREE.Object3D && res.object !== root) root.add(res.object);
        if (typeof res.update === "function") codeUpdate = res.update;
      }
      if (!codeUpdate && typeof root.userData?.update === "function") {
        codeUpdate = root.userData.update;
      }
      root.traverse((c) => {
        if (c instanceof THREE.Mesh) {
          c.castShadow = true;
          c.receiveShadow = false;
          const mats = Array.isArray(c.material) ? c.material : [c.material];
          mats.forEach((mt) => mt && preserveTrueAssetColor(mt));
        }
      });
    } catch (err) {
      console.error(`[CustomAssetRenderer] Failed to execute code for '${bp.id}':`, err);
      const fallback = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), makeToneMat("#ef4444"));
      fallback.position.y = 0.5;
      root.add(fallback);
    }
  }

  (bp.parts || []).forEach((part, idx) => {
    const obj = buildPartObject(part, bp.id, idx);
    const [px, py, pz] = part.pos || [0, 0, 0];
    obj.position.set(px, py, pz);
    if (part.rot) obj.rotation.set(part.rot[0], part.rot[1], part.rot[2]);
    obj.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        c.castShadow = true;
        c.receiveShadow = false;
      }
    });
    root.add(obj);
    if (part.cutaway) {
      cutawayPanels.push({
        mesh: obj,
        closedPos: new THREE.Vector3(px, py, pz),
        openOffset: new THREE.Vector3(0, 1.5, -0.35),
      });
    }
    entries.push({
      obj,
      basePos: new THREE.Vector3(px, py, pz),
      baseRot: obj.rotation.clone(),
      anim: part.anim || "none",
      visibleStates: part.visible_states?.length ? new Set(part.visible_states) : undefined,
      isCutaway: Boolean(part.cutaway),
    });
  });

  const update = (t: number, shot: Shot, prog: number) => {
    if (codeUpdate) {
      try {
        codeUpdate(t, shot, prog);
      } catch (err) {
        console.error(`[CustomAssetRenderer] update() error in '${bp.id}':`, err);
      }
    }
    const st = (shot?.prop_state || "hook_idle").toLowerCase();
    const isCut = shot?.rig?.type === "cutaway_reveal";
    const moving = st === "action_build" || st === "tension_peak" || st === "twist_reveal";

    for (const e of entries) {
      if (e.visibleStates) {
        e.obj.visible = e.visibleStates.has(st);
        if (!e.obj.visible) continue;
      }
      if (e.isCutaway && isCut) continue;

      e.obj.position.copy(e.basePos);
      e.obj.rotation.copy(e.baseRot);
      if (e.anim === "bob") {
        e.obj.position.y += Math.sin(t * 2.8) * 0.14;
      } else if (e.anim === "spin_y") {
        e.obj.rotation.y = e.baseRot.y + t * 18.0;
      } else if (e.anim === "spin_x") {
        e.obj.rotation.x = e.baseRot.x + t * 12.0;
      } else if (e.anim === "sway_z") {
        e.obj.rotation.z = e.baseRot.z + Math.sin(t * 2.0) * 0.045;
      } else if (e.anim === "drive_x" && moving) {
        e.obj.position.x = e.basePos.x + (-1.4 + prog * 2.8);
      } else if (e.anim === "drive_x_fast" && moving) {
        e.obj.position.x = e.basePos.x + (-2.4 + prog * 4.8);
      } else if (e.anim === "lift_y") {
        e.obj.position.y = e.basePos.y + (moving ? prog * 1.1 : 0);
      } else if (e.anim === "pulse") {
        const s = 0.85 + Math.sin(t * 10.0) * 0.25;
        e.obj.scale.setScalar(s);
      }
    }
  };

  return {
    group: root,
    height: bp.height ?? 2.2,
    propWidth: bp.propWidth ?? 2.8,
    focusY: bp.focusY ?? 1.1,
    cutawayPanels,
    update,
  };
}

export function buildCustomHeroProp(
  assetId: string,
  _world: WorldName,
  parent: THREE.Object3D,
  basePos: THREE.Vector3
): HeroPropInstance | null {
  const bp = getCustomAsset(assetId);
  if (!bp) return null;

  const group = new THREE.Group();
  group.position.copy(basePos);
  const built = assembleCustomAssetGroup(bp);
  group.add(built.group);
  parent.add(group);

  const dynamicAnchors: Record<string, THREE.Vector3> = {};
  if (bp.anchors) {
    for (const [k, v] of Object.entries(bp.anchors)) {
      dynamicAnchors[k] = new THREE.Vector3(basePos.x + v[0], basePos.y + v[1], basePos.z + v[2]);
    }
  }
  const focusTarget = new THREE.Vector3(basePos.x, basePos.y + built.focusY, basePos.z);
  const _wp = new THREE.Vector3();

  // Mirror userData.mounts & userData.motionTarget onto outer heroProp.group for uniform lookup
  const syncUserData = () => {
    if (built.group.userData?.mounts) group.userData.mounts = built.group.userData.mounts;
    if (built.group.userData?.motionTarget) group.userData.motionTarget = built.group.userData.motionTarget;
  };
  syncUserData();

  return {
    id: assetId,
    group,
    basePos,
    height: built.height,
    propWidth: built.propWidth,
    focusTarget,
    dynamicAnchors,
    cutawayPanels: built.cutawayPanels,
    getWorldPos: () => {
      group.updateMatrixWorld(true);
      const mt = group.userData?.motionTarget;
      if (mt instanceof THREE.Object3D) {
        return mt.getWorldPosition(new THREE.Vector3());
      }
      return group.getWorldPosition(new THREE.Vector3());
    },
    update: (t, shot, prog) => {
      built.update(t, shot, prog);
      syncUserData();
      group.updateMatrixWorld(true);
      const mt = group.userData?.motionTarget;
      if (mt instanceof THREE.Object3D) {
        mt.getWorldPosition(_wp);
        focusTarget.set(_wp.x, _wp.y + built.focusY, _wp.z);
      } else {
        focusTarget.set(basePos.x, basePos.y + built.focusY, basePos.z);
      }
    },
  };
}
