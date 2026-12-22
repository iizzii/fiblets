// Declarative / Code-Driven Custom 3D Arena Renderer (powered by src/data/custom_arenas.json).
// Renders user-forged or Gemini-refined Three.js arenas inside ComedyWorld with full anchor support.
import * as THREE from "three";
import customArenasFile from "../../data/custom_arenas.json";
import type { Shot, WorldName } from "../../schema/episode.schema";
import type { BuiltWorld, V3 } from "./types";

export type CustomArenaBlueprint = {
  id: string;
  name: string;
  description?: string;
  story_type?: string;
  lighting?: string;
  sky_color?: string;
  ground_color?: string;
  is_indoor?: boolean;
  anchors?: Record<string, V3>;
  code: string;
};

export type CustomArenaInstance = {
  id: string;
  group: THREE.Group;
  def: CustomArenaBlueprint;
  world: BuiltWorld;
};

type CustomArenasRegistry = {
  version?: number;
  story_types?: string[];
  arenas: Record<string, CustomArenaBlueprint>;
};

const REGISTRY = customArenasFile as unknown as CustomArenasRegistry;

export function getCustomArena(
  arenaId: string,
  inlineArenas?: Record<string, CustomArenaBlueprint> | null
): CustomArenaBlueprint | null {
  return inlineArenas?.[arenaId] ?? REGISTRY?.arenas?.[arenaId] ?? null;
}

export const DEFAULT_ARENA_ANCHORS: Record<string, V3> = {
  surface_left: [-1.45, 0, 0.35],
  surface_right: [1.45, 0, 0.35],
  surface_center: [0, 0, 0.25],
  hero_prop: [0, 0, -1.35],
  world_cutaway: [0, 1.35, -0.8],
  upper_left: [-1.5, 2.2, -1.0],
  upper_right: [1.5, 2.2, -1.0],
  deck_left: [-1.4, 0, 0.4],
  deck_mid: [0, 0, 0.4],
  deck_right: [1.4, 0, 0.4],
  bridge_left: [-1.4, 0, 0.35],
  bridge_mid: [0, 0, 0.35],
  bridge_right: [1.4, 0, 0.35],
  tunnel_left: [-1.4, 0, 0.35],
  tunnel_right: [1.4, 0, 0.35],
  vault_front: [0, 0, -0.5],
};

function preserveArenaColors(mat: THREE.Material): void {
  const m = mat as THREE.MeshStandardMaterial & THREE.MeshLambertMaterial;
  if (!m || !("color" in m) || !(m.color instanceof THREE.Color)) return;
  if ("metalness" in m && typeof m.metalness === "number") {
    m.metalness = Math.min(m.metalness, 0.18);
    if ("roughness" in m && typeof m.roughness === "number") {
      m.roughness = Math.max(0.35, m.roughness);
    }
  }
  if ("emissive" in m && m.emissive instanceof THREE.Color) {
    const existing = m.emissive.r + m.emissive.g + m.emissive.b;
    if (existing < 0.05) {
      if (m.map && "emissiveMap" in m && !m.emissiveMap) {
        m.emissiveMap = m.map;
      }
      m.emissive.copy(m.color);
      m.emissiveIntensity = Math.max(m.emissiveIntensity || 0, m.map ? 0.2 : 0.22);
    }
  }
}

export function buildCustomArenaInstance(
  arenaId: string,
  worldName: WorldName,
  parent: THREE.Group,
  inlineArenas?: Record<string, CustomArenaBlueprint> | null
): CustomArenaInstance | null {
  const bp = getCustomArena(arenaId, inlineArenas);
  if (!bp) return null;

  const root = new THREE.Group();
  root.name = `custom_arena_${bp.id}`;

  // Clean base ground plane so actors never float over void
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: bp.ground_color || "#334155" })
  );
  ground.position.y = -0.01;
  ground.receiveShadow = true;
  root.add(ground);

  let codeUpdate: ((t: number, shot: Shot, prog: number) => void) | null = null;
  if (bp.code && bp.code.trim()) {
    try {
      const fn = new Function("THREE", "root", bp.code);
      const out = fn(THREE, root);
      if (out instanceof THREE.Object3D && out !== root) {
        root.add(out);
      } else if (out && typeof out === "object") {
        if (out.object instanceof THREE.Object3D && out.object !== root) root.add(out.object);
        if (typeof out.update === "function") codeUpdate = out.update;
      }
      if (!codeUpdate && typeof root.userData?.update === "function") {
        codeUpdate = root.userData.update;
      }
      root.traverse((c) => {
        if (c instanceof THREE.Mesh && c !== ground) {
          c.castShadow = true;
          c.receiveShadow = true;
          const mats = Array.isArray(c.material) ? c.material : [c.material];
          mats.forEach((mt) => mt && preserveArenaColors(mt));
        }
      });
    } catch (err) {
      console.error(`[CustomArenaRenderer] Error executing arena '${bp.id}':`, err);
    }
  }

  // Normalize update callback onto root.userData.update so callers can invoke group.userData.update?.(t, shot, prog)
  const safeUpdate = (t: number, shot: Shot, prog: number) => {
    if (codeUpdate) {
      try {
        codeUpdate(t, shot, prog);
      } catch (err) {
        console.error(`[CustomArenaRenderer] update() error in '${bp.id}':`, err);
      }
    }
  };
  root.userData.update = safeUpdate;

  parent.add(root);

  const mergedAnchors: Record<string, V3> = {
    ...DEFAULT_ARENA_ANCHORS,
    ...(bp.anchors || {}),
  };

  const world: BuiltWorld = {
    name: worldName,
    isIndoor: Boolean(bp.is_indoor),
    anchors: mergedAnchors,
    thermalTargets: [],
    cutawayPanels: [],
    update: safeUpdate,
  };

  return { id: bp.id, group: root, def: bp, world };
}

export function buildCustomArena(
  arenaId: string,
  worldName: WorldName,
  parent: THREE.Group,
  inlineArenas?: Record<string, CustomArenaBlueprint> | null
): BuiltWorld | null {
  return buildCustomArenaInstance(arenaId, worldName, parent, inlineArenas)?.world ?? null;
}
