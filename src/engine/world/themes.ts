// 16 Parameterized Visual Themes for Anti-Sameness Rendering.
// Each theme drives sky gradient, fog, directional sun angle/tint, shadow lift,
// wall/floor material tint, and post-process color grade.
import type { LightingPreset, VisualThemeId } from "../../schema/episode.schema";
import { LIGHTS, LOOK, type C3, type LightPreset, type WorldLook } from "./lights";
import { GRADES, type GradeParams } from "./grade";

export type VisualThemeSpec = {
  id: VisualThemeId;
  label: string;
  baseLighting: LightingPreset;
  lightOverrides: Partial<LightPreset>;
  lookOverrides: Partial<WorldLook>;
  gradeOverrides: Partial<GradeParams>;
  wallTint: string;
  floorTint: string;
  undergroundTint?: string;
  accentColor: string;
};

const T = (
  id: VisualThemeId,
  label: string,
  baseLighting: LightingPreset,
  wallTint: string,
  floorTint: string,
  accentColor: string,
  lightOverrides: Partial<LightPreset>,
  lookOverrides: Partial<WorldLook>,
  gradeOverrides: Partial<GradeParams>,
  undergroundTint?: string
): VisualThemeSpec => ({
  id,
  label,
  baseLighting,
  lightOverrides,
  lookOverrides,
  gradeOverrides,
  wallTint,
  floorTint,
  undergroundTint,
  accentColor,
});

export const VISUAL_THEMES: Record<VisualThemeId, VisualThemeSpec> = {
  noir_night_heist: T(
    "noir_night_heist",
    "Noir Night Heist",
    "night_moon",
    "#6d799e",
    "#57617d",
    "#f5b942",
    {
      az: 32,
      el: 34,
      lit: [1.35, 1.18, 0.92],
      shade: [0.14, 0.16, 0.34],
      lift: [0.04, 0.05, 0.15],
      sunCol: "#ffdca0",
      sunI: 2.5,
      fog: "#1d274f",
      fogNear: 14,
      fogFar: 160,
      sky: "#3b4c8a",
      ground: "#222742",
    },
    {
      sky: { c: ["#2a376b", "#1d2854", "#151e42", "#0e1530", "#080c1c"], e: [0, 5, 14, 24, 42] },
      sat: 1.14,
      bounce: [0.02, 0.015, 0.03],
    },
    {
      ky: [0, 0.075, 0.21, 0.5, 0.79, 0.93, 1],
      sat: [1.06, 1.16, 1.12],
      tintS: [0.026, -0.002],
      tintH: [-0.01, 0.008],
      vig: [0.28, 0.35],
    }
  ),

  noir_night_raid: T(
    "noir_night_raid",
    "Noir Night Air Raid",
    "night_moon",
    "#5f6988",
    "#474e66",
    "#ffb347",
    {
      az: 18,
      el: 26,
      lit: [1.28, 1.12, 1.05],
      shade: [0.13, 0.14, 0.31],
      lift: [0.05, 0.05, 0.16],
      sunCol: "#e6d4b5",
      sunI: 2.4,
      fog: "#25294d",
      fogNear: 16,
      fogFar: 175,
      sky: "#454b82",
      ground: "#2c2838",
    },
    {
      sky: { c: ["#4d436e", "#353363", "#23254f", "#171a3b", "#0b0d24"], e: [0, 4, 12, 22, 42] },
      sat: 1.08,
      bounce: [0.03, 0.016, 0.01],
    },
    {
      ky: [0, 0.08, 0.22, 0.51, 0.78, 0.92, 1],
      sat: [1.04, 1.1, 1.1],
      tintS: [0.028, 0.002],
      tintH: [-0.008, 0.006],
      vig: [0.3, 0.34],
    }
  ),

  red_canyon_day: T(
    "red_canyon_day",
    "Red Canyon Sunlit Day",
    "day",
    "#ffd8b8",
    "#f7d0b2",
    "#ff7b3b",
    {
      az: 74,
      el: 48,
      lit: [1.62, 1.46, 1.24],
      shade: [0.3, 0.28, 0.38],
      lift: [0.05, 0.06, 0.12],
      sunCol: "#fff0d4",
      sunI: 2.9,
      fog: "#b4ceec",
      fogNear: 25,
      fogFar: 290,
    },
    {
      sky: { c: ["#b8d0ec", "#8ebae8", "#5792dc", "#3e7cd4", "#2762c2"], e: [0, 3, 8, 16, 40] },
      sat: 1.12,
      bounce: [0.03, 0.012, 0.0],
    },
    {
      sat: [1.02, 1.1, 1.04],
      tintH: [-0.006, 0.004],
      vig: [0.12, 0.46],
    }
  ),

  muddy_trench_amber: T(
    "muddy_trench_amber",
    "Muddy Trench Golden Amber",
    "golden",
    "#e3cfb2",
    "#c9b293",
    "#ff9f43",
    {
      az: 14,
      el: 14,
      lit: [1.56, 0.88, 0.44],
      shade: [0.22, 0.21, 0.32],
      lift: [0.05, 0.05, 0.14],
      sunCol: "#ffbe73",
      sunI: 4.4,
      fog: "#d99d73",
      fogNear: 22,
      fogFar: 220,
    },
    {
      sky: { c: ["#eab078", "#d4936a", "#b0746c", "#7c5b74", "#4d4368"], e: [0, 4, 10, 20, 40] },
      sat: 1.12,
      bounce: [0.045, 0.025, 0.005],
    },
    {
      ky: [0, 0.09, 0.24, 0.54, 0.81, 0.94, 1],
      sat: [1.02, 1.12, 1.14],
      tintS: [0.018, 0.004],
      tintH: [-0.014, 0.008],
      vig: [0.22, 0.38],
    }
  ),

  vintage_brass_1854: T(
    "vintage_brass_1854",
    "Vintage Brass & Mahogany 1854",
    "indoor_warm",
    "#e8c9a5",
    "#c79f79",
    "#d49b38",
    {
      az: 54,
      el: 40,
      lit: [1.62, 1.36, 1.04],
      shade: [0.34, 0.27, 0.33],
      lift: [0.06, 0.045, 0.08],
      sunCol: "#ffe0b2",
      sunI: 2.75,
      fog: "#dfc09b",
      fogNear: 16,
      fogFar: 115,
      sky: "#ffe1ba",
      ground: "#78533d",
    },
    {
      sky: { c: ["#edd0a6", "#d9b58d", "#b5957e", "#7e7075", "#4c4c63"], e: [0, 5, 12, 22, 42] },
      sat: 1.06,
      bounce: [0.04, 0.024, 0.006],
    },
    {
      ky: [0, 0.095, 0.26, 0.57, 0.82, 0.94, 1],
      sat: [0.98, 1.08, 1.04],
      tintS: [0.008, 0.008],
      tintM: [-0.008, 0.006],
      tintH: [-0.01, 0.006],
      vig: [0.2, 0.4],
    }
  ),

  modern_steel_storm: T(
    "modern_steel_storm",
    "Modern Steel Overcast Storm",
    "office_cool",
    "#c4d4e6",
    "#a8b8cc",
    "#38bdf8",
    {
      az: 62,
      el: 54,
      lit: [1.38, 1.48, 1.62],
      shade: [0.24, 0.29, 0.42],
      lift: [0.05, 0.07, 0.14],
      sunCol: "#dceeff",
      sunI: 2.45,
      fog: "#8ba6c7",
      fogNear: 18,
      fogFar: 195,
      sky: "#c7dcf2",
      ground: "#5c6c82",
    },
    {
      sky: { c: ["#8ba6c7", "#6f8cb3", "#526f99", "#39527a", "#233659"], e: [0, 4, 10, 20, 40] },
      sat: 1.06,
      bounce: [0.0, 0.015, 0.035],
    },
    {
      ky: [0, 0.095, 0.27, 0.58, 0.83, 0.95, 1],
      sat: [1.0, 1.06, 1.05],
      tintS: [0.02, -0.002],
      tintM: [0.008, -0.003],
      tintH: [0.01, -0.002],
      vig: [0.18, 0.42],
    }
  ),

  ocean_storm_teal: T(
    "ocean_storm_teal",
    "Ocean Storm Emerald Teal",
    "office_cool",
    "#b8dbd6",
    "#8fbdb8",
    "#2dd4bf",
    {
      az: 48,
      el: 40,
      lit: [1.32, 1.54, 1.5],
      shade: [0.18, 0.3, 0.38],
      lift: [0.04, 0.08, 0.13],
      sunCol: "#d8fff8",
      sunI: 2.55,
      fog: "#6da1a8",
      fogNear: 20,
      fogFar: 210,
      sky: "#b2dde0",
      ground: "#325866",
    },
    {
      sky: { c: ["#7eb3b8", "#5f98a3", "#40778a", "#29556b", "#17374d"], e: [0, 4, 10, 20, 40] },
      sat: 1.12,
      bounce: [0.0, 0.025, 0.03],
    },
    {
      sat: [1.04, 1.12, 1.06],
      tintS: [0.018, -0.008],
      tintM: [0.004, -0.006],
      vig: [0.2, 0.4],
    }
  ),

  tropical_dusk_sea: T(
    "tropical_dusk_sea",
    "Tropical Coral Dusk",
    "golden",
    "#ffd1c4",
    "#d4bfa9",
    "#fb7185",
    {
      az: 12,
      el: 10,
      lit: [1.58, 0.92, 0.72],
      shade: [0.22, 0.18, 0.38],
      lift: [0.06, 0.04, 0.16],
      sunCol: "#ffb5a8",
      sunI: 4.1,
      fog: "#e89f9b",
      fogNear: 30,
      fogFar: 260,
      sky: "#ffc4b8",
      ground: "#48594f",
    },
    {
      sky: { c: ["#ffb5a2", "#f58e8e", "#cb6d8e", "#8e5185", "#52356b"], e: [0, 4, 11, 22, 42] },
      sat: 1.15,
      bounce: [0.04, 0.015, 0.02],
    },
    {
      ky: [0, 0.09, 0.25, 0.56, 0.82, 0.94, 1],
      sat: [1.04, 1.14, 1.12],
      tintS: [0.022, 0.004],
      tintH: [-0.01, 0.012],
      vig: [0.18, 0.42],
    }
  ),

  war_room_blueprints: T(
    "war_room_blueprints",
    "War Room Cyan Blueprints",
    "night_moon",
    "#8da8cc",
    "#677b99",
    "#22d3ee",
    {
      az: 44,
      el: 48,
      lit: [1.18, 1.44, 1.65],
      shade: [0.16, 0.21, 0.39],
      lift: [0.04, 0.07, 0.16],
      sunCol: "#c4f1ff",
      sunI: 2.5,
      fog: "#243b61",
      fogNear: 14,
      fogFar: 120,
      sky: "#82b7e8",
      ground: "#26344d",
    },
    {
      sky: { c: ["#34527d", "#243e66", "#1a2f52", "#11203d", "#091329"], e: [0, 4, 12, 22, 42] },
      sat: 1.14,
      bounce: [0.0, 0.022, 0.045],
    },
    {
      sat: [1.04, 1.12, 1.08],
      tintS: [0.024, -0.004],
      tintH: [0.012, -0.004],
      vig: [0.24, 0.38],
    }
  ),

  bright_pop_day: T(
    "bright_pop_day",
    "Bright Pop Commercial Day",
    "day",
    "#fff6eb",
    "#f2ece4",
    "#f43f5e",
    {
      az: 78,
      el: 52,
      lit: [1.66, 1.58, 1.46],
      shade: [0.36, 0.35, 0.44],
      lift: [0.07, 0.07, 0.12],
      sunCol: "#fffaf0",
      sunI: 2.95,
      fog: "#cbe3ff",
      fogNear: 30,
      fogFar: 320,
    },
    {
      sky: { c: ["#cbe3ff", "#9ec9fa", "#63a3ec", "#3d85db", "#2368c7"], e: [0, 3, 8, 16, 40] },
      sat: 1.18,
      bounce: [0.02, 0.02, 0.02],
    },
    {
      ky: [0, 0.115, 0.31, 0.62, 0.85, 0.96, 1],
      sat: [1.05, 1.16, 1.08],
      tintS: [0.008, 0.0],
      vig: [0.08, 0.5],
    }
  ),

  mall_neon_crisp: T(
    "mall_neon_crisp",
    "Mall Neon Violet & Cyan",
    "office_cool",
    "#dde3f5",
    "#c9d0e8",
    "#a855f7",
    {
      az: 66,
      el: 50,
      lit: [1.46, 1.44, 1.66],
      shade: [0.29, 0.25, 0.44],
      lift: [0.07, 0.05, 0.15],
      sunCol: "#f0e8ff",
      sunI: 2.7,
      fog: "#c7cef2",
      fogNear: 18,
      fogFar: 135,
    },
    {
      sky: { c: ["#d9d4ff", "#b5b8f7", "#8793e8", "#5b6bd4", "#3b47b3"], e: [0, 4, 10, 20, 40] },
      sat: 1.14,
      bounce: [0.025, 0.01, 0.04],
    },
    {
      sat: [1.04, 1.12, 1.08],
      tintS: [0.02, 0.006],
      tintH: [0.01, 0.004],
      vig: [0.14, 0.45],
    }
  ),

  sunny_suburb_vs_factory: T(
    "sunny_suburb_vs_factory",
    "Split Suburb vs Warm Factory",
    "day",
    "#d8f5d2",
    "#b8e3b0",
    "#22c55e",
    {
      az: 72,
      el: 46,
      lit: [1.56, 1.52, 1.32],
      shade: [0.3, 0.3, 0.38],
      lift: [0.05, 0.06, 0.1],
      sunCol: "#fff4d9",
      sunI: 2.85,
      fog: "#c5e2f5",
      fogNear: 24,
      fogFar: 260,
    },
    {
      sky: { c: ["#c5e5f7", "#9cd1f2", "#62ace8", "#3b88d6", "#2369bd"], e: [0, 3, 8, 16, 40] },
      sat: 1.12,
      bounce: [0.02, 0.03, 0.01],
    },
    {
      sat: [1.02, 1.1, 1.05],
      tintS: [0.01, 0.002],
      vig: [0.14, 0.44],
    },
    "#f0a45d"
  ),

  luxury_lounge_gold: T(
    "luxury_lounge_gold",
    "Luxury VIP Gold Lounge",
    "indoor_warm",
    "#f2dec2",
    "#d4b58e",
    "#fbbf24",
    {
      az: 58,
      el: 42,
      lit: [1.62, 1.42, 1.06],
      shade: [0.3, 0.25, 0.34],
      lift: [0.06, 0.045, 0.09],
      sunCol: "#ffdf9e",
      sunI: 2.8,
      fog: "#e8cba5",
      fogNear: 16,
      fogFar: 120,
    },
    {
      sky: { c: ["#f2d3a2", "#deb278", "#bd8f5e", "#876352", "#4d383d"], e: [0, 5, 12, 22, 42] },
      sat: 1.12,
      bounce: [0.045, 0.028, 0.005],
    },
    {
      sat: [1.02, 1.12, 1.1],
      tintS: [0.014, 0.005],
      tintH: [-0.012, 0.008],
      vig: [0.18, 0.42],
    }
  ),

  cargo_industrial_blue: T(
    "cargo_industrial_blue",
    "Cargo Bay Industrial Blue",
    "office_cool",
    "#b8cde0",
    "#96adc4",
    "#60a5fa",
    {
      az: 64,
      el: 48,
      lit: [1.4, 1.48, 1.56],
      shade: [0.26, 0.31, 0.44],
      lift: [0.05, 0.07, 0.14],
      sunCol: "#e3f0ff",
      sunI: 2.65,
      fog: "#99b6d4",
      fogNear: 18,
      fogFar: 145,
    },
    {
      sky: { c: ["#a9c5e0", "#82a7cf", "#5a84ba", "#3a629c", "#214278"], e: [0, 4, 10, 20, 40] },
      sat: 1.06,
      bounce: [0.01, 0.018, 0.035],
    },
    {
      sat: [1.02, 1.06, 1.02],
      tintS: [0.018, -0.002],
      tintM: [0.006, 0.0],
      vig: [0.16, 0.44],
    }
  ),

  cobalt_lake_cutaway: T(
    "cobalt_lake_cutaway",
    "Cobalt Spillway Cutaway",
    "day",
    "#c9e4f5",
    "#a8cde6",
    "#0ea5e9",
    {
      az: 70,
      el: 50,
      lit: [1.48, 1.54, 1.58],
      shade: [0.24, 0.31, 0.44],
      lift: [0.04, 0.07, 0.14],
      sunCol: "#e8f8ff",
      sunI: 2.85,
      fog: "#8ec6eb",
      fogNear: 24,
      fogFar: 280,
    },
    {
      sky: { c: ["#9ed2f2", "#6fb7ea", "#4094de", "#2572c7", "#1451a6"], e: [0, 3, 8, 16, 40] },
      sat: 1.15,
      bounce: [0.0, 0.025, 0.045],
    },
    {
      sat: [1.04, 1.14, 1.08],
      tintS: [0.016, -0.004],
      tintH: [0.008, -0.002],
      vig: [0.12, 0.46],
    }
  ),

  emerald_morning_park: T(
    "emerald_morning_park",
    "Emerald Morning Park",
    "day",
    "#d4f2d8",
    "#b0dfb8",
    "#10b981",
    {
      az: 66,
      el: 38,
      lit: [1.54, 1.58, 1.34],
      shade: [0.27, 0.32, 0.36],
      lift: [0.05, 0.07, 0.11],
      sunCol: "#fff6dc",
      sunI: 2.85,
      fog: "#bde3d4",
      fogNear: 26,
      fogFar: 260,
    },
    {
      sky: { c: ["#cdebd8", "#9ed9d1", "#65b8cf", "#3e91c4", "#236bab"], e: [0, 3, 9, 18, 40] },
      sat: 1.14,
      bounce: [0.015, 0.035, 0.015],
    },
    {
      sat: [1.02, 1.12, 1.04],
      tintS: [0.008, -0.004],
      tintM: [0.0, -0.002],
      vig: [0.11, 0.48],
    }
  ),
};

export type ResolvedTheme = {
  id: VisualThemeId;
  light: LightPreset;
  look: WorldLook;
  grade: GradeParams;
  wallTint: string;
  floorTint: string;
  undergroundTint?: string;
  accentColor: string;
};

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpHex(hexA: string, hexB: string, t: number): string {
  const parse = (h: string): [number, number, number] => {
    const clean = h.replace("#", "");
    const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, "$1$1") : clean, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const [r1, g1, b1] = parse(hexA);
  const [r2, g2, b2] = parse(hexB);
  const toHex = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${toHex(lerpNum(r1, r2, t))}${toHex(lerpNum(g1, g2, t))}${toHex(lerpNum(b1, b2, t))}`;
}

function lerpTuple3(a: C3, b: C3, t: number): C3 {
  return [lerpNum(a[0], b[0], t), lerpNum(a[1], b[1], t), lerpNum(a[2], b[2], t)];
}

function lerpTuple2(a: [number, number], b: [number, number], t: number): [number, number] {
  return [lerpNum(a[0], b[0], t), lerpNum(a[1], b[1], t)];
}

export function resolveVisualTheme(
  themeId: string | undefined,
  activeLighting: LightingPreset,
  episodeLighting?: LightingPreset
): ResolvedTheme {
  const spec = VISUAL_THEMES[themeId as VisualThemeId];
  const lightingKey: LightingPreset = activeLighting || spec?.baseLighting || "day";
  const baseLight = LIGHTS[lightingKey];
  const baseLook = LOOK[lightingKey];
  const baseGrade = GRADES[lightingKey];

  // If theme doesn't exist, still give crisp defaults for lightingKey
  if (!spec) {
    return {
      id: "red_canyon_day",
      light: baseLight,
      look: baseLook,
      grade: baseGrade,
      wallTint: "#ffffff",
      floorTint: "#ffffff",
      accentColor: "#6366f1",
    };
  }

  // Blend strength:
  // - 1.0 when activeLighting matches spec.baseLighting
  // - 0.72 when activeLighting matches the episode's primary lighting (keeps signature theme even if episode.lighting differs)
  // - 0.38 on explicit dramatic shot overrides (e.g. night_moon/golden) so time-of-day shifts stay bold while preserving palette cohesion
  const blend =
    !activeLighting || activeLighting === spec.baseLighting
      ? 1.0
      : episodeLighting && activeLighting === episodeLighting
        ? 0.72
        : 0.38;

  if (blend >= 0.99) {
    return {
      id: spec.id,
      light: { ...baseLight, ...spec.lightOverrides },
      look: {
        ...baseLook,
        ...spec.lookOverrides,
        sky: spec.lookOverrides.sky ?? baseLook.sky,
        cloud: spec.lookOverrides.cloud ?? baseLook.cloud,
        bounce: (spec.lookOverrides.bounce ?? baseLook.bounce) as C3,
      },
      grade: { ...baseGrade, ...spec.gradeOverrides },
      wallTint: spec.wallTint,
      floorTint: spec.floorTint,
      undergroundTint: spec.undergroundTint,
      accentColor: spec.accentColor,
    };
  }

  const lo = spec.lightOverrides;
  const lk = spec.lookOverrides;
  const go = spec.gradeOverrides;
  const isDarkOverride = lightingKey === "night_moon" && spec.baseLighting !== "night_moon";
  const skyBlend = isDarkOverride ? 0.2 : blend * 0.75;

  const blendedLight: LightPreset = {
    ...baseLight,
    sky: lo.sky ? lerpHex(baseLight.sky, lo.sky, skyBlend) : baseLight.sky,
    ground: lo.ground ? lerpHex(baseLight.ground, lo.ground, blend * 0.6) : baseLight.ground,
    sunCol: lo.sunCol ? lerpHex(baseLight.sunCol, lo.sunCol, blend * 0.55) : baseLight.sunCol,
    fog: lo.fog ? lerpHex(baseLight.fog, lo.fog, skyBlend) : baseLight.fog,
    lit: lo.lit ? lerpTuple3(baseLight.lit, lo.lit, blend * 0.55) : baseLight.lit,
    shade: lo.shade ? lerpTuple3(baseLight.shade, lo.shade, blend * 0.55) : baseLight.shade,
    lift: lo.lift ? lerpTuple3(baseLight.lift, lo.lift, blend * 0.5) : baseLight.lift,
  };

  const blendedSky = lk.sky
    ? {
        c: baseLook.sky.c.map((hex, i) => lerpHex(hex, lk.sky!.c[i] ?? hex, skyBlend)),
        e: baseLook.sky.e,
      }
    : baseLook.sky;

  const blendedLook: WorldLook = {
    ...baseLook,
    sky: blendedSky,
    cloud: lk.cloud ? lerpHex(baseLook.cloud, lk.cloud, skyBlend) : baseLook.cloud,
    sat: lk.sat !== undefined ? lerpNum(baseLook.sat, lk.sat, blend * 0.65) : baseLook.sat,
    bounce: lk.bounce ? lerpTuple3(baseLook.bounce, lk.bounce as C3, blend * 0.65) : baseLook.bounce,
  };

  const blendedGrade: GradeParams = {
    ...baseGrade,
    exp: go.exp !== undefined ? lerpNum(baseGrade.exp, go.exp, blend * 0.45) : baseGrade.exp,
    con: go.con !== undefined ? lerpNum(baseGrade.con, go.con, blend * 0.6) : baseGrade.con,
    sat: go.sat !== undefined ? lerpNum(baseGrade.sat, go.sat, blend * 0.65) : baseGrade.sat,
    vib: go.vib !== undefined ? lerpNum(baseGrade.vib, go.vib, blend * 0.65) : baseGrade.vib,
    lift: go.lift ? lerpTuple3(baseGrade.lift, go.lift, blend * 0.55) : baseGrade.lift,
    gam: go.gam ? lerpTuple3(baseGrade.gam, go.gam, blend * 0.55) : baseGrade.gam,
    gain: go.gain ? lerpTuple3(baseGrade.gain, go.gain, blend * 0.55) : baseGrade.gain,
    shTint: go.shTint ? lerpTuple3(baseGrade.shTint, go.shTint, blend * 0.65) : baseGrade.shTint,
    hiTint: go.hiTint ? lerpTuple3(baseGrade.hiTint, go.hiTint, blend * 0.65) : baseGrade.hiTint,
    vig: go.vig ? lerpTuple2(baseGrade.vig, go.vig, blend * 0.5) : baseGrade.vig,
  };

  return {
    id: spec.id,
    light: blendedLight,
    look: blendedLook,
    grade: blendedGrade,
    wallTint: spec.wallTint,
    floorTint: spec.floorTint,
    undergroundTint: spec.undergroundTint,
    accentColor: spec.accentColor,
  };
}
