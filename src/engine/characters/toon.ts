// Modular 2D bean-head cast renderer (Ricks Clips Viral Storytelling Mode).
// Preserves measured proportions from references/reports/characters.md:
//   - ~3.5 head-heights tall, legs 1.4 HH, stick limbs ~0.055 W with ink-dot hands
//   - Bean head (h/w ~0.93, narrower chin, pointier crown, seeded asymmetry)
//   - Dark plum character ink #241726, thicker on bottom/shadow side via inkRing()
//   - Faces bright (~0.93), NO blush, NO eye highlights (unless explicit eye_glint gag_fx)
//   - Modular outfits (8), hats (9), facial hair (3), glasses (4), expressions (10), action poses (13), gag FX
// Design space: 600 x 1000 units, soles at y = 975.
import type {
  ActionPose,
  CastRole,
  Expression,
  GagFxType,
  MouthMood,
  OutfitId,
} from "../../schema/episode.schema";

export const INK = "#241726";
export const SKIN = "#ffe2c2";
const WHITE = "#ffffff";
const MOUTH = "#5a1e28";
const TONGUE = "#e86e78";

type C3 = [number, number, number];
type P2 = [number, number];

const SH_SKIN: C3 = [0.96, 0.86, 0.84];
const SH_CLOTH: C3 = [0.64, 0.66, 0.74];
const SH_HAIR: C3 = [0.68, 0.65, 0.74];

export type MouthState = "closed" | "mid" | "wide";

type OutfitPalette = { top: string; pants: string; shoes: string; accent: string; hair: string };

const OUTFIT_PALETTES: Record<OutfitId, OutfitPalette> = {
  prison_jumpsuit: { top: "#e6732c", pants: "#cf6220", shoes: "#2b252e", accent: "#f8ead8", hair: "#3d2a25" },
  guard_uniform: { top: "#2f446b", pants: "#253147", shoes: "#1f1822", accent: "#e8c454", hair: "#4a3832" },
  rail_engineer: { top: "#426a9c", pants: "#324c70", shoes: "#4d3228", accent: "#d94338", hair: "#5a3d2b" },
  tycoon_suit: { top: "#343a47", pants: "#292d38", shoes: "#1f1822", accent: "#f7f4ec", hair: "#5f5856" },
  soldier_olive: { top: "#5f6e45", pants: "#4d5938", shoes: "#3b2c24", accent: "#c7b278", hair: "#47352c" },
  soldier_grey: { top: "#6f7782", pants: "#565d66", shoes: "#241e26", accent: "#c9433c", hair: "#4f443e" },
  lab_coat: { top: "#edf1f5", pants: "#3d4a5c", shoes: "#2a2530", accent: "#4399a1", hair: "#362b30" },
  civilian_hoodie: { top: "#3f7e82", pants: "#383d46", shoes: "#241726", accent: "#d9e6e4", hair: "#3e2b26" },
  victorian_inventor: { top: "#4a332b", pants: "#332824", shoes: "#1f1818", accent: "#f5ecd8", hair: "#5e4638" },
  pilot_bomber: { top: "#6b472d", pants: "#4f4335", shoes: "#281e18", accent: "#e8d2a6", hair: "#382822" },
  sailor_navy: { top: "#f0f4f8", pants: "#25385c", shoes: "#1e222b", accent: "#254b8c", hair: "#4a3832" },
  athlete_track: { top: "#2563eb", pants: "#1e3a8a", shoes: "#f8fafc", accent: "#fde047", hair: "#2b211e" },
  chef_server: { top: "#f8fafc", pants: "#27272a", shoes: "#18181b", accent: "#e11d48", hair: "#3d2a25" },
  white_robe: { top: "#f8fafc", pants: "#f1f5f9", shoes: "#785a40", accent: "#cbd5e1", hair: "#3d2a25" },
  white_robe_dirty: { top: "#e6dfd0", pants: "#c7bca5", shoes: "#4a3322", accent: "#5c3d24", hair: "#3d2a25" },
  cottage_dress: { top: "#8c3b32", pants: "#722d26", shoes: "#3b2820", accent: "#f8fafc", hair: "#3b281c" },
  emerald_gown: { top: "#0f766e", pants: "#0b544e", shoes: "#1f1818", accent: "#facc15", hair: "#2b1d14" },
  navy_blazer: { top: "#1e3a8a", pants: "#172554", shoes: "#18181b", accent: "#f8fafc", hair: "#2b1d14" },
  saree_crimson: { top: "#b91c1c", pants: "#991b1b", shoes: "#451a03", accent: "#f59e0b", hair: "#1c120d" },
  saree_teal: { top: "#0e7490", pants: "#155e75", shoes: "#451a03", accent: "#fbbf24", hair: "#1c120d" },
  kurti_saffron: { top: "#d97706", pants: "#fef3c7", shoes: "#451a03", accent: "#0d9488", hair: "#1c120d" },
  pink_casual_dress: { top: "#db2777", pants: "#be185d", shoes: "#27272a", accent: "#fdf2f8", hair: "#2b1d14" },
  lavender_evening: { top: "#7c3aed", pants: "#6d28d9", shoes: "#1e1b4b", accent: "#f5f3ff", hair: "#2b1d14" },
  royal_guard: { top: "#1b2a4a", pants: "#142038", shoes: "#17141a", accent: "#eab308", hair: "#2e221b" },
  king_royal_robe: { top: "#991b1b", pants: "#7f1d1d", shoes: "#3b1d14", accent: "#facc15", hair: "#4a382b" },
  baroque_minister: { top: "#1e2952", pants: "#161f3d", shoes: "#18181b", accent: "#f59e0b", hair: "#5c4a3d" },
  pharaoh_regalia: { top: "#f8f4e8", pants: "#efe6d0", shoes: "#b4782c", accent: "#eab308", hair: "#1a1412" },
  egyptian_tunic: { top: "#f3ead8", pants: "#e2d4b8", shoes: "#785334", accent: "#0d9488", hair: "#1f1814" },
  persian_general: { top: "#7c2d12", pants: "#431407", shoes: "#271811", accent: "#d97706", hair: "#1f1612" },
  roman_toga_purple: { top: "#faf6ee", pants: "#ede4d3", shoes: "#6b4423", accent: "#7e22ce", hair: "#2b2019" },
  pirate_captain: { top: "#7f1d1d", pants: "#27272a", shoes: "#1c1917", accent: "#f59e0b", hair: "#261c16" },
  astronaut_spacesuit: { top: "#f1f5f9", pants: "#e2e8f0", shoes: "#475569", accent: "#2563eb", hair: "#47392e" },
  realtor_80s_suit: { top: "#0f766e", pants: "#115e59", shoes: "#1e293b", accent: "#facc15", hair: "#3d2b1f" },
  maharaja_sherwani: { top: "#fdf6e3", pants: "#fef3c7", shoes: "#991b1b", accent: "#eab308", hair: "#1c120d" },
  roman_centurion: { top: "#b91c1c", pants: "#7f1d1d", shoes: "#5c3a21", accent: "#cbd5e1", hair: "#2b2019" },
  imperial_hanfu: { top: "#d97706", pants: "#991b1b", shoes: "#1c1917", accent: "#facc15", hair: "#1a1412" },
};

const rad = (d: number) => (d * Math.PI) / 180;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

export const mul = (c: string, m: C3) => {
  const n = parseInt(c.slice(1), 16);
  const ch = (v: number, k: number) => Math.min(255, Math.round(v * k)).toString(16).padStart(2, "0");
  return `#${ch((n >> 16) & 255, m[0])}${ch((n >> 8) & 255, m[1])}${ch(n & 255, m[2])}`;
};

export const shade = (c: string, k: number) => mul(c, [k, k, k]);

export const mix = (a: string, b: string, t: number) => {
  const A = parseInt(a.slice(1), 16);
  const B = parseInt(b.slice(1), 16);
  const ch = (s: number) =>
    Math.round(((A >> s) & 255) * (1 - t) + ((B >> s) & 255) * t)
      .toString(16)
      .padStart(2, "0");
  return `#${ch(16)}${ch(8)}${ch(0)}`;
};

const rnd = (seed: number, k: number) => {
  const x = Math.sin(seed * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const rotPts = (pts: P2[], a: number, cx: number, cy: number): P2[] =>
  pts.map(([x, y]) => [
    cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a),
    cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a),
  ]);

const rotAbout = (q: P2, a: number, c: P2): P2 => rotPts([q], a, c[0], c[1])[0];

const curve = (a: P2, k: P2, b: P2, n = 10): P2[] => {
  const c: P2 = [2 * k[0] - (a[0] + b[0]) / 2, 2 * k[1] - (a[1] + b[1]) / 2];
  const out: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const s = 1 - t;
    out.push([s * s * a[0] + 2 * s * t * c[0] + t * t * b[0], s * s * a[1] + 2 * s * t * c[1] + t * t * b[1]]);
  }
  return out;
};

const ellPts = (cx: number, cy: number, rx: number, ry: number, a0 = 0, a1 = 360, rot = 0, n = 48): P2[] => {
  const r = rad(rot);
  const pts: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const a = rad(a0 + ((a1 - a0) * i) / n);
    const x = rx * Math.cos(a);
    const y = ry * Math.sin(a);
    pts.push([cx + x * Math.cos(r) - y * Math.sin(r), cy + x * Math.sin(r) + y * Math.cos(r)]);
  }
  return pts;
};

export class Pen {
  g: CanvasRenderingContext2D;
  ol = 12;
  rot: number[] | null = null;

  constructor(g: CanvasRenderingContext2D) {
    this.g = g;
  }

  P(x: number, y: number): P2 {
    if (!this.rot) return [x, y];
    const r = this.rot;
    const a = r[0];
    const cx = r[1];
    const cy = r[2];
    const dx = r.length > 3 ? r[3] : 0;
    const dy = r.length > 4 ? r[4] : 0;
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [cx + (x - cx) * c - (y - cy) * s + dx, cy + (x - cx) * s + (y - cy) * c + dy];
  }

  path(pts: P2[], close: boolean) {
    const g = this.g;
    g.beginPath();
    pts.forEach((p, i) => {
      const [x, y] = this.P(p[0], p[1]);
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    });
    if (close) g.closePath();
  }

  poly(pts: P2[], fill: string | null, ol?: number) {
    const g = this.g;
    const w = ol ?? this.ol;
    this.path(pts, true);
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    if (w) {
      g.lineWidth = w;
      g.strokeStyle = INK;
      g.lineJoin = "round";
      g.stroke();
    }
  }

  ell(cx: number, cy: number, rx: number, ry: number, fill: string | null, ol?: number, a0 = 0, a1 = 360, rot = 0) {
    this.poly(ellPts(cx, cy, rx, ry, a0, a1, rot), fill, ol);
  }

  rrect(x: number, y: number, w: number, h: number, r: number, fill: string | null, ol?: number) {
    const rr = Math.max(0, Math.min(r, w / 2, h / 2));
    const pts: P2[] = [];
    const corners: [number, number, number, number][] = [
      [x + w - rr, y + rr, -90, 0],
      [x + w - rr, y + h - rr, 0, 90],
      [x + rr, y + h - rr, 90, 180],
      [x + rr, y + rr, 180, 270],
    ];
    for (const [cx, cy, a0, a1] of corners) {
      for (let i = 0; i <= 4; i++) {
        const a = rad(a0 + ((a1 - a0) * i) / 4);
        pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
      }
    }
    this.poly(pts, fill, ol);
  }

  stroke(pts: P2[], w: number, fill = INK) {
    const g = this.g;
    g.lineCap = "round";
    g.lineJoin = "round";
    this.path(pts, false);
    g.strokeStyle = fill;
    g.lineWidth = w;
    g.stroke();
  }

  arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, w: number, fill = INK) {
    const pts: P2[] = [];
    for (let i = 0; i <= 24; i++) {
      pts.push([
        cx + rx * Math.cos(rad(a0 + ((a1 - a0) * i) / 24)),
        cy + ry * Math.sin(rad(a0 + ((a1 - a0) * i) / 24)),
      ]);
    }
    this.stroke(pts, w, fill);
  }

  dot(cx: number, cy: number, r: number, fill = INK) {
    const [x, y] = this.P(cx, cy);
    this.g.beginPath();
    this.g.arc(x, y, r, 0, Math.PI * 2);
    this.g.fillStyle = fill;
    this.g.fill();
  }

  clip(pts: P2[], fn: () => void) {
    const g = this.g;
    g.save();
    this.path(pts, true);
    g.clip();
    fn();
    g.restore();
  }

  shadedFill(pts: P2[], base: string, shadow: string, light: number, R: number, shift = 0.45, r0 = 1.05, r1 = 1.25) {
    const g = this.g;
    const n = pts.length;
    let cx = 0;
    let cy = 0;
    for (const [x, y] of pts) {
      cx += x / n;
      cy += y / n;
    }
    const [gx, gy] = this.P(cx + Math.cos(light) * shift * R, cy + Math.sin(light) * shift * R);
    const gr = g.createRadialGradient(gx, gy, 0, gx, gy, r1 * R);
    gr.addColorStop(0, base);
    gr.addColorStop(r0 / r1, base);
    gr.addColorStop(1, shadow);
    this.path(pts, true);
    g.fillStyle = gr;
    g.fill();
  }

  gradFill(pts: P2[], base: string, shadow: string, light: number, flat = 0.22) {
    const g = this.g;
    const dx = Math.cos(light);
    const dy = Math.sin(light);
    const n = pts.length;
    let cx = 0;
    let cy = 0;
    let lo = Infinity;
    let hi = -Infinity;
    for (const [x, y] of pts) {
      cx += x / n;
      cy += y / n;
      const d = x * dx + y * dy;
      lo = Math.min(lo, d);
      hi = Math.max(hi, d);
    }
    const dc = cx * dx + cy * dy;
    const [ax, ay] = this.P(cx + dx * (hi - dc), cy + dy * (hi - dc));
    const [bx, by] = this.P(cx + dx * (lo - dc), cy + dy * (lo - dc));
    const gr = g.createLinearGradient(ax, ay, bx, by);
    gr.addColorStop(0, base);
    gr.addColorStop(flat, base);
    gr.addColorStop(1, shadow);
    this.path(pts, true);
    g.fillStyle = gr;
    g.fill();
  }

  inkRing(pts: P2[], w0: number, thick: number, k = 0.45, col = INK) {
    const n = pts.length;
    let cx = 0;
    let cy = 0;
    for (const [x, y] of pts) {
      cx += x / n;
      cy += y / n;
    }
    const out: P2[] = [];
    const inn: P2[] = [];
    pts.forEach((q, i) => {
      const a = pts[(i + n - 1) % n];
      const b = pts[(i + 1) % n];
      let nx = b[1] - a[1];
      let ny = a[0] - b[0];
      const l = Math.hypot(nx, ny) || 1;
      nx /= l;
      ny /= l;
      const h = 0.5 * w0 * (1 + k * Math.cos(Math.atan2(q[1] - cy, q[0] - cx) - thick));
      out.push([q[0] + nx * h, q[1] + ny * h]);
      inn.push([q[0] - nx * h, q[1] - ny * h]);
    });
    const g = this.g;
    const trace = (r: P2[]) => {
      r.forEach(([x0, y0], i) => {
        const [x, y] = this.P(x0, y0);
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      });
      g.closePath();
    };
    g.beginPath();
    trace(out);
    trace(inn.reverse());
    g.fillStyle = col;
    g.fill("evenodd");
  }
}

const taper = (p: Pen, a: P2, b: P2, wa: number, wb: number, col = INK) => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l = Math.hypot(dx, dy) || 1;
  const nx = -dy / l;
  const ny = dx / l;
  p.poly(
    [
      [a[0] + (nx * wa) / 2, a[1] + (ny * wa) / 2],
      [b[0] + (nx * wb) / 2, b[1] + (ny * wb) / 2],
      [b[0] - (nx * wb) / 2, b[1] - (ny * wb) / 2],
      [a[0] - (nx * wa) / 2, a[1] - (ny * wa) / 2],
    ],
    col,
    0
  );
  p.dot(a[0], a[1], wa / 2, col);
  p.dot(b[0], b[1], wb / 2, col);
};

// ---------------- superellipse bean contours ----------------
export type Blob = {
  a: number;
  b: number;
  nTop: number;
  nBot: number;
  egg: number;
  asym: number;
  rot: number;
  noise: number;
  seed: number;
};

export const blobPts = (cx: number, cy: number, B: Blob, n = 72): P2[] => {
  const ph = [rnd(B.seed, 11), rnd(B.seed, 12), rnd(B.seed, 13)].map((v) => v * Math.PI * 2);
  const pts: P2[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const e = 2 / (s < 0 ? B.nTop : B.nBot);
    let X = Math.sign(c) * Math.abs(c) ** e;
    const Y = Math.sign(s) * Math.abs(s) ** e;
    X *= (1 + B.egg * Y) * (1 + B.asym * Math.sign(X));
    const r = 1 + B.noise * (Math.cos(2 * t + ph[0]) + 0.7 * Math.cos(3 * t + ph[1]) + 0.5 * Math.cos(4 * t + ph[2]));
    const x = B.a * X * r;
    const y = B.b * Y * r;
    pts.push([cx + x * Math.cos(B.rot) - y * Math.sin(B.rot), cy + x * Math.sin(B.rot) + y * Math.cos(B.rot)]);
  }
  return pts;
};

export const headBlob = (seed: number, a = 118, facing = 0): Blob => ({
  a,
  b: a * (0.93 + 0.06 * (rnd(seed, 1) - 0.5)),
  nTop: 1.75 + 0.25 * (rnd(seed, 2) - 0.5),
  nBot: 2.3 + 0.25 * (rnd(seed, 3) - 0.5),
  egg: -0.12 + 0.04 * (rnd(seed, 4) - 0.5),
  asym: (0.06 + 0.04 * rnd(seed, 5)) * (facing || (rnd(seed, 6) < 0.5 ? -1 : 1)),
  rot: rad(5 * (rnd(seed, 7) - 0.5)),
  noise: 0.008,
  seed,
});

export const thickAngle = (light: number) => Math.atan2(-Math.sin(light) + 0.8, -Math.cos(light));
const DEF_LIGHT = rad(-120);

// ---------------- faces (10 expressions + mood-matched talking mouths + gag FX) ----------------
type EyeK = "lid" | "deadpan" | "slit" | "dash" | "squeeze" | "shock" | "shockHalf" | "roll" | "panic" | "wink";
type MouthK = "dash" | "flat" | "smirk" | "frown" | "laugh" | "O" | "wave" | "teeth" | "talkPos" | "talkNeg" | "talkWide";

const FACE: Record<
  Expression,
  { eye: [EyeK, EyeK]; browL: [number, number]; browR: [number, number]; mouth: MouthK }
> = {
  neutral: { eye: ["lid", "lid"], browL: [0, -1], browR: [0, -1], mouth: "dash" },
  deadpan: { eye: ["deadpan", "deadpan"], browL: [2, 2], browR: [2, 2], mouth: "flat" },
  shocked: { eye: ["shock", "shock"], browL: [-7, -6], browR: [-7, -6], mouth: "O" },
  smug: { eye: ["lid", "lid"], browL: [1, 0], browR: [-4, -1], mouth: "smirk" },
  angry: { eye: ["lid", "lid"], browL: [6, -2], browR: [6, -2], mouth: "teeth" },
  laughing: { eye: ["squeeze", "squeeze"], browL: [-4, -4], browR: [-4, -4], mouth: "laugh" },
  eye_roll: { eye: ["roll", "roll"], browL: [-3, -1], browR: [-1, 1], mouth: "flat" },
  panic: { eye: ["panic", "panic"], browL: [-4, 2], browR: [-4, 2], mouth: "wave" },
  focused: { eye: ["deadpan", "deadpan"], browL: [4, -1], browR: [4, -1], mouth: "flat" },
  proud: { eye: ["squeeze", "lid"], browL: [-3, -2], browR: [-3, -2], mouth: "smirk" },
  sleeping: { eye: ["dash", "dash"], browL: [2, 3], browR: [2, 3], mouth: "O" },
  scheming: { eye: ["slit", "slit"], browL: [5, -2], browR: [-4, 2], mouth: "smirk" },
  sweating: { eye: ["panic", "panic"], browL: [-5, 3], browR: [-5, 3], mouth: "wave" },
  crying_laughing: { eye: ["squeeze", "squeeze"], browL: [-6, -5], browR: [-6, -5], mouth: "laugh" },
  skeptical: { eye: ["deadpan", "lid"], browL: [3, 2], browR: [-5, -2], mouth: "flat" },
  disgusted: { eye: ["slit", "slit"], browL: [5, 2], browR: [5, 2], mouth: "wave" },
  starry_eyed: { eye: ["shock", "shock"], browL: [-5, -4], browR: [-5, -4], mouth: "laugh" },
  exhausted: { eye: ["lid", "lid"], browL: [-3, 4], browR: [-3, 4], mouth: "O" },
};

const halfLid = (k: EyeK): EyeK =>
  k === "lid" || k === "deadpan" ? "slit" : k === "shock" || k === "panic" || k === "roll" ? "shockHalf" : k;

const eyeKind = (k: EyeK, lid: number): EyeK =>
  lid >= 1 && k !== "squeeze" && k !== "wink" ? "dash" : lid > 0 ? halfLid(k) : k;

const drawEye = (p: Pen, kind: EyeK, x: number, ey: number, u: number, side: number, look: number, skin: string) => {
  const lx = x + look * 3 * u;
  const lw = 3.8 * u;
  switch (kind) {
    case "lid":
      p.ell(lx, ey - u, 7 * u, 6 * u, INK, 0, 0, 180);
      p.stroke([[x - 9 * u, ey - u], [x + 9 * u, ey - u]], lw);
      break;
    case "deadpan":
      p.ell(lx, ey + 0.5 * u, 6.8 * u, 4.2 * u, INK, 0, 0, 180);
      p.stroke([[x - 10 * u, ey + 0.5 * u], [x + 10 * u, ey + 0.5 * u]], lw * 1.05);
      break;
    case "slit":
      p.ell(lx, ey, 7 * u, 2.5 * u, INK, 0, 0, 180);
      p.stroke([[x - 9 * u, ey], [x + 9 * u, ey]], lw);
      break;
    case "dash":
      p.stroke([[x - 8.5 * u, ey], [x + 8.5 * u, ey]], lw);
      break;
    case "wink":
      p.arc(x, ey + 1.5 * u, 8.5 * u, 5 * u, 200, 340, lw);
      break;
    case "squeeze":
      p.stroke(
        [
          [x + 6 * u * side, ey - 5 * u],
          [x - 6 * u * side, ey],
          [x + 6 * u * side, ey + 5 * u],
        ],
        lw
      );
      break;
    case "roll":
      p.ell(x, ey, 10 * u, 10 * u, WHITE, 2.5 * u);
      p.dot(x + 2.5 * u, ey - 5.2 * u, 3.2 * u);
      p.stroke([[x - 10 * u, ey - 7 * u], [x + 10 * u, ey - 7 * u]], 2.2 * u);
      break;
    case "panic":
      p.ell(x, ey, (side > 0 ? 11.5 : 9.5) * u, (side > 0 ? 11.5 : 9.5) * u, WHITE, 2.6 * u);
      p.dot(lx - side * 1.2 * u, ey + 1.2 * u, 2.4 * u);
      break;
    case "shock":
    case "shockHalf":
      p.ell(x, ey, 11 * u, 11 * u, WHITE, 2.6 * u);
      p.dot(lx - side * 1.5 * u, ey + 1.5 * u, 3 * u);
      if (kind === "shockHalf") {
        p.ell(x, ey, 11 * u, 11 * u, skin, 0, 180, 360);
        p.stroke([[x - 11 * u, ey], [x + 11 * u, ey]], 2.6 * u);
      }
      break;
  }
};

const dmouth = (p: Pen, mx: number, y: number, rx: number, ry: number, u: number, tongue = false) => {
  p.ell(mx, y, rx, ry, MOUTH, 0, 0, 180);
  p.clip(
    [
      [mx - rx, y],
      [mx + rx, y],
      [mx + rx, y + 3.2 * u],
      [mx - rx, y + 3.2 * u],
    ],
    () => p.ell(mx, y, rx, ry, WHITE, 0, 0, 180)
  );
  if (tongue) p.ell(mx + 2 * u, y + 0.62 * ry, 0.42 * rx, 0.3 * ry, TONGUE, 0);
  p.ell(mx, y, rx, ry, null, 3 * u, 0, 180);
};

const drawMouth = (p: Pen, kind: MouthK, mx: number, my: number, u: number) => {
  const mw = 4 * u;
  switch (kind) {
    case "dash":
      p.stroke([[mx - 5.5 * u, my], [mx + 5.5 * u, my - 0.8 * u]], mw);
      break;
    case "flat":
      p.stroke([[mx - 8 * u, my + 0.5 * u], [mx + 8 * u, my + 0.5 * u]], mw);
      break;
    case "frown":
      p.arc(mx, my + 3.5 * u, 7 * u, 3.5 * u, 200, 340, mw);
      break;
    case "smirk":
      p.arc(mx + 1.5 * u, my - 2.5 * u, 8.5 * u, 4.5 * u, 15, 145, mw);
      break;
    case "laugh":
      dmouth(p, mx, my - 1 * u, 16 * u, 11 * u, u, true);
      break;
    case "O":
      p.ell(mx, my + 2 * u, 9 * u, 11 * u, MOUTH, 3.2 * u);
      break;
    case "wave": {
      const s: P2[] = [];
      for (let i = 0; i <= 12; i++) s.push([mx - 9 * u + i * 1.5 * u, my + 1.8 * u * Math.sin(i * 1.3)]);
      p.stroke(s, 3.2 * u);
      break;
    }
    case "teeth":
      p.poly(
        [
          [mx - 12 * u, my - 4 * u],
          [mx + 12 * u, my - 4 * u],
          [mx + 11 * u, my + 4 * u],
          [mx - 11 * u, my + 4 * u],
        ],
        WHITE,
        3 * u
      );
      for (const j of [-1, 0, 1]) p.stroke([[mx + j * 6 * u, my - 4 * u], [mx + j * 6 * u, my + 4 * u]], 1.5 * u);
      break;
    case "talkPos":
      dmouth(p, mx, my - 2.5 * u, 11 * u, 7.5 * u, u, false);
      break;
    case "talkNeg":
      p.poly(
        [
          [mx - 11 * u, my - 2 * u],
          [mx + 11 * u, my - 2 * u],
          [mx + 10 * u, my + 6 * u],
          [mx - 10 * u, my + 6 * u],
        ],
        MOUTH,
        3 * u
      );
      p.stroke([[mx - 9 * u, my + 1 * u], [mx + 9 * u, my + 1 * u]], 2.2 * u, WHITE);
      break;
    case "talkWide":
      dmouth(p, mx, my - 3.5 * u, 14.5 * u, 11 * u, u, true);
      break;
  }
};

// ---------------- hats (modular storytelling silhouettes + royal_guard kepi) ----------------
const drawHat = (p: Pen, role: CastRole, H: Blob, cx: number, hc: number, light: number, facing: number) => {
  const isRoyalKepi = role.hat === "none" && role.outfit === "royal_guard";
  if (role.hat === "none" && !isRoyalKepi) return;
  const W = 2 * H.a;
  const u = W / 100;
  const crown = hc - H.b;
  const ow = 4.2 * u;
  const dir = facing || 1;

  if (isRoyalKepi) {
    // 1920s French ceremonial royal guard kepi / shako cap (navy body, crimson band, gold crest & visor)
    const kepiPts: P2[] = [
      [cx - 44 * u, crown + 18 * u],
      [cx - 48 * u, crown - 22 * u],
      [cx + 48 * u, crown - 22 * u],
      [cx + 44 * u, crown + 18 * u],
    ];
    p.gradFill(kepiPts, "#1b2a4a", mul("#1b2a4a", SH_CLOTH), light);
    p.poly(kepiPts, null, ow);
    // Crimson trim band
    p.poly(
      [
        [cx - 45 * u, crown + 4 * u],
        [cx + 45 * u, crown + 4 * u],
        [cx + 44 * u, crown + 16 * u],
        [cx - 44 * u, crown + 16 * u],
      ],
      "#b91c1c",
      2 * u
    );
    // Gold vertical cord & medallion
    p.stroke([[cx - 46 * u, crown - 14 * u], [cx + 46 * u, crown - 14 * u]], 2.6 * u, "#eab308");
    p.dot(cx + dir * 6 * u, crown - 6 * u, 6.5 * u, "#eab308");
    // Black lacquered visor
    p.poly(
      [
        [cx - 42 * u, crown + 14 * u],
        [cx + 42 * u + dir * 20 * u, crown + 14 * u],
        [cx + 40 * u + dir * 18 * u, crown + 24 * u],
        [cx - 42 * u, crown + 22 * u],
      ],
      "#111827",
      ow * 0.75
    );
    return;
  }

  if (role.hat === "headlamp") {
    // Elastic band across forehead + glowing yellow LED headlamp
    p.poly(
      [
        [cx - 48 * u, crown + 16 * u],
        [cx + 48 * u, crown + 16 * u],
        [cx + 47 * u, crown + 28 * u],
        [cx - 47 * u, crown + 28 * u],
      ],
      "#363b47",
      ow * 0.75
    );
    const lx = cx + dir * 18 * u;
    const ly = crown + 21 * u;
    p.ell(lx, ly, 11 * u, 9 * u, "#474f5e", ow * 0.8);
    p.ell(lx + dir * 2 * u, ly, 6.5 * u, 6.5 * u, "#fff6a8", 2 * u);
  } else if (role.hat === "guard_cap" || role.hat === "engineer_cap") {
    const col = role.hat === "guard_cap" ? "#293c5e" : "#446a9c";
    const capPts: P2[] = [
      [cx - 46 * u, crown + 18 * u],
      [cx - 52 * u, crown - 12 * u],
      [cx + 52 * u, crown - 12 * u],
      [cx + 46 * u, crown + 18 * u],
    ];
    p.gradFill(capPts, col, mul(col, SH_CLOTH), light);
    p.poly(capPts, null, ow);
    // Visor brim
    p.poly(
      [
        [cx - 44 * u, crown + 14 * u],
        [cx + 44 * u + dir * 22 * u, crown + 14 * u],
        [cx + 42 * u + dir * 20 * u, crown + 25 * u],
        [cx - 44 * u, crown + 23 * u],
      ],
      "#1d222e",
      ow * 0.8
    );
    if (role.hat === "guard_cap") {
      p.dot(cx + dir * 8 * u, crown + 2 * u, 7 * u, "#e8c454");
    } else {
      for (const sx of [-24, -8, 8, 24]) {
        p.stroke([[cx + sx * u, crown - 10 * u], [cx + sx * u, crown + 14 * u]], 2.2 * u, "#d4e3f2");
      }
    }
  } else if (role.hat === "top_hat") {
    p.poly(
      [
        [cx - 60 * u, crown + 12 * u],
        [cx + 60 * u, crown + 12 * u],
        [cx + 56 * u, crown + 22 * u],
        [cx - 56 * u, crown + 22 * u],
      ],
      "#23242b",
      ow
    );
    p.poly(
      [
        [cx - 38 * u, crown - 46 * u],
        [cx + 38 * u, crown - 46 * u],
        [cx + 34 * u, crown + 13 * u],
        [cx - 34 * u, crown + 13 * u],
      ],
      "#2b2d38",
      ow
    );
    p.poly(
      [
        [cx - 34 * u, crown - 2 * u],
        [cx + 34 * u, crown - 2 * u],
        [cx + 34 * u, crown + 12 * u],
        [cx - 34 * u, crown + 12 * u],
      ],
      "#b83434",
      ow * 0.6
    );
  } else if (role.hat === "bowler") {
    p.ell(cx, crown + 8 * u, 44 * u, 30 * u, "#333640", ow, 180, 360);
    p.poly(
      [
        [cx - 56 * u, crown + 8 * u],
        [cx + 56 * u, crown + 8 * u],
        [cx + 52 * u, crown + 18 * u],
        [cx - 52 * u, crown + 18 * u],
      ],
      "#282a33",
      ow
    );
  } else if (role.hat === "steel_helmet" || role.hat === "pickelhaube") {
    const col = role.hat === "steel_helmet" ? "#566348" : "#4b515c";
    p.ell(cx, crown + 16 * u, 52 * u, 38 * u, col, ow, 180, 360);
    p.stroke([[cx - 54 * u, crown + 16 * u], [cx + 54 * u, crown + 16 * u]], ow * 1.1);
    if (role.hat === "pickelhaube") {
      p.poly(
        [
          [cx - 6 * u, crown - 20 * u],
          [cx, crown - 46 * u],
          [cx + 6 * u, crown - 20 * u],
        ],
        "#d8b75a",
        ow * 0.75
      );
    }
  } else if (role.hat === "sniper_wrap") {
    p.ell(cx, crown + 18 * u, 54 * u, 42 * u, "#5e6e48", ow, 180, 360);
    p.stroke([[cx - 48 * u, crown + 18 * u], [cx + 48 * u, crown + 14 * u]], ow * 0.9, "#3d4a2e");
  } else if (role.hat === "aviator_goggles") {
    p.ell(cx, crown + 14 * u, 48 * u, 32 * u, "#6b472d", ow, 180, 360);
    p.stroke([[cx - 48 * u, crown + 10 * u], [cx + 48 * u, crown + 10 * u]], ow * 1.1, "#2b2018");
    for (const gx of [-15, 15]) {
      p.ell(cx + gx * u + dir * 4 * u, crown + 8 * u, 13 * u, 10 * u, "#7dd3fc", ow * 0.7);
    }
  } else if (role.hat === "sailor_cap") {
    p.ell(cx, crown + 12 * u, 44 * u, 24 * u, "#f8fafc", ow, 180, 360);
    p.poly([[cx - 46 * u, crown + 8 * u], [cx + 46 * u, crown + 8 * u], [cx + 44 * u, crown + 18 * u], [cx - 44 * u, crown + 18 * u]], "#f1f5f9", ow);
  } else if (role.hat === "hard_hat") {
    p.ell(cx, crown + 14 * u, 48 * u, 34 * u, "#facc15", ow, 180, 360);
    p.poly([[cx - 52 * u, crown + 14 * u], [cx + 52 * u + dir * 14 * u, crown + 14 * u], [cx + 48 * u, crown + 22 * u], [cx - 48 * u, crown + 22 * u]], "#eab308", ow * 0.8);
  } else if (role.hat === "chef_toque") {
    p.ell(cx, crown - 12 * u, 44 * u, 32 * u, "#ffffff", ow);
    p.poly([[cx - 36 * u, crown - 2 * u], [cx + 36 * u, crown - 2 * u], [cx + 34 * u, crown + 18 * u], [cx - 34 * u, crown + 18 * u]], "#f8fafc", ow);
  } else if (role.hat === "flat_cap") {
    p.ell(cx - dir * 4 * u, crown + 12 * u, 46 * u, 22 * u, "#64584c", ow, 180, 360);
    p.poly([[cx - 42 * u, crown + 10 * u], [cx + 42 * u + dir * 24 * u, crown + 10 * u], [cx + 38 * u + dir * 22 * u, crown + 20 * u], [cx - 42 * u, crown + 18 * u]], "#4d4238", ow * 0.85);
  } else if (role.hat === "party_hat") {
    p.poly([[cx - 28 * u, crown + 12 * u], [cx, crown - 48 * u], [cx + 28 * u, crown + 12 * u]], "#ec4899", ow);
    p.stroke([[cx - 16 * u, crown - 10 * u], [cx + 16 * u, crown - 10 * u]], 4 * u, "#fde047");
    p.dot(cx, crown - 52 * u, 9 * u, "#fde047");
  } else if (role.hat === "royal_crown") {
    // Crimson velvet cap inside golden 5-point jeweled crown
    p.ell(cx, crown + 6 * u, 38 * u, 24 * u, "#991b1b", ow * 0.85, 180, 360);
    const crownPts: P2[] = [
      [cx - 44 * u, crown + 14 * u],
      [cx - 48 * u, crown - 22 * u],
      [cx - 24 * u, crown - 6 * u],
      [cx, crown - 34 * u],
      [cx + 24 * u, crown - 6 * u],
      [cx + 48 * u, crown - 22 * u],
      [cx + 44 * u, crown + 14 * u],
    ];
    p.gradFill(crownPts, "#facc15", "#ca8a04", light);
    p.poly(crownPts, null, ow);
    // Gold band + ruby/emerald/sapphire jewels + top orbs
    p.poly([[cx - 44 * u, crown + 3 * u], [cx + 44 * u, crown + 3 * u], [cx + 43 * u, crown + 15 * u], [cx - 43 * u, crown + 15 * u]], "#eab308", ow * 0.65);
    p.dot(cx, crown + 9 * u, 5.5 * u, "#dc2626");
    p.dot(cx - 24 * u, crown + 9 * u, 4.5 * u, "#16a34a");
    p.dot(cx + 24 * u, crown + 9 * u, 4.5 * u, "#2563eb");
    p.dot(cx, crown - 36 * u, 5 * u, "#fef08a");
    p.dot(cx - 48 * u, crown - 24 * u, 4.2 * u, "#fef08a");
    p.dot(cx + 48 * u, crown - 24 * u, 4.2 * u, "#fef08a");
  } else if (role.hat === "pharaoh_nemes") {
    // Classic Egyptian striped gold & royal-blue Nemes headdress with golden Uraeus crest
    const nemesPts: P2[] = [
      [cx - 58 * u, hc + 32 * u],
      [cx - 64 * u, crown + 22 * u],
      [cx - 46 * u, crown - 18 * u],
      [cx + 46 * u, crown - 18 * u],
      [cx + 64 * u, crown + 22 * u],
      [cx + 58 * u, hc + 32 * u],
      [cx + 42 * u, hc + 32 * u],
      [cx + 44 * u, crown + 16 * u],
      [cx - 44 * u, crown + 16 * u],
      [cx - 42 * u, hc + 32 * u],
    ];
    p.gradFill(nemesPts, "#facc15", "#ca8a04", light);
    p.clip(nemesPts, () => {
      for (let sy = -12; sy <= 68; sy += 13) {
        p.stroke([[cx - 68 * u, crown + sy * u], [cx + 68 * u, crown + sy * u]], 5.5 * u, "#1d4ed8");
      }
    });
    p.poly(nemesPts, null, ow);
    // Golden headband & Uraeus cobra medallion at center forehead
    p.poly([[cx - 46 * u, crown + 10 * u], [cx + 46 * u, crown + 10 * u], [cx + 45 * u, crown + 20 * u], [cx - 45 * u, crown + 20 * u]], "#eab308", 2 * u);
    p.ell(cx + dir * 4 * u, crown + 6 * u, 7 * u, 11 * u, "#fde047", ow * 0.7);
    p.dot(cx + dir * 4 * u, crown + 4 * u, 3 * u, "#dc2626");
  } else if (role.hat === "roman_laurel") {
    // Shimmering golden Roman laurel wreath curving around brow
    p.arc(cx, crown + 18 * u, 47 * u, 16 * u, 195, 345, 3.2 * u, "#ca8a04");
    for (const lx of [-38, -26, -14, -4, 6, 18, 30, 40]) {
      const ly = crown + (14 - Math.cos((lx / 45) * 1.2) * 8) * u;
      p.ell(cx + lx * u, ly, 8.5 * u, 4.5 * u, "#facc15", 2.0 * u);
      p.ell(cx + lx * u, ly - 5 * u, 7 * u, 3.8 * u, "#fde047", 1.8 * u);
    }
  } else if (role.hat === "persian_helmet") {
    // Burnished bronze war helmet with sweeping crimson horsehair plume
    const plumePts: P2[] = [
      [cx - dir * 56 * u, crown + 6 * u],
      [cx - dir * 42 * u, crown - 42 * u],
      [cx + dir * 18 * u, crown - 44 * u],
      [cx + dir * 32 * u, crown - 14 * u],
      [cx - dir * 10 * u, crown - 18 * u],
    ];
    p.gradFill(plumePts, "#dc2626", "#991b1b", light);
    p.poly(plumePts, null, ow * 0.85);
    p.ell(cx, crown + 18 * u, 50 * u, 38 * u, "#b45309", ow, 180, 360);
    p.poly([[cx - 50 * u, crown + 10 * u], [cx + 50 * u, crown + 10 * u], [cx + 48 * u, crown + 20 * u], [cx - 48 * u, crown + 20 * u]], "#f59e0b", 2 * u);
    p.dot(cx + dir * 10 * u, crown + 15 * u, 5 * u, "#fef08a");
  } else if (role.hat === "pirate_tricorn") {
    // Wide charcoal leather tricorn hat with gold trim & white skull mark
    const hatPts: P2[] = [
      [cx - 64 * u, crown + 14 * u],
      [cx - 48 * u, crown - 30 * u],
      [cx, crown - 18 * u],
      [cx + 48 * u, crown - 30 * u],
      [cx + 64 * u, crown + 14 * u],
      [cx, crown + 22 * u],
    ];
    p.gradFill(hatPts, "#27272a", "#18181b", light);
    p.poly(hatPts, null, ow);
    p.stroke([[cx - 60 * u, crown + 10 * u], [cx - 46 * u, crown - 26 * u], [cx, crown - 14 * u], [cx + 46 * u, crown - 26 * u], [cx + 60 * u, crown + 10 * u]], 3.2 * u, "#f59e0b");
    p.ell(cx + dir * 6 * u, crown - 2 * u, 9 * u, 8 * u, "#f8fafc", 2 * u);
    p.dot(cx + dir * 3 * u, crown - 2 * u, 2 * u, "#18181b");
    p.dot(cx + dir * 9 * u, crown - 2 * u, 2 * u, "#18181b");
  } else if (role.hat === "astronaut_helmet") {
    // Apollo white EVA bubble helmet with reflective gold sun visor band
    p.ell(cx, hc - 6 * u, 58 * u, 56 * u, "rgba(241,245,249,0.22)", ow * 1.05);
    p.ell(cx, crown + 16 * u, 56 * u, 30 * u, "#f8fafc", ow, 180, 360);
    // Gold sun-visor brow shield
    p.poly(
      [
        [cx - 44 * u, crown + 6 * u],
        [cx + 44 * u, crown + 6 * u],
        [cx + 48 * u, crown + 24 * u],
        [cx - 48 * u, crown + 24 * u],
      ],
      "#f59e0b",
      ow * 0.75
    );
    p.stroke([[cx - 32 * u, crown + 12 * u], [cx + 12 * u, crown + 12 * u]], 3.5 * u, "#fef08a");
    // Side comms antenna nub
    p.stroke([[cx - dir * 56 * u, hc - 10 * u], [cx - dir * 62 * u, crown - 22 * u]], 3 * u, "#94a3b8");
    p.dot(cx - dir * 62 * u, crown - 24 * u, 4.5 * u, "#ef4444");
  } else if (role.hat === "outback_slouch") {
    // Classic Australian khaki slouch hat pinned up on one side with leather band
    p.ell(cx, crown + 10 * u, 44 * u, 28 * u, "#a1885d", ow, 180, 360);
    p.poly([[cx - 44 * u, crown + 4 * u], [cx + 44 * u, crown + 4 * u], [cx + 44 * u, crown + 14 * u], [cx - 44 * u, crown + 14 * u]], "#451a03", 1.8 * u);
    const brimPts: P2[] = [
      [cx - 64 * u, crown + 16 * u],
      [cx + 58 * u, crown + 10 * u],
      [cx + 66 * u, crown - 6 * u],
      [cx + 52 * u, crown + 20 * u],
      [cx - 60 * u, crown + 24 * u],
    ];
    p.poly(brimPts, "#b69c6d", ow * 0.9);
    p.dot(cx + 44 * u, crown + 6 * u, 4.5 * u, "#eab308");
  } else if (role.hat === "royal_turban") {
    // Indian Maharaja crimson-and-gold pagri turban with kalgi jewel plume
    p.ell(cx, crown + 6 * u, 56 * u, 30 * u, "#991b1b", ow);
    p.ell(cx - 12 * u, crown + 10 * u, 38 * u, 22 * u, "#b91c1c", ow * 0.7);
    p.ell(cx + 14 * u, crown + 8 * u, 36 * u, 22 * u, "#dc2626", ow * 0.7);
    p.stroke([[cx - 46 * u, crown + 12 * u], [cx + 44 * u, crown - 2 * u]], 4.5 * u, "#facc15");
    p.poly([[cx, crown - 44 * u], [cx + 14 * u, crown - 14 * u], [cx - 10 * u, crown - 14 * u]], "#fef9c3", ow * 0.7);
    p.ell(cx + 2 * u, crown - 6 * u, 11 * u, 13 * u, "#facc15", ow * 0.65);
    p.dot(cx + 2 * u, crown - 6 * u, 5.5 * u, "#10b981");
  } else if (role.hat === "centurion_crest") {
    // Iconic Roman Centurion bronze helmet with sweeping crimson transverse crest
    p.ell(cx, crown - 16 * u, 58 * u, 22 * u, "#dc2626", ow, 180, 360);
    p.ell(cx, crown + 14 * u, 50 * u, 34 * u, "#cbd5e1", ow, 180, 360);
    p.poly([[cx - 52 * u, crown + 10 * u], [cx + 52 * u, crown + 10 * u], [cx + 56 * u, crown + 20 * u], [cx - 56 * u, crown + 20 * u]], "#eab308", ow * 0.7);
    p.poly([[cx - 48 * u, crown + 18 * u], [cx - 34 * u, crown + 18 * u], [cx - 36 * u, crown + 46 * u], [cx - 46 * u, crown + 42 * u]], "#94a3b8", ow * 0.65);
    p.poly([[cx + 34 * u, crown + 18 * u], [cx + 48 * u, crown + 18 * u], [cx + 46 * u, crown + 42 * u], [cx + 36 * u, crown + 46 * u]], "#94a3b8", ow * 0.65);
  } else if (role.hat === "imperial_hat") {
    // Qing Imperial conical court hat with crimson silk fringe & gold finial
    p.poly([[cx - 58 * u, crown + 16 * u], [cx + 58 * u, crown + 16 * u], [cx + 46 * u, crown + 24 * u], [cx - 46 * u, crown + 24 * u]], "#1e293b", ow * 0.85);
    p.poly([[cx - 50 * u, crown + 16 * u], [cx, crown - 22 * u], [cx + 50 * u, crown + 16 * u]], "#b91c1c", ow * 0.9);
    p.stroke([[cx - 42 * u, crown + 14 * u], [cx + 42 * u, crown + 14 * u]], 4 * u, "#facc15");
    p.dot(cx, crown - 26 * u, 8.5 * u, "#facc15");
    p.dot(cx, crown - 26 * u, 4 * u, "#dc2626");
  }
};

// ---------------- hair when no full helmet ----------------
const drawHairBack = (
  p: Pen,
  role: CastRole,
  hairCol: string,
  H: Blob,
  cx: number,
  hc: number,
  light: number,
  facing: number
) => {
  const style = role.hair ?? (role.build === "woman" ? "bun" : "short");
  if (style === "none" || style === "short") return;
  if (role.hat === "steel_helmet" || role.hat === "pickelhaube" || role.hat === "sniper_wrap" || role.hat === "pharaoh_nemes" || role.hat === "persian_helmet" || role.hat === "astronaut_helmet" || role.hat === "royal_turban" || role.hat === "centurion_crest" || role.hat === "imperial_hat") return;
  const W = 2 * H.a;
  const u = W / 100;
  const ow = 0.85 * 5 * u;
  const dir = facing || 1;

  if (style === "bun") {
    // Neat spherical bun tucked at the back of the head
    const bx = cx - dir * 50 * u;
    const by = hc - 18 * u;
    p.ell(bx, by, 21 * u, 19 * u, hairCol, ow);
    p.ell(bx - dir * 3 * u, by - 4 * u, 10 * u, 7 * u, mul(hairCol, [1.18, 1.18, 1.18]), 0);
  } else if (style === "long_wavy") {
    // Layered side & back waves flowing down to shoulder level
    const wavePts: P2[] = [
      [cx - 56 * u, hc - 14 * u],
      [cx - 64 * u, hc + 26 * u],
      [cx - 58 * u, hc + 68 * u],
      [cx - 34 * u, hc + 82 * u],
      [cx + 34 * u, hc + 82 * u],
      [cx + 58 * u, hc + 68 * u],
      [cx + 64 * u, hc + 26 * u],
      [cx + 56 * u, hc - 14 * u],
    ];
    p.shadedFill(wavePts, hairCol, mul(hairCol, SH_HAIR), light, H.a, 0.35);
    p.poly(wavePts, null, ow);
  }
};

const drawHairFront = (
  p: Pen,
  role: CastRole,
  hairCol: string,
  hp: P2[],
  H: Blob,
  cx: number,
  hc: number,
  light: number
) => {
  if (role.hair === "none") return;
  if (role.hat === "steel_helmet" || role.hat === "pickelhaube" || role.hat === "sniper_wrap" || role.hat === "pharaoh_nemes" || role.hat === "persian_helmet" || role.hat === "astronaut_helmet" || role.hat === "royal_turban" || role.hat === "centurion_crest" || role.hat === "imperial_hat") return;
  if (role.hat === "none" && role.outfit === "royal_guard") return;
  const W = 2 * H.a;
  const HH = 2 * H.b;
  const u = W / 100;
  const crown = hc - H.b;
  const ow = 0.85 * 5 * u;
  const style = role.hair ?? (role.build === "woman" ? "bun" : "short");
  const cut = crown + (style === "long_wavy" ? 0.42 : 0.36) * HH;
  const keep = (_x: number, y: number) => y < cut;
  const n = hp.length;
  const startIdx = Math.max(
    0,
    hp.findIndex(([x, y], i) => keep(x, y) && !keep(hp[(i + n - 1) % n][0], hp[(i + n - 1) % n][1]))
  );
  const arc = [...hp.slice(startIdx), ...hp.slice(0, startIdx)]
    .filter(([x, y]) => keep(x, y))
    .map(([x, y]) => [cx + (x - cx) * 1.04, hc + (y - hc) * 1.04] as P2);
  if (arc.length < 3) return;
  const [x0, y0] = arc[arc.length - 1];
  const [x1, y1] = arc[0];
  for (let i = 1; i < 6; i++) {
    const t = i / 6;
    const partDip = style === "bun" || style === "long_wavy" ? (i === 3 ? -6 * u : 4 * u) : (i % 2 ? 7 * u : -2 * u);
    arc.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + partDip]);
  }
  p.shadedFill(arc, hairCol, mul(hairCol, SH_HAIR), light, H.a, 0.35);
  p.poly(arc, null, ow);
};

// ---------------- character full body builder ----------------
const BUILD: Record<CastRole["build"], { a: number; torso: number; legs: number; tw: number }> = {
  adult: { a: 118, torso: 1.1, legs: 1.4, tw: 0.8 },
  stout: { a: 118, torso: 1.15, legs: 1.32, tw: 0.9 },
  kid: { a: 102, torso: 0.74, legs: 0.76, tw: 0.72 },
  woman: { a: 112, torso: 1.06, legs: 1.38, tw: 0.68 },
  cat: { a: 96, torso: 0.82, legs: 0.68, tw: 0.78 },
  emu: { a: 84, torso: 1.05, legs: 1.48, tw: 0.86 },
  dog: { a: 100, torso: 0.88, legs: 0.78, tw: 0.84 },
};

const drawAnimalEyes = (
  p: Pen,
  cx: number,
  cy: number,
  sep: number,
  rx: number,
  ry: number,
  dir: number,
  expr: Expression,
  blink: number,
  u: number
) => {
  const closed = blink > 0.7 || expr === "laughing";
  for (const s of [-1, 1]) {
    const ex = cx + s * sep;
    if (closed) {
      const arcY = expr === "laughing" ? -5 * u : 3 * u;
      p.stroke(curve([ex - rx, cy], [ex, cy + arcY], [ex + rx, cy]), 3.6 * u, INK);
    } else {
      const scaleY = expr === "shocked" || expr === "panic" ? 1.28 : expr === "smug" ? 0.78 : 1.0;
      p.ell(ex, cy, rx, ry * scaleY, "#ffffff", 2.8 * u);
      const pr = rx * (expr === "panic" ? 0.34 : 0.52);
      p.dot(ex + dir * 2.5 * u, cy + (expr === "smug" ? 1.5 * u : 0), pr, INK);
      p.dot(ex + dir * 2.5 * u - pr * 0.32, cy - pr * 0.35, pr * 0.34, "#ffffff");
      if (expr === "smug" || expr === "deadpan" || expr === "eye_roll") {
        p.stroke([[ex - rx * 1.15, cy - ry * 0.45], [ex + rx * 1.15, cy - ry * 0.45]], 3.2 * u, INK);
      } else if (expr === "angry") {
        p.stroke(
          [[ex - rx, cy - ry * 1.1 + (s === -1 ? -3 * u : 5 * u)], [ex + rx, cy - ry * 1.1 + (s === -1 ? 5 * u : -3 * u)]],
          3.8 * u,
          INK
        );
      }
    }
  }
};

const drawAnimalCharacter = (p: Pen, role: CastRole, opts: CharacterPoseOpts) => {
  const { expr, pose, mouth, speaking, gagFx, time, facing, blink, light = DEF_LIGHT, motionType } = opts;
  const dir = facing || 1;
  const sole = 975;
  const u = 2.05;
  const isMoving = pose === "running" || motionType === "run" || motionType === "walk";
  const stride = isMoving ? Math.sin(time * (motionType === "walk" ? 9 : 15) + role.seed) : 0;
  const bob = isMoving
    ? -14 * Math.abs(stride)
    : speaking
      ? -7 * Math.abs(Math.sin(time * 9 + role.seed))
      : 4 * Math.sin(time * 3.0 + role.seed);
  const mouthOpen = speaking || mouth === "wide" || mouth === "mid" || expr === "shocked" || expr === "laughing";

  if (role.build === "cat") {
    const fur = role.skin && role.skin !== "#f1c29b" ? role.skin : "#f59e0b";
    const furDark = mul(fur, [0.74, 0.72, 0.7]);
    const belly = "#fef3c7";
    const pink = "#f472b6";
    const bx = 300;
    const by = sole - 142 + bob;

    // 1. Animated swishing curled tail behind body
    const wag = Math.sin(time * 4.8 + role.seed) * 28;
    const t0: P2 = [bx - dir * 68, by + 22];
    const t1: P2 = [bx - dir * (135 + wag * 0.35), by - 35 + wag * 0.4];
    const t2: P2 = [bx - dir * (108 - wag * 0.5), by - 120 + wag * 0.25];
    p.stroke(curve(t0, t1, t2), 26, INK);
    p.stroke(curve(t0, t1, t2), 16, fur);
    p.dot(t2[0], t2[1], 9, furDark);

    // 2. Cute rounded cat body + belly patch
    p.ell(bx, by + 16, 78, 92, fur, 5.5);
    p.ell(bx + dir * 10, by + 28, 46, 62, belly, 0);
    // Subtle tabby side stripes
    for (const sy of [-12, 12, 36]) {
      p.stroke([[bx - dir * 64, by + sy], [bx - dir * 34, by + sy + 4]], 6, furDark);
    }

    // 3. Cute paws (animated walk/run stride)
    for (const s of [-1, 1]) {
      const px = bx + s * 36 + (isMoving ? s * stride * 24 : 0);
      const py = sole - 18 - (isMoving ? Math.max(0, s * stride) * 18 : 0);
      p.ell(px, py, 24, 15, belly, 4.5);
      p.stroke([[px - 6, py + 2], [px - 6, py + 11]], 2.6, INK);
      p.stroke([[px + 6, py + 2], [px + 6, py + 11]], 2.6, INK);
    }

    // Optional royal Egyptian gold collar for ancient Egypt stories
    if (role.outfit === "egyptian_tunic" || role.outfit === "persian_general") {
      p.stroke([[bx - 46, by - 56], [bx + 46, by - 56]], 14, "#eab308");
      p.stroke([[bx - 46, by - 56], [bx + 46, by - 56]], 4, "#0d9488");
      p.dot(bx + dir * 6, by - 42, 11, "#facc15");
    }

    // 4. Cute rounded cat head + pointed triangular ears
    const hx = bx + dir * 12;
    const hy = by - 118 + Math.sin(time * 3.2 + role.seed) * 3;
    const earTwitch = Math.sin(time * 6 + role.seed) > 0.92 ? 6 : 0;
    for (const s of [-1, 1]) {
      const ex = hx + s * 56;
      const ey = hy - 52;
      const tipX = hx + s * (78 + (s === 1 ? earTwitch : 0));
      const tipY = hy - 122 + (s === 1 ? earTwitch : 0);
      p.poly([[ex - s * 22, ey + 14], [tipX, tipY], [ex + s * 24, ey + 28]], fur, 5.2);
      p.poly([[ex - s * 10, ey + 14], [tipX - s * 7, tipY + 18], [ex + s * 12, ey + 22]], pink, 2.2);
    }
    p.ell(hx, hy, 86, 74, fur, 5.8);
    // Forehead tabby M-stripes
    for (const ox of [-16, 0, 16]) {
      p.stroke([[hx + ox, hy - 68], [hx + ox * 0.7, hy - 46]], 5.5, furDark);
    }
    // Rosy cheeks + whiskers
    for (const s of [-1, 1]) {
      p.ell(hx + s * 52, hy + 18, 13, 8, pink, 0);
      for (const wy of [-4, 6, 16]) {
        p.stroke([[hx + s * 54, hy + 10 + wy * 0.4], [hx + s * 104, hy + 4 + wy]], 3.0, INK);
      }
    }
    // Big glossy cat eyes
    drawAnimalEyes(p, hx + dir * 10, hy - 8, 30, 17, 19, dir, expr, blink, u);
    // Cute pink triangle nose + :3 mouth
    const nx = hx + dir * 12;
    const ny = hy + 14;
    p.poly([[nx - 10, ny - 5], [nx + 10, ny - 5], [nx, ny + 7]], pink, 2.8);
    if (mouthOpen) {
      p.ell(nx, ny + 22, 14, 12, "#991b1b", 3.2);
      p.ell(nx, ny + 27, 9, 5, pink, 0);
    } else {
      p.stroke(curve([nx - 18, ny + 18], [nx - 9, ny + 25], [nx, ny + 15]), 3.4, INK);
      p.stroke(curve([nx, ny + 15], [nx + 9, ny + 25], [nx + 18, ny + 18]), 3.4, INK);
    }
    if (gagFx === "sweat_drop" || expr === "panic") {
      p.ell(hx + dir * 68, hy - 34 + ((time * 18) % 10), 6, 10, "#8bd6ff", 2.5);
    }
    return;
  }

  if (role.build === "emu") {
    const feather = role.skin && role.skin !== "#f1c29b" ? role.skin : "#8b6b4e";
    const featherDark = mul(feather, [0.7, 0.68, 0.66]);
    const legCol = "#5c4033";
    const beakCol = "#f59e0b";
    const bx = 300;
    const by = sole - 255 + bob;

    // 1. Two long strutting/sprinting emu legs
    for (const s of [-1, 1]) {
      const hipX = bx + s * 22;
      const hipY = by + 56;
      const swing = isMoving ? s * stride * 52 : s * 10;
      const lift = isMoving ? Math.max(0, s * stride) * 34 : 0;
      const kneeX = hipX - dir * 18 + swing * 0.45;
      const kneeY = hipY + 95 - lift * 0.4;
      const footX = bx + s * 26 + swing;
      const footY = sole - 12 - lift;
      p.stroke([[hipX, hipY], [kneeX, kneeY], [footX, footY]], 15, INK);
      p.stroke([[hipX, hipY], [kneeX, kneeY], [footX, footY]], 8, legCol);
      // 3-toed bird foot
      p.stroke([[footX - dir * 12, footY], [footX + dir * 28, footY]], 9, INK);
      p.stroke([[footX - dir * 12, footY], [footX + dir * 28, footY]], 5, legCol);
      p.stroke([[footX + dir * 8, footY], [footX + dir * 24, footY - 8]], 5, legCol);
    }

    // 2. Fluffy ruffled tail feathers behind body
    for (const [ox, oy, rx, ry] of [[-86, -12, 34, 24], [-96, 12, 30, 22], [-78, 32, 26, 20]]) {
      p.ell(bx + dir * ox, by + oy, rx, ry, featherDark, 4.5);
    }

    // 3. Big fluffy oval emu body + cute tiny wing
    p.ell(bx, by, 96, 76, feather, 5.8);
    p.ell(bx - dir * 8, by + 6, 56, 36, featherDark, 3.8);

    // 4. Long S-curved fuzzy neck
    const neckBob = isMoving ? Math.sin(time * 15 + role.seed) * 14 : Math.sin(time * 3.5 + role.seed) * 6;
    const n0: P2 = [bx + dir * 56, by - 36];
    const n1: P2 = [bx + dir * (96 + neckBob * 0.4), by - 125];
    const hx = bx + dir * (74 + neckBob);
    const hy = by - 210 + Math.abs(neckBob) * 0.3;
    p.stroke(curve(n0, n1, [hx, hy + 24]), 42, INK);
    p.stroke(curve(n0, n1, [hx, hy + 24]), 30, featherDark);

    // 5. Cute round emu head + wild spiky tuft feathers
    for (const [dx, dy] of [[-18, -56], [0, -64], [16, -54]]) {
      p.stroke([[hx + dx * 0.5, hy - 34], [hx + dx, hy + dy]], 7, INK);
      p.stroke([[hx + dx * 0.5, hy - 34], [hx + dx, hy + dy]], 4, featherDark);
    }
    p.ell(hx, hy, 48, 44, feather, 5.2);

    // 6. Yellow-orange beak (opens when speaking/laughing/shocked)
    const beakBaseX = hx + dir * 36;
    const beakTipX = hx + dir * 92;
    const gap = mouthOpen ? 16 : 2;
    p.poly([[beakBaseX, hy - 12], [beakTipX, hy - gap * 0.5], [beakBaseX, hy + 4]], beakCol, 4.2);
    p.poly([[beakBaseX, hy + 4], [beakTipX - dir * 8, hy + 8 + gap], [beakBaseX, hy + 18]], mul(beakCol, [0.85, 0.8, 0.75]), 4.2);

    // 7. Big hilarious expressive emu eyes
    drawAnimalEyes(p, hx + dir * 12, hy - 10, 18, 15, 17, dir, expr, blink, u);
    return;
  }

  // ---- build === "dog" (Cute Expressive Cartoon Dog) ----
  const fur = role.skin && role.skin !== "#f1c29b" ? role.skin : "#d99b52";
  const furDark = mul(fur, [0.72, 0.68, 0.64]);
  const belly = "#fef3c7";
  const bx = 300;
  const by = sole - 148 + bob;

  // 1. Fast happy wagging tail
  const wag = Math.sin(time * 13 + role.seed) * 32;
  const t0: P2 = [bx - dir * 72, by + 10];
  const t1: P2 = [bx - dir * (118 + wag * 0.3), by - 36 + wag * 0.4];
  const t2: P2 = [bx - dir * (132 - wag * 0.6), by - 96 + wag * 0.2];
  p.stroke(curve(t0, t1, t2), 24, INK);
  p.stroke(curve(t0, t1, t2), 14, fur);

  // 2. Cute dog body + cream belly
  p.ell(bx, by + 18, 84, 92, fur, 5.5);
  p.ell(bx + dir * 12, by + 28, 48, 60, belly, 0);

  // 3. Paws (animated walk/run)
  for (const s of [-1, 1]) {
    const px = bx + s * 38 + (isMoving ? s * stride * 26 : 0);
    const py = sole - 18 - (isMoving ? Math.max(0, s * stride) * 20 : 0);
    p.ell(px, py, 26, 16, belly, 4.5);
    p.stroke([[px - 6, py + 2], [px - 6, py + 11]], 2.6, INK);
    p.stroke([[px + 6, py + 2], [px + 6, py + 11]], 2.6, INK);
  }

  // 4. Red collar + shiny gold dog tag
  p.stroke([[bx - 48, by - 58], [bx + 50, by - 58]], 16, "#dc2626");
  p.ell(bx + dir * 14, by - 42, 12, 12, "#facc15", 3.2);

  // 5. Head + adorable bouncing floppy ears
  const hx = bx + dir * 14;
  const hy = by - 122 + Math.sin(time * 3.5 + role.seed) * 3;
  const earBounce = Math.abs(Math.sin(time * 8 + role.seed)) * (isMoving ? 14 : 4);
  for (const s of [-1, 1]) {
    p.ell(hx + s * 80, hy + 8 - earBounce, 26, 56, furDark, 5.0);
  }
  p.ell(hx, hy, 86, 76, fur, 5.8);
  // Cream muzzle + shiny black button nose
  const mx = hx + dir * 20;
  const my = hy + 20;
  p.ell(mx, my, 42, 30, belly, 4.0);
  p.ell(mx + dir * 6, my - 12, 16, 11, INK, 0);
  p.dot(mx + dir * 2, my - 15, 4, "#ffffff");
  // Happy smile + pink tongue
  if (mouthOpen || expr === "neutral" || expr === "proud") {
    p.ell(mx + dir * 4, my + 20, 12, mouthOpen ? 16 : 11, "#f472b6", 3.0);
  }
  p.stroke(curve([mx - 20, my + 6], [mx, my + 18], [mx + 22, my + 6]), 3.6, INK);
  // Big expressive puppy eyes
  drawAnimalEyes(p, hx + dir * 10, hy - 12, 30, 17, 19, dir, expr, blink, u);
  // Mayor / festive accessories when dog wears a hat (e.g. Mayor Duke in top_hat + bow-tie)
  if (role.hat && role.hat !== "none") {
    // Red bow-tie at collar
    const bty = by - 42;
    const btx = bx + dir * 14;
    p.poly([[btx, bty], [btx - 24, bty - 12], [btx - 24, bty + 12]], "#dc2626", 3.5);
    p.poly([[btx, bty], [btx + 24, bty - 12], [btx + 24, bty + 12]], "#dc2626", 3.5);
    p.dot(btx, bty, 8, "#facc15");
    if (role.hat === "royal_crown") {
      p.poly([[hx - 34, hy - 64], [hx - 38, hy - 102], [hx - 16, hy - 84], [hx, hy - 110], [hx + 16, hy - 84], [hx + 38, hy - 102], [hx + 34, hy - 64]], "#facc15", 4.2);
    } else {
      // Classic miniature top hat
      p.poly([[hx - 54, hy - 66], [hx + 54, hy - 66], [hx + 50, hy - 56], [hx - 50, hy - 56]], "#1e293b", 4.0);
      p.rrect(hx - 34, hy - 118, 68, 54, 6, "#1e293b", 4.2);
      p.poly([[hx - 34, hy - 78], [hx + 34, hy - 78], [hx + 34, hy - 66], [hx - 34, hy - 66]], "#dc2626", 2.5);
    }
  }
  void light;
};

export type CharacterPoseOpts = {
  expr: Expression;
  pose: ActionPose;
  mouth: MouthState;
  mouthMood: MouthMood;
  speaking: boolean;
  gagFx: GagFxType;
  shotTime: number;
  time: number;
  facing: -1 | 0 | 1;
  blink: number;
  light?: number;
  motionType?: string;
  motionU?: number;
};

const footStroke = (p: Pen, a: P2, b: P2, w: number, col: string) => {
  if (col !== INK) p.stroke([a, b], w + 3, INK);
  p.stroke([a, b], w, col);
};

export const drawCharacter = (p: Pen, role: CastRole, opts: CharacterPoseOpts) => {
  if (role.build === "cat" || role.build === "emu" || role.build === "dog") {
    drawAnimalCharacter(p, role, opts);
    return;
  }
  const {
    expr,
    pose,
    mouth,
    mouthMood,
    speaking,
    gagFx,
    shotTime,
    time,
    facing,
    blink,
    light = DEF_LIGHT,
    motionType,
    motionU = 0,
  } = opts;
  const pal = OUTFIT_PALETTES[role.outfit] ?? OUTFIT_PALETTES.civilian_hoodie;
  const effectiveHairCol = role.hair_color || pal.hair || "#3b281c";
  const Bd = BUILD[role.build] ?? BUILD.adult;
  const H = headBlob(role.seed, Bd.a, facing);
  const W = 2 * H.a;
  const HH = 2 * H.b;
  const u = W / 100;
  const sole = 975;
  const thick = thickAngle(light);
  const ow = 5 * u;
  const dir = facing || 1;

  // ==================== TRUE PRONE CRAWLING POSE (horizontal low on tunnel floor + dirt dust) ====================
  if (pose === "crawling") {
    const cyc = time * 8.5 + role.seed;
    const armA = Math.sin(cyc);
    const armB = Math.sin(cyc + Math.PI);
    const bodyY = sole - 96 + Math.sin(cyc * 2) * 7;
    const hipX = 300 - dir * 72;
    const shX = 300 + dir * 56;
    const legCol = mix(pal.pants, INK, 0.55);
    const armCol = mix(pal.top, INK, 0.5);
    const legW = 5.8 * u;
    const footW = 7.5 * u;

    // 1. Dirt-dust puff clouds kicked up behind crawling knees/boots
    for (let i = 0; i < 3; i++) {
      const pu = (time * 1.9 + i * 0.34) % 1;
      const dx = hipX - dir * (95 + pu * 95);
      const dy = sole - 22 - pu * 48 - (i % 2) * 14;
      const r = (18 + pu * 22) * (1 - pu * 0.55);
      p.ell(dx, dy, r * 1.25, r, "#b58b67", 3.5);
    }

    // 2. Trailing alternating prone crawl legs/knees
    for (const [phase, depthOff] of [
      [armB, -10],
      [armA, 8],
    ] as const) {
      const kneeX = hipX - dir * (48 + phase * 26);
      const kneeY = sole - 18 - Math.max(0, phase) * 16 + depthOff * 0.3;
      const footX = kneeX - dir * (66 - phase * 18);
      const footY = sole - 12 - Math.max(0, -phase) * 20;
      p.stroke(curve([hipX, bodyY + 12], [kneeX, kneeY], [footX, footY]), legW, legCol);
      footStroke(p, [footX, footY], [footX - dir * 8 * u, footY - 14 * u], footW, pal.shoes);
    }

    // 3. Back crawl arm reaching forward
    const backHand: P2 = [shX + dir * (64 + armB * 38), sole - 14 - Math.max(0, armB) * 18];
    p.stroke(curve([shX, bodyY - 8], [shX + dir * 32, bodyY + 46], backHand), 5.2 * u, armCol);
    p.dot(backHand[0], backHand[1], 5.5 * u);

    // 4. Horizontal prone torso bean tilted ~76 deg along tunnel floor
    const tcx = (hipX + shX) * 0.5;
    const tcy = bodyY - 4;
    p.rot = [rad(dir * 76 + Math.sin(cyc) * 4), tcx, tcy];
    const T: Blob = {
      a: ((Bd.tw / 2) * W) / 1.08,
      b: 92,
      nTop: 2.2,
      nBot: 2.6,
      egg: 0.1,
      asym: 0.03 * facing,
      rot: 0,
      noise: 0.006,
      seed: role.seed + 7,
    };
    const tp = blobPts(tcx, tcy, T);
    p.gradFill(tp, pal.top, mul(pal.top, SH_CLOTH), light);
    p.inkRing(tp, ow, thick);
    p.rot = null;

    // 5. Head lifted forward at front of prone body looking ahead along tunnel
    const headX = shX + dir * 74;
    const headY = bodyY - 66;
    p.rot = [rad(-dir * 12 + Math.sin(cyc) * 3), headX, headY];
    const hp = blobPts(headX, headY, H);
    const angerMix = gagFx === "anger_purple" ? clamp(0.45 + 0.5 * Math.min(1, shotTime * 2.2), 0, 0.92) : 0;
    const effectiveSkin = angerMix > 0 ? mix(role.skin, "#8d48c4", angerMix) : role.skin;
    p.shadedFill(hp, effectiveSkin, mul(effectiveSkin, SH_SKIN), light, H.a);
    p.inkRing(hp, ow, thick);
    drawHairFront(p, role, pal.hair, hp, H, headX, headY, light);

    const F = FACE[expr];
    const fx = headX + 7 * u * facing;
    const ex = 13 * u;
    const ey = headY;
    for (const side of [-1, 1]) {
      const x = fx + side * ex;
      const kind = eyeKind(F.eye[side < 0 ? 0 : 1], blink);
      drawEye(p, kind, x, ey, u, side, dir * 0.7, effectiveSkin);
      const [dI, dO] = side < 0 ? F.browL : F.browR;
      taper(p, [x - side * 8.5 * u, ey - 20 * u + dI * u], [x + side * 8.5 * u, ey - 20 * u + dO * u], 5 * u, 2.5 * u);
    }
    const mx = headX + 8 * u * facing;
    const my = headY + 20 * u;
    const activeMouth: MouthK = mouth === "wide" ? "talkWide" : mouth === "mid" ? "talkPos" : F.mouth;
    drawMouth(p, activeMouth, mx, my, u);
    drawHat(p, role, H, headX, headY, light, facing);
    if (gagFx === "sweat_drop" || expr === "panic") {
      p.ell(headX + 42 * u * dir, headY - 22 * u + ((time * 18) % 8) * u, 4.2 * u, 7.2 * u, "#8bd6ff", 2.4 * u);
    }
    p.rot = null;

    // 6. Front pulling crawl arm
    const frontHand: P2 = [shX + dir * (68 + armA * 42), sole - 12 - Math.max(0, armA) * 16];
    p.stroke(curve([shX - dir * 8, bodyY + 12], [shX + dir * 34, bodyY + 54], frontHand), 5.2 * u, armCol);
    p.dot(frontHand[0], frontHand[1], 5.5 * u);
    return;
  }

  // Pose kinematics (measured bob 3-7%, lean 1-7 deg, planted feet unless running)
  let bodyBob = 3.5 * Math.sin(time * 2.8 + role.seed);
  let torsoLean = 1.2 * Math.sin(time * 1.5 + role.seed);
  let headTilt = 0;
  let look = facing * 0.55;
  let crouch = 0;
  let stride = 0;

  if (pose === "digging") {
    const cyc = Math.sin(time * 8.5 + role.seed);
    bodyBob = 14 + cyc * 14;
    torsoLean = dir * (10 + cyc * 6);
    headTilt = dir * 4;
  } else if (pose === "sawing") {
    const cyc = Math.sin(time * 14 + role.seed);
    bodyBob = 8 + Math.abs(cyc) * 6;
    torsoLean = dir * (9 + cyc * 3);
  } else if (pose === "running") {
    stride = Math.sin(time * 15 + role.seed);
    bodyBob = -18 * Math.abs(stride);
    torsoLean = dir * 11;
  } else if (pose === "laughing_point") {
    bodyBob = -10 * Math.abs(Math.sin(time * 12));
    torsoLean = -dir * 6;
    headTilt = -dir * 6;
  } else if (pose === "facepalm") {
    const k = clamp(shotTime / 0.25, 0, 1);
    torsoLean = -2 * dir * k;
    headTilt = 8 * dir * k;
    bodyBob = 10 * k;
  } else if (pose === "smug_wink") {
    torsoLean = -dir * 4;
    headTilt = -dir * 3;
  } else if (pose === "chopping_axe") {
    const cyc = Math.sin(time * 9.0 + role.seed);
    bodyBob = 10 + cyc * 12;
    torsoLean = dir * (10 + cyc * 8);
  } else if (pose === "hammering") {
    const cyc = Math.sin(time * 10.0 + role.seed);
    bodyBob = 8 + Math.max(0, cyc) * 14;
    torsoLean = dir * (8 + cyc * 7);
  } else if (pose === "lifting_overhead") {
    bodyBob = -14 + Math.sin(time * 6.0 + role.seed) * 6;
    torsoLean = -dir * 4;
  } else if (pose === "cheering") {
    bodyBob = -18 * Math.abs(Math.sin(time * 10.0 + role.seed));
    headTilt = -dir * 5;
  } else if (pose === "curled_hiding") {
    crouch = 0.62 * HH;
    torsoLean = dir * 18;
    headTilt = dir * 12;
  } else if (pose === "bracing_wind") {
    torsoLean = dir * 16;
    headTilt = -dir * 6;
    bodyBob = 8 + Math.sin(time * 16) * 4;
  } else if (pose === "holding_phone") {
    torsoLean = dir * 8;
    headTilt = dir * 14;
    bodyBob = Math.sin(time * 3.2) * 2;
  } else if (pose === "golf_swing") {
    const sw = Math.sin(time * 6.5);
    torsoLean = dir * (6 + sw * 14);
    headTilt = dir * 5;
    bodyBob = 4 + Math.abs(sw) * 4;
  } else if (pose === "sitting") {
    crouch = 0.28 * HH;
    bodyBob = Math.sin(time * 2.4 + role.seed) * 2.5;
    torsoLean = dir * 2.5 + Math.sin(time * 1.6 + role.seed) * 1.4;
    headTilt = Math.sin(time * 1.4 + role.seed) * 2.0;
  } else if (speaking) {
    bodyBob = -10 * Math.abs(Math.sin(time * 9.5 + role.seed));
    torsoLean = 2.5 * dir + 1.5 * Math.sin(time * 4.5);
  }

  const mActive = motionType && motionType !== "idle" ? motionType : null;
  if (mActive === "walk") {
    stride = Math.sin(time * 8.5 + role.seed);
    bodyBob = -8 * Math.abs(stride);
    torsoLean = dir * 5;
  } else if (mActive === "run") {
    stride = Math.sin(time * 14.5 + role.seed);
    bodyBob = -14 * Math.abs(stride);
    torsoLean = dir * 13;
  } else if (mActive === "jump") {
    if (motionU < 0.18) {
      crouch = 0.24 * HH;
      torsoLean = dir * 10;
    } else {
      bodyBob = -16;
      torsoLean = dir * 6;
    }
  } else if (mActive === "launch" || mActive === "fall") {
    stride = Math.sin(time * 22 + role.seed);
    torsoLean = -dir * 12;
  } else if (mActive === "trip_tumble") {
    crouch = 0.32 * HH;
    torsoLean = dir * 20;
  } else if (mActive === "climb") {
    stride = Math.sin(time * 9 + role.seed);
    torsoLean = dir * 8;
  } else if (mActive === "slide") {
    crouch = 0.22 * HH;
    torsoLean = -dir * 18;
  } else if (mActive === "float") {
    bodyBob = Math.sin(time * 3.5 + role.seed) * 10;
    torsoLean = Math.sin(time * 2.2 + role.seed) * 5;
  }

  const torsoBot = sole - Bd.legs * HH + bodyBob + crouch;
  const chin = torsoBot - Bd.torso * HH;
  const hc = chin - H.b;
  const hipY = torsoBot - 0.12 * HH;
  const legCol = mix(pal.pants, INK, 0.55);
  const armCol = mix(pal.top, INK, 0.5);
  const legW = 5.8 * u;
  const footW = 7.5 * u;

  // ---- 1. Stick legs & feet ----
  p.rot = null;
  for (const side of [-1, 1]) {
    const hx = 300 + side * 15 * u;
    if (mActive === "launch" || mActive === "fall") {
      // Wild airborne kicking legs
      const kick = Math.sin(time * 22 + side * 2.1 + role.seed);
      const kx = hx + side * 24 * u + kick * 28 * u;
      const ky = hipY + 34 * u + kick * 18 * u;
      const fx = kx + side * 18 * u - kick * 24 * u;
      const fy = ky + 28 * u - Math.abs(kick) * 18 * u;
      p.stroke([[hx, hipY], [kx, ky], [fx, fy]], legW, legCol);
      footStroke(p, [fx - side * 4 * u, fy], [fx + side * 12 * u, fy + 2 * u], footW, pal.shoes);
    } else if (mActive === "jump" && motionU >= 0.18 && motionU <= 0.88) {
      // Mid-air knee tuck
      const kx = hx + dir * 24 * u + side * 8 * u;
      const ky = hipY + 12 * u;
      const fx = hx - dir * 10 * u + side * 12 * u;
      const fy = hipY + 46 * u;
      p.stroke([[hx, hipY], [kx, ky], [fx, fy]], legW, legCol);
      footStroke(p, [fx - side * 3 * u, fy], [fx + dir * 12 * u, fy + 2 * u], footW, pal.shoes);
    } else if (pose === "sitting") {
      // Clean seated stool + symmetrically bent legs
      if (side === -1) {
        const seatY = hipY + 10 * u;
        p.stroke([[300 - 20 * u, seatY], [300 - 24 * u, sole - 2 * u]], 7 * u, "#6b4423");
        p.stroke([[300 + 20 * u, seatY], [300 + 24 * u, sole - 2 * u]], 7 * u, "#6b4423");
        p.poly(
          [
            [300 - 30 * u, seatY - 6 * u],
            [300 + 30 * u, seatY - 6 * u],
            [300 + 30 * u, seatY + 5 * u],
            [300 - 30 * u, seatY + 5 * u],
          ],
          "#8b5a2b",
          ow * 0.7
        );
      }
      const kx = hx + dir * (22 * u) + side * 8 * u;
      const ky = hipY + 12 * u;
      const fx = kx + dir * (4 * u);
      const fy = sole - 4 * u;
      p.stroke([[hx, hipY], [kx, ky], [fx, fy]], legW, legCol);
      footStroke(p, [fx - dir * 3 * u, fy], [fx + dir * 13 * u, fy + 0.5 * u], footW, pal.shoes);
    } else {
      const isWalkRun = pose === "running" || mActive === "walk" || mActive === "run" || mActive === "climb";
      const runAmp = mActive === "walk" ? 28 : 42;
      const runOff = isWalkRun ? side * stride * runAmp * u : 0;
      const fx = 300 + side * 22 * u + runOff;
      const fy = sole - 4 * u - (isWalkRun ? Math.max(0, side * stride) * (mActive === "walk" ? 14 : 22) * u : 0);
      const kneeBend = side * (2 * u + crouch * 0.25) + (isWalkRun ? dir * 14 * u : 0);
      const knee: P2 = [(hx + fx) / 2 + kneeBend, (hipY + fy) / 2];
      p.stroke(curve([hx, hipY], knee, [fx, fy]), legW, legCol);
      footStroke(p, [fx - side * 3 * u, fy], [fx + side * 13 * u, fy + 0.5 * u], footW, pal.shoes);
    }
  }

  // ---- 2. Torso bean + action pose arms ----
  p.rot = torsoLean ? [rad(torsoLean), 300, hipY] : null;
  const T: Blob = {
    a: ((Bd.tw / 2) * W) / 1.06,
    b: 0.5 * (torsoBot - (chin - 0.25 * HH)),
    nTop: 2.2,
    nBot: 2.6,
    egg: role.build === "stout" ? 0.17 : 0.12,
    asym: 0.04 * facing,
    rot: 0,
    noise: 0.006,
    seed: role.seed + 7,
  };
  const tcx = 300 + 3 * u * facing;
  const tcy = torsoBot - T.b;
  const tp = blobPts(tcx, tcy, T);

  const sh = (side: number): P2 => [tcx + side * 0.85 * T.a, chin + 0.12 * HH];
  const hang = (side: number): [P2, P2, P2] => {
    const S = sh(side);
    const ex = tcx + side * (1.12 * T.a + 4 * u);
    return [S, [ex, S[1] + 0.48 * HH], [ex + side * 3 * u, chin + 1.02 * HH]];
  };

  type Arm = { pts: [P2, P2, P2]; front: boolean };
  const arms: Arm[] = [];
  let propDraw: (() => void) | null = null;

  if (mActive === "launch" || mActive === "fall") {
    // Windmill arms wildly while airborne
    for (const side of [-1, 1]) {
      const S = sh(side);
      const ang = time * 18 * side + role.seed;
      const ex = S[0] + Math.cos(ang) * 32 * u;
      const ey = S[1] + Math.sin(ang) * 32 * u;
      const hx = S[0] + Math.cos(ang + 0.35) * 62 * u;
      const hy = S[1] + Math.sin(ang + 0.35) * 62 * u;
      arms.push({ pts: [S, [ex, ey], [hx, hy]], front: side === dir });
    }
  } else if (mActive === "walk" || mActive === "run") {
    // Opposite arm/leg pumping swing
    const amp = mActive === "run" ? 34 : 22;
    for (const side of [-1, 1]) {
      const S = sh(side);
      const sw = -side * stride * amp * u;
      arms.push({
        pts: [S, [S[0] + side * 12 * u + sw * 0.5, S[1] + 0.38 * HH], [S[0] + side * 8 * u + sw, S[1] + 0.72 * HH - Math.abs(sw) * 0.25]],
        front: side === dir,
      });
    }
  } else if (mActive === "climb") {
    for (const side of [-1, 1]) {
      const S = sh(side);
      const reach = side * stride * 28 * u;
      arms.push({
        pts: [S, [S[0] + side * 18 * u, S[1] - 12 * u + reach * 0.4], [S[0] + dir * 20 * u, S[1] - 36 * u + reach]],
        front: side === dir,
      });
    }
  } else if (pose === "digging") {
    const cyc = Math.sin(time * 8.5 + role.seed);
    const handA: P2 = [tcx + dir * (1.35 * T.a + 18 * u), chin + (0.48 + cyc * 0.16) * HH];
    const handB: P2 = [tcx + dir * (0.95 * T.a + 28 * u), chin + (0.72 + cyc * 0.2) * HH];
    arms.push({ pts: [sh(-dir), [tcx + dir * 0.4 * T.a, handA[1]], handA], front: false });
    arms.push({ pts: [sh(dir), [tcx + dir * 1.15 * T.a, handB[1] - 12 * u], handB], front: true });
    propDraw = () => {
      // Shovel shaft + steel blade
      const topEnd: P2 = [handA[0] - dir * 16 * u, handA[1] - 32 * u];
      const tip: P2 = [handB[0] + dir * 34 * u, handB[1] + 68 * u];
      p.stroke([topEnd, tip], 7 * u, "#8f5c34");
      p.stroke([topEnd, tip], 2.5 * u, INK);
      p.poly(
        [
          [tip[0] - dir * 14 * u, tip[1] - 8 * u],
          [tip[0] + dir * 16 * u, tip[1] - 4 * u],
          [tip[0] + dir * 18 * u, tip[1] + 34 * u],
          [tip[0] - dir * 6 * u, tip[1] + 32 * u],
        ],
        "#8c96a4",
        4 * u
      );
    };
  } else if (pose === "sawing") {
    const cyc = Math.sin(time * 14 + role.seed) * 18 * u;
    const hand: P2 = [tcx + dir * (1.3 * T.a + 26 * u + cyc), chin + 0.48 * HH];
    arms.push({ pts: hang(-dir), front: false });
    arms.push({ pts: [sh(dir), [tcx + dir * 1.15 * T.a, chin + 0.35 * HH], hand], front: true });
    propDraw = () => {
      // Metal hacksaw frame & blade
      p.stroke(
        [
          [hand[0], hand[1] - 14 * u],
          [hand[0] + dir * 56 * u, hand[1] - 14 * u],
          [hand[0] + dir * 56 * u, hand[1] + 6 * u],
          [hand[0], hand[1] + 6 * u],
        ],
        4.5 * u,
        "#c94238"
      );
      p.stroke([[hand[0], hand[1] + 6 * u], [hand[0] + dir * 56 * u, hand[1] + 6 * u]], 3 * u, "#cfd8e2");
    };
  } else if (pose === "peeking_binoculars") {
    const bPos: P2 = [300 + dir * 24 * u, hc + 2 * u];
    arms.push({ pts: [sh(-dir), [tcx - dir * 0.5 * T.a, chin], bPos], front: true });
    arms.push({ pts: [sh(dir), [tcx + dir * 1.1 * T.a, chin], bPos], front: true });
    propDraw = () => {
      p.poly(
        [
          [bPos[0] - 8 * u, bPos[1] - 10 * u],
          [bPos[0] + dir * 32 * u, bPos[1] - 14 * u],
          [bPos[0] + dir * 32 * u, bPos[1] + 12 * u],
          [bPos[0] - 8 * u, bPos[1] + 10 * u],
        ],
        "#363d4a",
        4 * u
      );
      p.ell(bPos[0] + dir * 32 * u, bPos[1] - 1 * u, 6 * u, 11 * u, "#8bd6ff", 3 * u);
    };
  } else if (pose === "holding_newspaper") {
    const hand: P2 = [tcx + dir * (1.15 * T.a + 18 * u), chin + 0.42 * HH];
    arms.push({ pts: hang(-dir), front: false });
    arms.push({ pts: [sh(dir), [tcx + dir * 1.1 * T.a, chin + 0.55 * HH], hand], front: true });
    propDraw = () => {
      p.poly(
        [
          [hand[0] - 18 * u, hand[1] - 32 * u],
          [hand[0] + 24 * u, hand[1] - 28 * u],
          [hand[0] + 20 * u, hand[1] + 22 * u],
          [hand[0] - 22 * u, hand[1] + 18 * u],
        ],
        "#f2ead7",
        4 * u
      );
      p.stroke([[hand[0] - 12 * u, hand[1] - 18 * u], [hand[0] + 14 * u, hand[1] - 16 * u]], 4 * u, INK);
    };
  } else if (pose === "holding_mug") {
    const hand: P2 = [tcx + dir * (1.2 * T.a + 16 * u), chin + 0.42 * HH];
    arms.push({ pts: hang(-dir), front: false });
    arms.push({ pts: [sh(dir), [tcx + dir * 1.15 * T.a, chin + 0.52 * HH], hand], front: true });
    propDraw = () => {
      p.poly(
        [
          [hand[0] - 10 * u, hand[1] - 14 * u],
          [hand[0] + 12 * u, hand[1] - 14 * u],
          [hand[0] + 10 * u, hand[1] + 12 * u],
          [hand[0] - 8 * u, hand[1] + 12 * u],
        ],
        "#f7f3ea",
        3.5 * u
      );
    };
  } else if (pose === "pointing" || pose === "laughing_point") {
    arms.push({ pts: hang(-dir), front: false });
    const S = sh(dir);
    arms.push({
      pts: [S, [tcx + dir * (1.25 * T.a + 14 * u), S[1] + 0.08 * HH], [tcx + dir * (1.55 * T.a + 44 * u), S[1] - 0.05 * HH]],
      front: true,
    });
  } else if (pose === "saluting") {
    arms.push({ pts: hang(-dir), front: false });
    arms.push({
      pts: [sh(dir), [tcx + dir * (1.35 * T.a + 14 * u), chin - 0.1 * HH], [300 + dir * 24 * u, hc - 22 * u]],
      front: true,
    });
  } else if (pose === "facepalm") {
    arms.push({ pts: hang(-dir), front: false });
    const k = clamp(shotTime / 0.25, 0, 1);
    const rest = hang(dir);
    const handTarget: P2 = [300 + 8 * u * facing, hc + 4 * u];
    arms.push({
      pts: [
        sh(dir),
        [rest[1][0] + (tcx + dir * (1.18 * T.a + 10 * u) - rest[1][0]) * k, rest[1][1] + (chin - 0.05 * HH - rest[1][1]) * k],
        [rest[2][0] + (handTarget[0] - rest[2][0]) * k, rest[2][1] + (handTarget[1] - rest[2][1]) * k],
      ],
      front: true,
    });
  } else if (pose === "running") {
    for (const side of [-1, 1]) {
      const S = sh(side);
      const sw = side * stride * 26 * u;
      arms.push({
        pts: [S, [tcx + side * (1.1 * T.a) + sw * 0.5, S[1] + 0.3 * HH], [tcx + side * (1.25 * T.a) + sw, S[1] + 0.12 * HH]],
        front: side === dir,
      });
    }
  } else if (pose === "chopping_axe") {
    const swing = Math.sin(time * 9.0 + role.seed);
    const hand: P2 = [tcx + dir * (1.28 * T.a + 22 * u), chin + (0.15 + swing * 0.35) * HH];
    arms.push({ pts: [sh(-dir), [tcx + dir * 0.4 * T.a, hand[1] - 12 * u], hand], front: false });
    arms.push({ pts: [sh(dir), [tcx + dir * 1.15 * T.a, hand[1] - 10 * u], hand], front: true });
    propDraw = () => {
      const tip: P2 = [hand[0] + dir * 56 * u, hand[1] - (48 - swing * 50) * u];
      // Thick wooden handle with dark ink outline
      p.stroke([hand, tip], 10 * u, "#241726");
      p.stroke([hand, tip], 6.5 * u, "#7c4724");
      // Large shiny curved steel axe blade
      const dx = tip[0] - hand[0];
      const dy = tip[1] - hand[1];
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = (-dy / len) * dir;
      const ny = (dx / len) * dir;
      p.poly(
        [
          [tip[0] - nx * 8 * u, tip[1] - ny * 8 * u],
          [tip[0] + nx * 24 * u - (dx / len) * 14 * u, tip[1] + ny * 24 * u - (dy / len) * 14 * u],
          [tip[0] + nx * 32 * u + (dx / len) * 6 * u, tip[1] + ny * 32 * u + (dy / len) * 6 * u],
          [tip[0] + nx * 22 * u + (dx / len) * 24 * u, tip[1] + ny * 22 * u + (dy / len) * 24 * u],
          [tip[0] - nx * 4 * u + (dx / len) * 10 * u, tip[1] - ny * 4 * u + (dy / len) * 10 * u],
        ],
        "#cbd5e1",
        4.5 * u
      );
      p.stroke(
        [
          [tip[0] + nx * 24 * u - (dx / len) * 4 * u, tip[1] + ny * 24 * u - (dy / len) * 4 * u],
          [tip[0] + nx * 26 * u + (dx / len) * 14 * u, tip[1] + ny * 26 * u + (dy / len) * 14 * u],
        ],
        3.5 * u,
        "#f8fafc"
      );
    };
  } else if (pose === "hammering") {
    const swing = Math.sin(time * 10.0 + role.seed);
    const hand: P2 = [tcx + dir * (1.2 * T.a + 20 * u), chin + (0.12 + swing * 0.34) * HH];
    arms.push({ pts: hang(-dir), front: false });
    arms.push({ pts: [sh(dir), [tcx + dir * 1.15 * T.a, hand[1] - 8 * u], hand], front: true });
    propDraw = () => {
      const tip: P2 = [hand[0] + dir * 36 * u, hand[1] - (36 - swing * 40) * u];
      p.stroke([hand, tip], 6 * u, "#8c5832");
      p.poly([[tip[0] - 18 * u, tip[1] - 10 * u], [tip[0] + 18 * u, tip[1] - 10 * u], [tip[0] + 18 * u, tip[1] + 12 * u], [tip[0] - 18 * u, tip[1] + 12 * u]], "#475569", 4 * u);
    };
  } else if (pose === "lifting_overhead") {
    const palmY = hc - H.b - 28 * u;
    for (const side of [-1, 1]) {
      const S = sh(side);
      const hx = tcx + side * (0.72 * T.a);
      arms.push({ pts: [S, [tcx + side * (1.18 * T.a), hc - 34 * u], [hx, palmY]], front: true });
      propDraw = () => {
        for (const ps of [-1, 1]) {
          const px = tcx + ps * (0.72 * T.a);
          p.poly(
            [
              [px - 12 * u, palmY + 4 * u],
              [px + 12 * u, palmY + 4 * u],
              [px + 14 * u, palmY - 6 * u],
              [px - 14 * u, palmY - 6 * u],
            ],
            "#f5d0b5",
            3.5 * u
          );
        }
      };
    }
  } else if (pose === "cheering") {
    for (const side of [-1, 1]) {
      const S = sh(side);
      const wave = Math.sin(time * 12 + side) * 14 * u;
      arms.push({ pts: [S, [tcx + side * 1.2 * T.a, hc - 10 * u], [tcx + side * 1.55 * T.a, hc - 68 * u + wave]], front: true });
    }
  } else if (pose === "holding_briefcase") {
    const hand: P2 = [tcx + dir * (1.15 * T.a + 8 * u), chin + 0.92 * HH];
    arms.push({ pts: hang(-dir), front: false });
    arms.push({ pts: [sh(dir), [tcx + dir * 1.15 * T.a, chin + 0.45 * HH], hand], front: true });
    propDraw = () => {
      p.poly([[hand[0] - 26 * u, hand[1] + 4 * u], [hand[0] + 26 * u, hand[1] + 4 * u], [hand[0] + 28 * u, hand[1] + 44 * u], [hand[0] - 28 * u, hand[1] + 44 * u]], "#7c4724", 4 * u);
      p.stroke([[hand[0] - 12 * u, hand[1] + 12 * u], [hand[0] + 12 * u, hand[1] + 12 * u]], 4 * u, "#fbbf24");
    };
  } else if (pose === "eating_feast") {
    const hand: P2 = [tcx + dir * (1.1 * T.a + 14 * u), chin + 0.35 * HH];
    arms.push({ pts: hang(-dir), front: false });
    arms.push({ pts: [sh(dir), [tcx + dir * 1.15 * T.a, chin + 0.55 * HH], hand], front: true });
    propDraw = () => {
      const px = hand[0] + dir * 18 * u;
      const py = hand[1] + 10 * u;
      p.ell(px, py, 30 * u, 11 * u, "#f8fafc", 4 * u);
      p.ell(px, py - 5 * u, 18 * u, 8 * u, "#b45309", 3 * u);
      // Silver fork & rising steam wisps
      p.stroke([[hand[0], hand[1] - 4 * u], [hand[0] + dir * 20 * u, hand[1] - 20 * u]], 3.5 * u, "#cbd5e1");
      const sw = Math.sin(time * 6) * 4 * u;
      p.stroke([[px - 8 * u, py - 18 * u], [px - 8 * u + sw, py - 34 * u]], 2.5 * u, "rgba(255,255,255,0.75)");
      p.stroke([[px + 8 * u, py - 16 * u], [px + 8 * u - sw, py - 32 * u]], 2.5 * u, "rgba(255,255,255,0.75)");
    };
  } else if (pose === "shaving_knife") {
    const hand: P2 = [tcx + dir * (1.25 * T.a + 18 * u), chin + 0.44 * HH];
    arms.push({ pts: hang(-dir), front: false });
    arms.push({ pts: [sh(dir), [tcx + dir * 1.1 * T.a, chin + 0.5 * HH], hand], front: true });
    propDraw = () => {
      // Embossed gold coin + large shiny knife blade + falling gold curl shaving
      const cxCoin = hand[0] + dir * 20 * u;
      const cyCoin = hand[1] + 10 * u;
      p.ell(cxCoin, cyCoin, 16 * u, 16 * u, "#eab308", 4 * u);
      p.stroke([[cxCoin - 6 * u, cyCoin], [cxCoin + 6 * u, cyCoin]], 2.5 * u, "#92400e");
      p.poly(
        [
          [hand[0], hand[1] - 12 * u],
          [hand[0] + dir * 36 * u, hand[1] - 2 * u],
          [hand[0] + dir * 28 * u, hand[1] + 10 * u],
          [hand[0] - dir * 4 * u, hand[1] - 2 * u],
        ],
        "#e2e8f0",
        3.5 * u
      );
      p.stroke([[cxCoin + dir * 12 * u, cyCoin + 12 * u], [cxCoin + dir * 16 * u, cyCoin + 28 * u]], 3 * u, "#fde047");
    };
  } else if (pose === "curled_hiding") {
    for (const side of [-1, 1]) {
      const S = sh(side);
      arms.push({ pts: [S, [tcx + side * 0.78 * T.a, chin + 0.36 * HH], [tcx + side * 0.18 * T.a, chin + 0.58 * HH]], front: true });
    }
  } else if (pose === "bracing_wind") {
    arms.push({ pts: [sh(dir), [tcx + dir * 1.1 * T.a, hc], [300 + dir * 12 * u, hc - 38 * u]], front: true });
    arms.push({ pts: [sh(-dir), [tcx - dir * 0.8 * T.a, chin + 0.25 * HH], [tcx - dir * 1.3 * T.a, chin + 0.1 * HH]], front: false });
    propDraw = () => {
      const wy = Math.sin(time * 12) * 8 * u;
      p.stroke([[tcx - 95 * u, hc - 10 * u + wy], [tcx - 35 * u, hc - 10 * u + wy]], 3 * u, "rgba(186,230,253,0.85)");
      p.stroke([[tcx - 110 * u, chin + 20 * u - wy], [tcx - 45 * u, chin + 20 * u - wy]], 3 * u, "rgba(186,230,253,0.85)");
    };
  } else if (pose === "holding_gift") {
    const hand: P2 = [tcx + dir * (1.15 * T.a + 14 * u), chin + 0.42 * HH];
    arms.push({ pts: [sh(-dir), [tcx + dir * 0.4 * T.a, hand[1] + 6 * u], [hand[0] - dir * 10 * u, hand[1] + 8 * u]], front: false });
    arms.push({ pts: [sh(dir), [tcx + dir * 1.1 * T.a, chin + 0.55 * HH], hand], front: true });
    propDraw = () => {
      const gx = hand[0] + dir * 14 * u;
      const gy = hand[1] - 4 * u;
      p.poly([[gx - 22 * u, gy - 18 * u], [gx + 22 * u, gy - 18 * u], [gx + 22 * u, gy + 18 * u], [gx - 22 * u, gy + 18 * u]], "#ec4899", 4 * u);
      p.stroke([[gx, gy - 18 * u], [gx, gy + 18 * u]], 5 * u, "#fde047");
      p.stroke([[gx - 22 * u, gy], [gx + 22 * u, gy]], 5 * u, "#fde047");
    };
  } else if (pose === "holding_phone") {
    const ph: P2 = [tcx + dir * (1.05 * T.a + 16 * u), chin + 0.28 * HH];
    arms.push({ pts: [sh(-dir), [tcx + dir * 0.45 * T.a, ph[1] + 10 * u], [ph[0] - dir * 6 * u, ph[1] + 4 * u]], front: false });
    arms.push({ pts: [sh(dir), [tcx + dir * 0.92 * T.a, ph[1] + 14 * u], ph], front: true });
    propDraw = () => {
      const px = ph[0] + dir * 4 * u;
      const py = ph[1] - 6 * u;
      p.poly([[px - 10 * u, py - 18 * u], [px + 10 * u, py - 18 * u], [px + 10 * u, py + 16 * u], [px - 10 * u, py + 16 * u]], "#0f172a", 3.5 * u);
      p.poly([[px - 7 * u, py - 14 * u], [px + 7 * u, py - 14 * u], [px + 7 * u, py + 11 * u], [px - 7 * u, py + 11 * u]], "#38bdf8", 1.5 * u);
    };
  } else if (pose === "golf_swing") {
    const sw = Math.sin(time * 6.5);
    const hand: P2 = [tcx + dir * (0.95 * T.a + sw * 28 * u), chin + (0.34 - sw * 0.22) * HH];
    arms.push({ pts: [sh(-dir), [tcx + dir * 0.25 * T.a, hand[1] + 12 * u], hand], front: false });
    arms.push({ pts: [sh(dir), [tcx + dir * 0.85 * T.a, hand[1] + 10 * u], hand], front: true });
    propDraw = () => {
      const ang = dir * (-0.55 + sw * 1.15);
      const tipX = hand[0] + Math.sin(ang) * 92 * u;
      const tipY = hand[1] + Math.cos(ang) * 92 * u;
      p.stroke([hand, [tipX, tipY]], 4.2 * u, "#475569");
      p.poly(
        [
          [tipX - dir * 4 * u, tipY - 4 * u],
          [tipX + dir * 18 * u, tipY - 6 * u],
          [tipX + dir * 16 * u, tipY + 8 * u],
          [tipX - dir * 4 * u, tipY + 6 * u],
        ],
        "#e2e8f0",
        3 * u
      );
    };
  } else if (pose === "holding_scepter") {
    // Regal raised arm holding an ornate golden royal scepter with ruby orb
    const hand: P2 = [tcx + dir * (1.22 * T.a + 18 * u), chin + 0.14 * HH + Math.sin(time * 3) * 4 * u];
    arms.push({ pts: hang(-dir), front: false });
    arms.push({ pts: [sh(dir), [tcx + dir * 1.15 * T.a, chin + 0.36 * HH], hand], front: true });
    propDraw = () => {
      const topX = hand[0] + dir * 8 * u;
      const topY = hand[1] - 68 * u;
      const botX = hand[0] - dir * 4 * u;
      const botY = hand[1] + 46 * u;
      p.stroke([[botX, botY], [topX, topY]], 6.5 * u, "#ca8a04");
      p.stroke([[botX, botY], [topX, topY]], 3.2 * u, "#fef08a");
      p.ell(topX, topY - 6 * u, 14 * u, 14 * u, "#facc15", 3.5 * u);
      p.dot(topX, topY - 6 * u, 6.5 * u, "#dc2626");
      p.dot(topX - 3 * u, topY - 10 * u, 2.5 * u, "#ffffff");
    };
  } else if (pose === "snoring_asleep") {
    // Slumped guard arms folded over belly + rising animated Zzz
    const br = Math.sin(time * 2.6 + role.seed) * 5 * u;
    for (const side of [-1, 1]) {
      const S = sh(side);
      arms.push({
        pts: [S, [tcx + side * 0.92 * T.a, chin + 0.44 * HH + br], [tcx - side * 0.22 * T.a, chin + 0.56 * HH + br]],
        front: true,
      });
    }
    propDraw = () => {
      for (let i = 0; i < 3; i++) {
        const ph = (time * 0.9 + i * 0.33) % 1;
        const zx = 300 + dir * (36 + ph * 38) * u;
        const zy = hc - (34 + ph * 64) * u;
        const sz = (7 + i * 3) * u;
        p.stroke(
          [
            [zx - sz, zy - sz],
            [zx + sz, zy - sz],
            [zx - sz, zy + sz],
            [zx + sz, zy + sz],
          ],
          3.2 * u,
          "#93c5fd"
        );
      }
    };
  } else if (pose === "holding_scroll") {
    // Two hands unfurling an antique parchment scroll with red wax seal
    const lHand: P2 = [tcx + dir * (0.55 * T.a), chin + 0.36 * HH];
    const rHand: P2 = [tcx + dir * (1.28 * T.a + 18 * u), chin + 0.34 * HH];
    arms.push({ pts: [sh(-dir), [tcx + dir * 0.2 * T.a, chin + 0.48 * HH], lHand], front: false });
    arms.push({ pts: [sh(dir), [tcx + dir * 1.1 * T.a, chin + 0.48 * HH], rHand], front: true });
    propDraw = () => {
      const x1 = Math.min(lHand[0], rHand[0]);
      const x2 = Math.max(lHand[0], rHand[0]);
      const cy = (lHand[1] + rHand[1]) * 0.5;
      p.poly([[x1, cy - 24 * u], [x2, cy - 24 * u], [x2, cy + 24 * u], [x1, cy + 24 * u]], "#fef3c7", 3.2 * u);
      p.ell(x1, cy, 6 * u, 26 * u, "#d97706", 2.6 * u);
      p.ell(x2, cy, 6 * u, 26 * u, "#d97706", 2.6 * u);
      p.stroke([[x1 + 10 * u, cy - 10 * u], [x2 - 10 * u, cy - 10 * u]], 2.2 * u, "#78350f");
      p.stroke([[x1 + 10 * u, cy], [x2 - 14 * u, cy]], 2.2 * u, "#78350f");
      p.dot(x2 - 14 * u, cy + 12 * u, 5.5 * u, "#dc2626");
    };
  } else if (pose === "drawing_bow") {
    // Archer stance drawing back a wooden recurve bow & arrow
    const bowHand: P2 = [tcx + dir * (1.35 * T.a + 24 * u), chin + 0.24 * HH];
    const drawHand: P2 = [tcx + dir * (0.45 * T.a), chin + 0.26 * HH];
    arms.push({ pts: [sh(dir), [tcx + dir * 1.05 * T.a, chin + 0.3 * HH], bowHand], front: true });
    arms.push({ pts: [sh(-dir), [tcx - dir * 0.35 * T.a, chin + 0.28 * HH], drawHand], front: false });
    propDraw = () => {
      const bx = bowHand[0];
      const by = bowHand[1];
      const top: P2 = [bx - dir * 14 * u, by - 54 * u];
      const bot: P2 = [bx - dir * 14 * u, by + 54 * u];
      p.stroke(curve(top, [bx + dir * 16 * u, by], bot, 12), 5.5 * u, "#78350f");
      p.stroke([top, drawHand, bot], 2.2 * u, "#e2e8f0");
      p.stroke([drawHand, [bx + dir * 24 * u, by]], 3.2 * u, "#d97706");
      p.poly([[bx + dir * 22 * u, by - 6 * u], [bx + dir * 34 * u, by], [bx + dir * 22 * u, by + 6 * u]], "#94a3b8", 2 * u);
    };
  } else if (pose === "holding_pen") {
    // Triumphant raised hand holding a chunky blue felt-tip pen with tip glint
    const hand: P2 = [tcx + dir * (1.18 * T.a + 20 * u), chin + 0.08 * HH + Math.sin(time * 5) * 4 * u];
    arms.push({ pts: hang(-dir), front: false });
    arms.push({ pts: [sh(dir), [tcx + dir * 1.1 * T.a, chin + 0.32 * HH], hand], front: true });
    propDraw = () => {
      const p1: P2 = [hand[0] - dir * 12 * u, hand[1] + 22 * u];
      const p2: P2 = [hand[0] + dir * 22 * u, hand[1] - 32 * u];
      p.stroke([p1, p2], 9 * u, "#1e3a8a");
      p.stroke([p1, p2], 5.5 * u, "#2563eb");
      p.dot(p2[0] + dir * 3 * u, p2[1] - 4 * u, 4.2 * u, "#0f172a");
      // Bright heroic sparkle at pen tip
      const gl = 8 + Math.sin(time * 12) * 3;
      p.stroke([[p2[0] + dir * 4 * u - gl * u, p2[1] - 6 * u], [p2[0] + dir * 4 * u + gl * u, p2[1] - 6 * u]], 2.6 * u, "#fef08a");
      p.stroke([[p2[0] + dir * 4 * u, p2[1] - 6 * u - gl * u], [p2[0] + dir * 4 * u, p2[1] - 6 * u + gl * u]], 2.6 * u, "#fef08a");
    };
  } else if (pose === "holding_sold_sign") {
    // Confident realtor/tycoon holding up a bright red SOLD! sign on a pole
    const hand: P2 = [tcx + dir * (1.2 * T.a + 18 * u), chin + 0.24 * HH];
    arms.push({ pts: hang(-dir), front: false });
    arms.push({ pts: [sh(dir), [tcx + dir * 1.12 * T.a, chin + 0.44 * HH], hand], front: true });
    propDraw = () => {
      const sx = hand[0] + dir * 6 * u;
      const sy = hand[1] - 46 * u;
      p.stroke([[sx, hand[1] + 34 * u], [sx, sy + 18 * u]], 5 * u, "#78350f");
      p.poly([[sx - 34 * u, sy - 20 * u], [sx + 34 * u, sy - 20 * u], [sx + 34 * u, sy + 18 * u], [sx - 34 * u, sy + 18 * u]], "#dc2626", 3.5 * u);
      p.stroke([[sx - 24 * u, sy - 10 * u], [sx + 24 * u, sy - 10 * u]], 4 * u, "#fde047");
      p.stroke([[sx - 18 * u, sy + 4 * u], [sx + 18 * u, sy + 4 * u]], 4 * u, "#ffffff");
    };
  } else if (pose === "sweeping_broom") {
    // Sweeping a wooden street broom briskly back and forth
    const sw = Math.sin(time * 9 + role.seed) * 18 * u;
    const h1: P2 = [tcx + dir * (0.75 * T.a) + sw * 0.4, chin + 0.54 * HH];
    const h2: P2 = [tcx + dir * (1.18 * T.a) + sw * 0.6, chin + 0.72 * HH];
    arms.push({ pts: [sh(-dir), [tcx + dir * 0.25 * T.a, chin + 0.56 * HH], h1], front: false });
    arms.push({ pts: [sh(dir), [tcx + dir * 1.05 * T.a, chin + 0.52 * HH], h2], front: true });
    propDraw = () => {
      const topX = h1[0] - dir * 18 * u;
      const topY = h1[1] - 34 * u;
      const botX = h2[0] + dir * 24 * u + sw * 0.5;
      const botY = sole - 12 * u;
      p.stroke([[topX, topY], [botX, botY]], 5.5 * u, "#78350f");
      p.poly([[botX - 24 * u, botY - 8 * u], [botX + 24 * u, botY - 8 * u], [botX + 30 * u, sole - 2 * u], [botX - 30 * u, sole - 2 * u]], "#eab308", 3 * u);
    };
  } else if (pose === "swinging_sword") {
    // Dramatic slashing sword / gladius raised forward
    const sl = Math.sin(time * 10 + role.seed) * 16 * u;
    const hand: P2 = [tcx + dir * (1.28 * T.a + 18 * u), chin + 0.22 * HH + sl];
    arms.push({ pts: hang(-dir), front: false });
    arms.push({ pts: [sh(dir), [tcx + dir * 1.15 * T.a, chin + 0.42 * HH], hand], front: true });
    propDraw = () => {
      const tipX = hand[0] + dir * 68 * u;
      const tipY = hand[1] - 42 * u + sl * 0.6;
      p.stroke([[hand[0], hand[1]], [tipX, tipY]], 8 * u, "#cbd5e1");
      p.stroke([[hand[0], hand[1]], [tipX, tipY]], 3.5 * u, "#f8fafc");
      p.stroke([[hand[0] - dir * 6 * u, hand[1] - 12 * u], [hand[0] + dir * 12 * u, hand[1] + 10 * u]], 6 * u, "#facc15");
    };
  } else if (pose === "eating_sandwich") {
    // Holding a thick layered deli sandwich up to mouth
    const hand: P2 = [tcx + dir * (0.55 * T.a + 14 * u), chin - 0.14 * HH + Math.sin(time * 7) * 4 * u];
    arms.push({ pts: hang(-dir), front: false });
    arms.push({ pts: [sh(dir), [tcx + dir * 1.12 * T.a, chin + 0.3 * HH], hand], front: true });
    propDraw = () => {
      const sx = hand[0] + dir * 4 * u;
      const sy = hand[1] - 6 * u;
      p.rrect(sx - 20 * u, sy - 14 * u, 40 * u, 10 * u, 4 * u, "#d97706", 2.4 * u);
      p.rrect(sx - 22 * u, sy - 5 * u, 44 * u, 6 * u, 2 * u, "#22c55e", 1.8 * u);
      p.rrect(sx - 21 * u, sy, 42 * u, 7 * u, 2 * u, "#b91c1c", 1.8 * u);
      p.rrect(sx - 20 * u, sy + 6 * u, 40 * u, 9 * u, 4 * u, "#d97706", 2.4 * u);
    };
  } else if (pose === "serving_cloche") {
    // Waiter/chef holding a gleaming silver restaurant cloche platter on palm
    const hand: P2 = [tcx + dir * (1.24 * T.a + 16 * u), chin + 0.28 * HH];
    arms.push({ pts: hang(-dir), front: false });
    arms.push({ pts: [sh(dir), [tcx + dir * 1.12 * T.a, chin + 0.48 * HH], hand], front: true });
    propDraw = () => {
      const px = hand[0] + dir * 8 * u;
      const py = hand[1] - 6 * u;
      p.poly([[px - 36 * u, py], [px + 36 * u, py], [px + 30 * u, py + 8 * u], [px - 30 * u, py + 8 * u]], "#94a3b8", 2.8 * u);
      p.ell(px, py, 30 * u, 24 * u, "#e2e8f0", 3.2 * u, 180, 360);
      p.dot(px, py - 26 * u, 5 * u, "#facc15");
    };
  } else if (pose === "popping_champagne") {
    // Celebrating with a tilted champagne bottle and popping golden bubbles
    const hand: P2 = [tcx + dir * (1.16 * T.a + 14 * u), chin + 0.22 * HH];
    arms.push({ pts: hang(-dir), front: false });
    arms.push({ pts: [sh(dir), [tcx + dir * 1.05 * T.a, chin + 0.46 * HH], hand], front: true });
    propDraw = () => {
      const bx = hand[0] + dir * 18 * u;
      const by = hand[1] - 26 * u;
      p.stroke([[hand[0] - dir * 8 * u, hand[1] + 12 * u], [bx, by]], 14 * u, "#15803d");
      p.stroke([[bx - dir * 4 * u, by + 5 * u], [bx + dir * 10 * u, by - 14 * u]], 7 * u, "#facc15");
      const pop = (Math.sin(time * 12) + 1) * 8 * u;
      p.dot(bx + dir * (18 * u + pop), by - (22 * u + pop), 6.5 * u, "#fef08a");
      p.dot(bx + dir * (28 * u + pop * 0.7), by - (14 * u + pop), 4.5 * u, "#ffffff");
      p.dot(bx + dir * (12 * u + pop * 0.5), by - (32 * u + pop), 4.5 * u, "#fde047");
    };
  } else if (speaking || pose === "smug_wink") {
    arms.push({ pts: hang(-dir), front: false });
    const S = sh(dir);
    const gest = Math.sin(time * 8 + role.seed) * 12 * u;
    arms.push({
      pts: [S, [tcx + dir * (1.16 * T.a + 8 * u), S[1] + 0.24 * HH], [tcx + dir * (1.34 * T.a + 24 * u), S[1] + 0.05 * HH + gest]],
      front: false,
    });
  } else if (pose === "sitting") {
    // Relaxed arms resting onto lap / armrests with subtle breathing sway
    const br = Math.sin(time * 2.4 + role.seed) * 2.5 * u;
    for (const side of [-1, 1]) {
      const S = sh(side);
      const elbow: P2 = [tcx + side * (1.08 * T.a + 5 * u), chin + 0.52 * HH + br];
      const hand: P2 = [tcx + dir * (0.45 * T.a) + side * (0.42 * T.a), torsoBot - 0.04 * HH + br];
      arms.push({ pts: [S, elbow, hand], front: side === dir });
    }
  } else {
    arms.push({ pts: hang(-1), front: false });
    arms.push({ pts: hang(1), front: false });
  }

  const isRobe =
    role.outfit === "white_robe" ||
    role.outfit === "white_robe_dirty" ||
    role.outfit === "king_royal_robe" ||
    role.outfit === "pharaoh_regalia" ||
    role.outfit === "egyptian_tunic" ||
    role.outfit === "roman_toga_purple" ||
    role.outfit === "maharaja_sherwani" ||
    role.outfit === "imperial_hanfu";
  const isSaree = role.outfit === "saree_crimson" || role.outfit === "saree_teal";
  const isDress =
    role.outfit === "cottage_dress" ||
    role.outfit === "emerald_gown" ||
    role.outfit === "pink_casual_dress" ||
    role.outfit === "lavender_evening" ||
    role.outfit === "kurti_saffron" ||
    isSaree;
  const isRoyal =
    role.outfit === "royal_guard" ||
    role.outfit === "navy_blazer" ||
    role.outfit === "baroque_minister" ||
    role.outfit === "persian_general" ||
    role.outfit === "pirate_captain" ||
    role.outfit === "astronaut_spacesuit" ||
    role.outfit === "roman_centurion";
  const drawArm = (a: Arm) => {
    const crv = curve(a.pts[0], a.pts[1], a.pts[2]);
    if (isRobe || isDress || isRoyal) {
      // Full-width sleeves with dark ink outline
      const sw = isDress ? 12.5 * u : 11.5 * u;
      p.stroke(crv, sw, INK);
      p.stroke(crv, sw - 3.8 * u, pal.top);
      if (role.outfit === "white_robe_dirty") {
        p.dot(a.pts[2][0] - dir * 4 * u, a.pts[2][1] - 4 * u, 4.2 * u, "#5c3a21");
      } else if (isRoyal) {
        // Crimson ceremonial cuff trim
        p.dot(a.pts[2][0] - dir * 3 * u, a.pts[2][1] - 2 * u, 4.8 * u, "#b91c1c");
      } else if (isDress) {
        // Puffed upper sleeve shoulder cap
        p.ell(a.pts[0][0], a.pts[0][1] + 4 * u, 11 * u, 10 * u, pal.top, 2.6 * u);
      }
    } else {
      p.stroke(crv, 5.2 * u, armCol);
    }
    p.dot(a.pts[2][0], a.pts[2][1], 5.5 * u);
  };

  for (const a of arms) if (!a.front) drawArm(a);

  // Flared lower skirt (cottage_dress) or tunic hem (white_robe / white_robe_dirty)
  if (isDress) {
    const skirtDrop = pose === "sitting" ? 0.3 * HH : 0.62 * HH;
    const skirtPts: P2[] = [
      [tcx - 0.85 * T.a, torsoBot - 0.16 * HH],
      [tcx + 0.85 * T.a, torsoBot - 0.16 * HH],
      [tcx + 1.48 * T.a, torsoBot + skirtDrop],
      [tcx - 1.48 * T.a, torsoBot + skirtDrop],
    ];
    p.gradFill(skirtPts, pal.top, mul(pal.top, SH_CLOTH), light);
    if (role.outfit === "cottage_dress") {
      // Crisp white waist apron skirt over front of cottage dress
      const apronPts: P2[] = [
        [tcx - 0.62 * T.a, torsoBot - 0.16 * HH],
        [tcx + 0.62 * T.a, torsoBot - 0.16 * HH],
        [tcx + 0.82 * T.a, torsoBot + skirtDrop * 0.82],
        [tcx - 0.82 * T.a, torsoBot + skirtDrop * 0.82],
      ];
      p.poly(apronPts, "#f8fafc", 2.4 * u);
    } else if (isSaree || role.outfit === "emerald_gown" || role.outfit === "kurti_saffron") {
      const bPts: P2[] = [
        [tcx - 1.46 * T.a, torsoBot + skirtDrop - 0.08 * HH],
        [tcx + 1.46 * T.a, torsoBot + skirtDrop - 0.08 * HH],
        [tcx + 1.48 * T.a, torsoBot + skirtDrop],
        [tcx - 1.48 * T.a, torsoBot + skirtDrop],
      ];
      p.poly(bPts, pal.accent, 1.6 * u);
    }
    // Open U-outline (left, bottom hem, right) — no black horizontal line across stomach
    p.stroke([skirtPts[0], skirtPts[3], skirtPts[2], skirtPts[1]], ow, INK);
  } else if (isRobe) {
    const hemDrop = pose === "sitting" ? 0.22 * HH : 0.42 * HH;
    const hemPts: P2[] = [
      [tcx - 0.88 * T.a, torsoBot - 0.14 * HH],
      [tcx + 0.88 * T.a, torsoBot - 0.14 * HH],
      [tcx + 1.18 * T.a, torsoBot + hemDrop],
      [tcx - 1.18 * T.a, torsoBot + hemDrop],
    ];
    p.gradFill(hemPts, pal.top, mul(pal.top, SH_CLOTH), light);
    if (role.outfit === "white_robe_dirty") {
      p.clip(hemPts, () => {
        // Mud-soaked dark brown lower hem band + splashes
        p.poly(
          [
            [tcx - 1.3 * T.a, torsoBot + hemDrop - 0.18 * HH],
            [tcx + 1.3 * T.a, torsoBot + hemDrop - 0.18 * HH],
            [tcx + 1.3 * T.a, torsoBot + hemDrop + 4 * u],
            [tcx - 1.3 * T.a, torsoBot + hemDrop + 4 * u],
          ],
          "#4a2f1b",
          0
        );
        p.ell(tcx - 0.52 * T.a, torsoBot + hemDrop - 0.2 * HH, 16 * u, 9 * u, "#5c3b22", 0);
        p.ell(tcx + 0.48 * T.a, torsoBot + hemDrop - 0.16 * HH, 20 * u, 10 * u, "#3f2614", 0);
        p.ell(tcx + 0.12 * T.a, torsoBot + hemDrop - 0.24 * HH, 13 * u, 7 * u, "#4d7c3f", 0);
      });
    } else if (role.outfit === "king_royal_robe") {
      // Snow-white ermine fur trim band with black ermine tails along lower robe hem
      const furY = torsoBot + hemDrop - 0.12 * HH;
      p.poly(
        [
          [tcx - 1.16 * T.a, furY],
          [tcx + 1.16 * T.a, furY],
          [tcx + 1.18 * T.a, torsoBot + hemDrop],
          [tcx - 1.18 * T.a, torsoBot + hemDrop],
        ],
        "#f8fafc",
        1.8 * u
      );
      for (const sx of [-0.75, -0.38, 0, 0.38, 0.75]) {
        p.dot(tcx + sx * T.a, furY + 0.06 * HH, 2.8 * u, "#18181b");
      }
    } else if (role.outfit === "roman_toga_purple" || role.outfit === "pharaoh_regalia" || role.outfit === "egyptian_tunic") {
      // Gold or purple decorative lower hem border
      const trimCol = role.outfit === "roman_toga_purple" ? "#7e22ce" : pal.accent;
      p.poly(
        [
          [tcx - 1.15 * T.a, torsoBot + hemDrop - 0.09 * HH],
          [tcx + 1.15 * T.a, torsoBot + hemDrop - 0.09 * HH],
          [tcx + 1.18 * T.a, torsoBot + hemDrop],
          [tcx - 1.18 * T.a, torsoBot + hemDrop],
        ],
        trimCol,
        1.5 * u
      );
    }
    // Open U-outline (left, bottom hem, right) — no black horizontal line across stomach
    p.stroke([hemPts[0], hemPts[3], hemPts[2], hemPts[1]], ow, INK);
  }

  // Shaded torso fill + modular outfit details clipped to torso bean
  p.gradFill(tp, pal.top, mul(pal.top, SH_CLOTH), light);
  p.clip(tp, () => {
    if (role.outfit === "prison_jumpsuit") {
      // Zippered front seam + white inmate ID patch
      p.stroke([[tcx, chin - 0.05 * HH], [tcx, torsoBot]], 2.2 * u, INK);
      p.poly(
        [
          [tcx + 4 * u, chin + 0.22 * HH],
          [tcx + 30 * u, chin + 0.22 * HH],
          [tcx + 30 * u, chin + 0.38 * HH],
          [tcx + 4 * u, chin + 0.38 * HH],
        ],
        pal.accent,
        1.8 * u
      );
      p.stroke([[tcx + 8 * u, chin + 0.3 * HH], [tcx + 26 * u, chin + 0.3 * HH]], 2.2 * u, INK);
    } else if (role.outfit === "guard_uniform") {
      // Belt + brass buckle + gold chest badge + tie
      p.poly(
        [[tcx - T.a, torsoBot - 0.22 * HH], [tcx + T.a, torsoBot - 0.22 * HH], [tcx + T.a, torsoBot - 0.1 * HH], [tcx - T.a, torsoBot - 0.1 * HH]],
        "#1f1b24",
        1.8 * u
      );
      p.poly(
        [[tcx - 7 * u, torsoBot - 0.22 * HH], [tcx + 7 * u, torsoBot - 0.22 * HH], [tcx + 7 * u, torsoBot - 0.1 * HH], [tcx - 7 * u, torsoBot - 0.1 * HH]],
        pal.accent,
        1.5 * u
      );
      p.dot(tcx + 15 * u, chin + 0.3 * HH, 6.5 * u, pal.accent);
      p.stroke([[tcx, chin], [tcx, chin + 0.55 * HH]], 3.5 * u, "#1b2436");
    } else if (role.outfit === "rail_engineer") {
      // Striped shirt under denim overalls + red kerchief
      p.poly([[tcx - 24 * u, chin], [tcx + 24 * u, chin], [tcx, chin + 0.26 * HH]], pal.accent, 2 * u);
      p.stroke([[tcx - 16 * u, chin + 0.12 * HH], [tcx - 16 * u, torsoBot]], 4.5 * u, "#2c496e");
      p.stroke([[tcx + 16 * u, chin + 0.12 * HH], [tcx + 16 * u, torsoBot]], 4.5 * u, "#2c496e");
    } else if (role.outfit === "tycoon_suit") {
      p.poly([[tcx - 20 * u, chin - 0.05 * HH], [tcx + 20 * u, chin - 0.05 * HH], [tcx + 2 * u, chin + 0.56 * HH]], pal.accent, 2 * u);
      p.poly(
        [[tcx - 3 * u, chin + 0.06 * HH], [tcx + 4 * u, chin + 0.06 * HH], [tcx + 7 * u, chin + 0.52 * HH], [tcx, chin + 0.62 * HH], [tcx - 5 * u, chin + 0.5 * HH]],
        "#c93434",
        1.8 * u
      );
    } else if (role.outfit === "soldier_olive" || role.outfit === "soldier_grey") {
      p.poly(
        [[tcx - T.a, torsoBot - 0.24 * HH], [tcx + T.a, torsoBot - 0.24 * HH], [tcx + T.a, torsoBot - 0.12 * HH], [tcx - T.a, torsoBot - 0.12 * HH]],
        "#382d25",
        1.8 * u
      );
      p.stroke([[tcx - 22 * u, chin], [tcx + 22 * u, torsoBot - 0.24 * HH]], 3.2 * u, "#382d25");
    } else if (role.outfit === "lab_coat") {
      p.poly([[tcx - 12 * u, chin], [tcx + 12 * u, chin], [tcx + 10 * u, torsoBot], [tcx - 10 * u, torsoBot]], pal.accent, 2 * u);
    } else if (role.outfit === "victorian_inventor") {
      p.poly([[tcx - 20 * u, chin - 0.04 * HH], [tcx + 20 * u, chin - 0.04 * HH], [tcx, chin + 0.52 * HH]], pal.accent, 2 * u);
      p.poly([[tcx - 10 * u, chin + 0.05 * HH], [tcx + 10 * u, chin + 0.05 * HH], [tcx, chin + 0.14 * HH]], "#8c2d2d", 1.8 * u);
      p.dot(tcx, chin + 0.58 * HH, 5.5 * u, "#e8ba4a");
    } else if (role.outfit === "pilot_bomber") {
      p.poly([[tcx - 28 * u, chin - 0.05 * HH], [tcx + 28 * u, chin - 0.05 * HH], [tcx + 20 * u, chin + 0.22 * HH], [tcx - 20 * u, chin + 0.22 * HH]], pal.accent, 2 * u);
    } else if (role.outfit === "sailor_navy") {
      p.poly([[tcx - 32 * u, chin - 0.04 * HH], [tcx + 32 * u, chin - 0.04 * HH], [tcx, chin + 0.34 * HH]], pal.accent, 2 * u);
    } else if (role.outfit === "athlete_track") {
      p.stroke([[tcx, chin], [tcx, torsoBot]], 4 * u, pal.accent);
    } else if (role.outfit === "chef_server") {
      for (const by of [0.2, 0.42, 0.64]) p.dot(tcx + 8 * u, chin + by * HH, 4.5 * u, pal.accent);
    } else if (role.outfit === "white_robe" || role.outfit === "white_robe_dirty") {
      // Soft open linen V-collar + subtle center button placket
      p.poly(
        [[tcx - 16 * u, chin - 0.04 * HH], [tcx + 16 * u, chin - 0.04 * HH], [tcx, chin + 0.24 * HH]],
        role.skin,
        2.0 * u
      );
      p.stroke([[tcx, chin + 0.24 * HH], [tcx, torsoBot - 0.06 * HH]], 2.0 * u, pal.accent);
      for (const by of [0.34, 0.50, 0.66]) p.dot(tcx + 3 * u, chin + by * HH, 2.8 * u, pal.accent);
      if (role.outfit === "white_robe_dirty") {
        // Deterministic mud splatters + green grass stains across torso
        const mudSpots: [number, number, number, number, string][] = [
          [-0.45, 0.48, 13, 8, "#5c3a21"],
          [0.36, 0.62, 16, 10, "#4a2f1b"],
          [-0.18, 0.78, 18, 9, "#6b4423"],
          [0.52, 0.34, 9, 6, "#5c3a21"],
          [-0.52, 0.68, 12, 7, "#4d7c3f"],
          [0.22, 0.40, 11, 6, "#3f6a32"],
          [-0.08, 0.56, 7, 5, "#4d7c3f"],
        ];
        for (const [ox, oy, rx, ry, col] of mudSpots) {
          p.ell(tcx + ox * T.a, chin + oy * HH, rx * u, ry * u, col, 0);
        }
      }
    } else if (role.outfit === "cottage_dress") {
      // Tidy white collar + crisp white apron bib & waist tie
      p.poly([[tcx - 22 * u, chin - 0.04 * HH], [tcx + 22 * u, chin - 0.04 * HH], [tcx, chin + 0.2 * HH]], "#f8fafc", 2 * u);
      p.poly(
        [
          [tcx - 0.48 * T.a, chin + 0.26 * HH],
          [tcx + 0.48 * T.a, chin + 0.26 * HH],
          [tcx + 0.56 * T.a, torsoBot],
          [tcx - 0.56 * T.a, torsoBot],
        ],
        "#f8fafc",
        2.0 * u
      );
      p.poly(
        [[tcx - T.a, torsoBot - 0.22 * HH], [tcx + T.a, torsoBot - 0.22 * HH], [tcx + T.a, torsoBot - 0.1 * HH], [tcx - T.a, torsoBot - 0.1 * HH]],
        "#f8fafc",
        1.8 * u
      );
    } else if (isSaree) {
      p.poly(
        [
          [tcx - 0.85 * T.a, chin + 0.04 * HH],
          [tcx - 0.18 * T.a, chin + 0.04 * HH],
          [tcx + 0.96 * T.a, torsoBot - 0.05 * HH],
          [tcx + 0.28 * T.a, torsoBot - 0.05 * HH],
        ],
        pal.accent,
        2.0 * u
      );
      p.poly(
        [[tcx - T.a, torsoBot - 0.20 * HH], [tcx + T.a, torsoBot - 0.20 * HH], [tcx + T.a, torsoBot - 0.10 * HH], [tcx - T.a, torsoBot - 0.10 * HH]],
        pal.accent,
        1.6 * u
      );
    } else if (role.outfit === "kurti_saffron") {
      p.poly([[tcx - 24 * u, chin - 0.03 * HH], [tcx + 24 * u, chin - 0.03 * HH], [tcx, chin + 0.24 * HH]], pal.accent, 2 * u);
      p.poly(
        [
          [tcx - 0.72 * T.a, chin + 0.06 * HH],
          [tcx - 0.36 * T.a, chin + 0.06 * HH],
          [tcx - 0.44 * T.a, torsoBot - 0.08 * HH],
          [tcx - 0.78 * T.a, torsoBot - 0.08 * HH],
        ],
        pal.accent,
        1.8 * u
      );
    } else if (role.outfit === "emerald_gown" || role.outfit === "pink_casual_dress" || role.outfit === "lavender_evening") {
      p.poly(
        [[tcx - T.a, torsoBot - 0.22 * HH], [tcx + T.a, torsoBot - 0.22 * HH], [tcx + T.a, torsoBot - 0.11 * HH], [tcx - T.a, torsoBot - 0.11 * HH]],
        pal.accent,
        1.8 * u
      );
      p.ell(tcx, chin + 0.12 * HH, 20 * u, 9 * u, pal.accent, 1.4 * u);
    } else if (role.outfit === "navy_blazer") {
      p.poly([[tcx - 20 * u, chin - 0.02 * HH], [tcx + 20 * u, chin - 0.02 * HH], [tcx, chin + 0.42 * HH]], "#f8fafc", 1.8 * u);
      p.dot(tcx, torsoBot - 0.25 * HH, 4.2 * u, "#eab308");
    } else if (role.outfit === "royal_guard") {
      // Crimson high collar + gold shoulder epaulets + double-breasted brass buttons + dark belt
      p.poly([[tcx - 24 * u, chin - 0.05 * HH], [tcx + 24 * u, chin - 0.05 * HH], [tcx + 20 * u, chin + 0.14 * HH], [tcx - 20 * u, chin + 0.14 * HH]], "#b91c1c", 2 * u);
      p.poly([[tcx - T.a, chin + 0.04 * HH], [tcx - 0.52 * T.a, chin + 0.04 * HH], [tcx - 0.56 * T.a, chin + 0.18 * HH], [tcx - T.a, chin + 0.18 * HH]], "#eab308", 1.8 * u);
      p.poly([[tcx + 0.52 * T.a, chin + 0.04 * HH], [tcx + T.a, chin + 0.04 * HH], [tcx + T.a, chin + 0.18 * HH], [tcx + 0.56 * T.a, chin + 0.18 * HH]], "#eab308", 1.8 * u);
      for (const by of [0.28, 0.46, 0.64]) {
        p.dot(tcx - 12 * u, chin + by * HH, 4.2 * u, "#eab308");
        p.dot(tcx + 12 * u, chin + by * HH, 4.2 * u, "#eab308");
      }
      p.poly(
        [[tcx - T.a, torsoBot - 0.24 * HH], [tcx + T.a, torsoBot - 0.24 * HH], [tcx + T.a, torsoBot - 0.11 * HH], [tcx - T.a, torsoBot - 0.11 * HH]],
        "#111827",
        1.8 * u
      );
      p.poly(
        [[tcx - 9 * u, torsoBot - 0.24 * HH], [tcx + 9 * u, torsoBot - 0.24 * HH], [tcx + 9 * u, torsoBot - 0.11 * HH], [tcx - 9 * u, torsoBot - 0.11 * HH]],
        "#eab308",
        1.6 * u
      );
    } else if (role.outfit === "king_royal_robe") {
      // Snow-white ermine fur cape collar with black spots + diagonal gold royal sash & ruby medallion
      p.poly(
        [[tcx - T.a, chin - 0.04 * HH], [tcx + T.a, chin - 0.04 * HH], [tcx + 0.85 * T.a, chin + 0.26 * HH], [tcx - 0.85 * T.a, chin + 0.26 * HH]],
        "#f8fafc",
        2.2 * u
      );
      for (const sx of [-0.55, -0.2, 0.2, 0.55]) {
        p.dot(tcx + sx * T.a, chin + 0.13 * HH, 3.0 * u, "#18181b");
      }
      // Diagonal golden royal sash
      p.poly(
        [[tcx - 0.72 * T.a, chin + 0.22 * HH], [tcx - 0.34 * T.a, chin + 0.22 * HH], [tcx + 0.78 * T.a, torsoBot], [tcx + 0.38 * T.a, torsoBot]],
        "#facc15",
        1.8 * u
      );
      p.dot(tcx, chin + 0.28 * HH, 7.5 * u, "#eab308");
      p.dot(tcx, chin + 0.28 * HH, 4.0 * u, "#dc2626");
    } else if (role.outfit === "baroque_minister") {
      // Ornate Baroque gold-embroidered frock coat + ruffled white lace jabot cravat
      p.poly([[tcx - 22 * u, chin - 0.04 * HH], [tcx + 22 * u, chin - 0.04 * HH], [tcx + 12 * u, chin + 0.42 * HH], [tcx - 12 * u, chin + 0.42 * HH]], "#f8fafc", 2 * u);
      for (const gy of [0.22, 0.4, 0.58, 0.76]) {
        p.stroke([[tcx - 0.78 * T.a, chin + gy * HH], [tcx - 0.28 * T.a, chin + gy * HH]], 3.2 * u, "#f59e0b");
        p.stroke([[tcx + 0.28 * T.a, chin + gy * HH], [tcx + 0.78 * T.a, chin + gy * HH]], 3.2 * u, "#f59e0b");
      }
      p.poly([[tcx - T.a, torsoBot - 0.22 * HH], [tcx + T.a, torsoBot - 0.22 * HH], [tcx + T.a, torsoBot - 0.1 * HH], [tcx - T.a, torsoBot - 0.1 * HH]], "#f59e0b", 1.8 * u);
    } else if (role.outfit === "pharaoh_regalia") {
      // Iconic Egyptian broad gold & lapis-lazuli Usekh collar + golden royal belt
      p.ell(tcx, chin + 0.08 * HH, 0.88 * T.a, 0.3 * HH, "#facc15", 2.2 * u, 0, 180);
      p.ell(tcx, chin + 0.06 * HH, 0.68 * T.a, 0.22 * HH, "#1d4ed8", 1.8 * u, 0, 180);
      p.ell(tcx, chin + 0.04 * HH, 0.46 * T.a, 0.14 * HH, "#0d9488", 1.5 * u, 0, 180);
      p.poly([[tcx - T.a, torsoBot - 0.25 * HH], [tcx + T.a, torsoBot - 0.25 * HH], [tcx + T.a, torsoBot - 0.1 * HH], [tcx - T.a, torsoBot - 0.1 * HH]], "#eab308", 2 * u);
      p.poly([[tcx - 12 * u, torsoBot - 0.25 * HH], [tcx + 12 * u, torsoBot - 0.25 * HH], [tcx + 12 * u, torsoBot + 0.02 * HH], [tcx - 12 * u, torsoBot + 0.02 * HH]], "#1d4ed8", 1.8 * u);
    } else if (role.outfit === "egyptian_tunic") {
      // Turquoise & gold beaded collar + woven leather sash
      p.ell(tcx, chin + 0.06 * HH, 0.72 * T.a, 0.22 * HH, "#0d9488", 2 * u, 0, 180);
      p.ell(tcx, chin + 0.04 * HH, 0.52 * T.a, 0.14 * HH, "#f59e0b", 1.6 * u, 0, 180);
      p.poly([[tcx - T.a, torsoBot - 0.22 * HH], [tcx + T.a, torsoBot - 0.22 * HH], [tcx + T.a, torsoBot - 0.11 * HH], [tcx - T.a, torsoBot - 0.11 * HH]], "#78350f", 1.8 * u);
    } else if (role.outfit === "persian_general") {
      // Bronze scale armor cuirass + gold shoulder plates + crimson war belt
      for (const ay of [0.22, 0.38, 0.54]) {
        p.stroke([[tcx - 0.72 * T.a, chin + ay * HH], [tcx + 0.72 * T.a, chin + ay * HH]], 2.6 * u, "#d97706");
      }
      p.poly([[tcx - T.a, chin + 0.02 * HH], [tcx - 0.45 * T.a, chin + 0.02 * HH], [tcx - 0.52 * T.a, chin + 0.2 * HH], [tcx - T.a, chin + 0.2 * HH]], "#d97706", 2 * u);
      p.poly([[tcx + 0.45 * T.a, chin + 0.02 * HH], [tcx + T.a, chin + 0.02 * HH], [tcx + T.a, chin + 0.2 * HH], [tcx + 0.52 * T.a, chin + 0.2 * HH]], "#d97706", 2 * u);
      p.poly([[tcx - T.a, torsoBot - 0.24 * HH], [tcx + T.a, torsoBot - 0.24 * HH], [tcx + T.a, torsoBot - 0.1 * HH], [tcx - T.a, torsoBot - 0.1 * HH]], "#dc2626", 1.8 * u);
      p.dot(tcx, torsoBot - 0.17 * HH, 6.5 * u, "#facc15");
    } else if (role.outfit === "roman_toga_purple") {
      // Diagonal Tyrian purple senatorial stripe (clavus) + gold border & fibula clasp
      p.poly(
        [[tcx - 0.85 * T.a, chin + 0.02 * HH], [tcx - 0.24 * T.a, chin + 0.02 * HH], [tcx + 0.92 * T.a, torsoBot], [tcx + 0.3 * T.a, torsoBot]],
        "#7e22ce",
        2.2 * u
      );
      p.stroke([[tcx - 0.24 * T.a, chin + 0.02 * HH], [tcx + 0.92 * T.a, torsoBot]], 3.2 * u, "#facc15");
      p.dot(tcx - 0.52 * T.a, chin + 0.12 * HH, 6.5 * u, "#facc15");
    } else if (role.outfit === "pirate_captain") {
      // Open swashbuckler coat over cream shirt + diagonal leather bandolier + brass buckle
      p.poly([[tcx - 20 * u, chin - 0.04 * HH], [tcx + 20 * u, chin - 0.04 * HH], [tcx + 14 * u, torsoBot - 0.2 * HH], [tcx - 14 * u, torsoBot - 0.2 * HH]], "#fef3c7", 2 * u);
      p.stroke([[tcx - 0.78 * T.a, chin + 0.04 * HH], [tcx + 0.78 * T.a, torsoBot - 0.2 * HH]], 7 * u, "#451a03");
      p.poly([[tcx - T.a, torsoBot - 0.26 * HH], [tcx + T.a, torsoBot - 0.26 * HH], [tcx + T.a, torsoBot - 0.1 * HH], [tcx - T.a, torsoBot - 0.1 * HH]], "#eab308", 2 * u);
      p.poly([[tcx - 10 * u, torsoBot - 0.26 * HH], [tcx + 10 * u, torsoBot - 0.26 * HH], [tcx + 10 * u, torsoBot - 0.1 * HH], [tcx - 10 * u, torsoBot - 0.1 * HH]], "#27272a", 1.8 * u);
    } else if (role.outfit === "astronaut_spacesuit") {
      // NASA-style chest control module with colored switches + blue/red mission stripes
      p.poly(
        [[tcx - 28 * u, chin + 0.22 * HH], [tcx + 28 * u, chin + 0.22 * HH], [tcx + 28 * u, chin + 0.58 * HH], [tcx - 28 * u, chin + 0.58 * HH]],
        "#cbd5e1",
        2.2 * u
      );
      p.dot(tcx - 14 * u, chin + 0.34 * HH, 4.5 * u, "#ef4444");
      p.dot(tcx, chin + 0.34 * HH, 4.5 * u, "#2563eb");
      p.dot(tcx + 14 * u, chin + 0.34 * HH, 4.5 * u, "#eab308");
      p.stroke([[tcx - 18 * u, chin + 0.48 * HH], [tcx + 18 * u, chin + 0.48 * HH]], 3.2 * u, "#334155");
      p.poly([[tcx - T.a, torsoBot - 0.2 * HH], [tcx + T.a, torsoBot - 0.2 * HH], [tcx + T.a, torsoBot - 0.1 * HH], [tcx - T.a, torsoBot - 0.1 * HH]], "#2563eb", 1.8 * u);
    } else if (role.outfit === "realtor_80s_suit") {
      // Flashy 1980s real estate power blazer with crisp shirt, loud gold-and-red tie & lapel pin
      p.poly([[tcx - 22 * u, chin - 0.05 * HH], [tcx + 22 * u, chin - 0.05 * HH], [tcx + 2 * u, chin + 0.56 * HH]], "#f8fafc", 2 * u);
      p.poly(
        [[tcx - 4 * u, chin + 0.06 * HH], [tcx + 5 * u, chin + 0.06 * HH], [tcx + 8 * u, chin + 0.52 * HH], [tcx, chin + 0.64 * HH], [tcx - 6 * u, chin + 0.52 * HH]],
        "#facc15",
        1.8 * u
      );
      p.stroke([[tcx - 3 * u, chin + 0.22 * HH], [tcx + 5 * u, chin + 0.32 * HH]], 3 * u, "#dc2626");
      p.dot(tcx + 22 * u, chin + 0.3 * HH, 5.5 * u, "#facc15");
    } else if (role.outfit === "maharaja_sherwani") {
      // Ivory-and-gold royal sherwani with crimson silk stole, gold buttons & emerald pearl mala
      p.stroke([[tcx, chin + 0.04 * HH], [tcx, torsoBot - 0.05 * HH]], 2.8 * u, "#eab308");
      for (let i = 0; i < 4; i++) {
        p.dot(tcx, chin + (0.14 + i * 0.16) * HH, 3.6 * u, "#eab308");
      }
      // Crimson royal dupatta/stole draped across chest
      p.poly([[tcx - 32 * u, chin + 0.02 * HH], [tcx - 14 * u, chin + 0.02 * HH], [tcx + 30 * u, torsoBot - 0.1 * HH], [tcx + 12 * u, torsoBot - 0.1 * HH]], "#991b1b", 2 * u);
      p.stroke([[tcx - 24 * u, chin + 0.04 * HH], [tcx + 20 * u, torsoBot - 0.1 * HH]], 2.5 * u, "#facc15");
      // Royal pearl & emerald necklace
      for (const px of [-16, -8, 0, 8, 16]) {
        p.dot(tcx + px * u, chin + (0.12 + (16 - Math.abs(px)) * 0.005) * HH, 3.4 * u, px === 0 ? "#10b981" : "#ffffff");
      }
    } else if (role.outfit === "roman_centurion") {
      // Segmented steel lorica segmentata chest plates + gold eagle belt
      for (let i = 0; i < 3; i++) {
        const py = chin + (0.14 + i * 0.16) * HH;
        p.rrect(tcx - 32 * u, py, 64 * u, 11 * u, 3 * u, "#cbd5e1", 2.2 * u);
      }
      p.rrect(tcx - 34 * u, chin + 0.62 * HH, 68 * u, 11 * u, 3 * u, "#78350f", 2.2 * u);
      p.dot(tcx, chin + 0.67 * HH, 5.5 * u, "#facc15");
    } else if (role.outfit === "imperial_hanfu") {
      // Qing Imperial golden dragon robe with diagonal crimson-gold wrap collar & royal medallion
      p.stroke([[tcx - 26 * u, chin + 0.02 * HH], [tcx + 24 * u, chin + 0.42 * HH]], 6.5 * u, "#991b1b");
      p.stroke([[tcx - 26 * u, chin + 0.02 * HH], [tcx + 24 * u, chin + 0.42 * HH]], 2.5 * u, "#facc15");
      p.ell(tcx, chin + 0.34 * HH, 16 * u, 16 * u, "#b91c1c", 2.5 * u);
      p.dot(tcx, chin + 0.34 * HH, 7 * u, "#facc15");
      p.rrect(tcx - 34 * u, chin + 0.64 * HH, 68 * u, 10 * u, 3 * u, "#991b1b", 2 * u);
    } else {
      // civilian_hoodie
      p.stroke([[tcx - 10 * u, chin + 0.04 * HH], [tcx - 12 * u, chin + 0.34 * HH]], 2.2 * u, pal.accent);
      p.stroke([[tcx + 10 * u, chin + 0.04 * HH], [tcx + 12 * u, chin + 0.34 * HH]], 2.2 * u, pal.accent);
    }
  });
  if (isDress || isRobe) {
    // Clip torso outline above waist seam so long dresses/robes have no black stomach line
    const seamY = torsoBot - (isDress ? 0.16 : 0.14) * HH;
    p.clip(
      [
        [0, 0],
        [600, 0],
        [600, seamY],
        [0, seamY],
      ],
      () => {
        p.inkRing(tp, ow, thick);
      }
    );
  } else {
    p.inkRing(tp, ow, thick);
  }

  // ---- 3. Head + Hair + Hat + Face + On-Card Gag FX ----
  const Ah = torsoLean + headTilt;
  const [cpx, cpy] = rotAbout([300, chin], rad(torsoLean), [300, hipY]);
  p.rot = Ah ? [rad(Ah), 300, chin, cpx - 300, cpy - chin] : null;
  const hp = blobPts(300, hc, H);

  // anger_purple gag FX smoothly tints face vivid purple!
  const angerMix = gagFx === "anger_purple" ? clamp(0.45 + 0.5 * Math.min(1, shotTime * 2.2), 0, 0.92) : 0;
  const effectiveSkin = angerMix > 0 ? mix(role.skin, "#8d48c4", angerMix) : role.skin;

  drawHairBack(p, role, effectiveHairCol, H, 300, hc, light, facing);
  p.shadedFill(hp, effectiveSkin, mul(effectiveSkin, SH_SKIN), light, H.a);
  p.inkRing(hp, ow, thick);
  drawHairFront(p, role, effectiveHairCol, hp, H, 300, hc, light);

  // Draw Face
  const F = FACE[expr];
  const fx = 300 + 7 * u * facing;
  const ex = (F.eye[0] === "shock" || F.eye[0] === "panic" ? 12 : 13) * u;
  const ey = hc;

  // Bandit robber_mask behind eyes
  if (role.glasses === "robber_mask") {
    p.poly(
      [
        [fx - 34 * u, ey - 13 * u],
        [fx + 34 * u, ey - 13 * u],
        [fx + 30 * u, ey + 11 * u],
        [fx, ey + 5 * u],
        [fx - 30 * u, ey + 11 * u],
      ],
      "#231e2b",
      2.5 * u
    );
  }

  for (const side of [-1, 1]) {
    const x = fx + side * ex;
    let baseEye = F.eye[side < 0 ? 0 : 1];
    if (pose === "smug_wink" && side === dir) baseEye = "wink";
    const kind = eyeKind(baseEye, blink);
    drawEye(p, kind, x, ey, u, side, look, effectiveSkin);

    const [dI, dO] = side < 0 ? F.browL : F.browR;
    const by = ey - 20 * u;
    if (kind === "shock" || kind === "shockHalf") {
      p.arc(x, by - 5 * u, 9 * u, 3 * u, 200, 340, 4 * u);
    } else {
      taper(p, [x - side * 8.5 * u, by + dI * u], [x + side * 8.5 * u, by + dO * u], 5 * u, 2.5 * u);
    }
  }

  // Glasses (round / aviators)
  if (role.glasses === "round") {
    const r = 13.5 * u;
    p.ell(fx - ex, ey, r, r * 0.94, null, 2.6 * u);
    p.ell(fx + ex, ey, r, r * 0.94, null, 2.6 * u);
    p.stroke([[fx - ex + r * 0.92, ey - u], [fx + ex - r * 0.92, ey - u]], 2.4 * u);
  } else if (role.glasses === "aviators") {
    p.ell(fx - ex, ey + 2 * u, 15 * u, 11 * u, "rgba(25,38,52,0.82)", 2.5 * u);
    p.ell(fx + ex, ey + 2 * u, 15 * u, 11 * u, "rgba(25,38,52,0.82)", 2.5 * u);
    p.stroke([[fx - ex + 14 * u, ey - 3 * u], [fx + ex - 14 * u, ey - 3 * u]], 2.6 * u);
  }

  // Mood-matched talking mouth
  const mx = 300 + 8 * u * facing;
  const my = hc + 20 * u;
  const activeMouth: MouthK =
    mouth === "wide"
      ? mouthMood === "shocked"
        ? "O"
        : mouthMood === "negative"
          ? "talkNeg"
          : "talkWide"
      : mouth === "mid"
        ? mouthMood === "negative"
          ? "talkNeg"
          : "talkPos"
        : F.mouth;
  drawMouth(p, activeMouth, mx, my, u);

  // Facial hair
  if (role.facial_hair === "mustache" || role.facial_hair === "beard") {
    for (const s of [-1, 1]) {
      taper(p, [mx + s * 1.5 * u, hc + 12 * u], [mx + s * 17 * u, hc + 15 * u], 4.8 * u, 1.8 * u, pal.hair);
    }
  }
  if (role.facial_hair === "beard") {
    p.ell(mx, hc + 32 * u, 28 * u, 16 * u, pal.hair, 3.5 * u, 0, 180);
  }

  // Hat drawn on top of head
  drawHat(p, role, H, 300, hc, light, facing);

  // ---- On-Card Cartoon Gag FX ----
  if (gagFx === "anger_purple") {
    // Twin cartoon steam clouds erupting from both ears!
    const puff = (time * 3.2) % 1;
    for (const side of [-1, 1]) {
      const sx = 300 + side * (56 + puff * 26) * u;
      const sy = hc - (12 + puff * 22) * u;
      p.ell(sx, sy, (14 + puff * 8) * u, (10 + puff * 5) * u, "#f7f5ff", 3 * u);
      p.ell(sx + side * 12 * u, sy - 8 * u, (10 + puff * 5) * u, (8 + puff * 4) * u, "#ffffff", 2.5 * u);
    }
  } else if (gagFx === "eye_glint") {
    // Crisp cyan/white anime eye star flare
    const gx = fx + dir * ex;
    const gy = ey;
    const pulse = 0.85 + 0.3 * Math.sin(time * 24);
    p.poly(
      [
        [gx, gy - 26 * u * pulse],
        [gx + 5 * u, gy - 5 * u],
        [gx + 34 * u * pulse, gy],
        [gx + 5 * u, gy + 5 * u],
        [gx, gy + 26 * u * pulse],
        [gx - 5 * u, gy + 5 * u],
        [gx - 34 * u * pulse, gy],
        [gx - 5 * u, gy - 5 * u],
      ],
      "#e8ffff",
      2.2 * u
    );
    p.dot(gx, gy, 5.5 * u, "#4de6ff");
  } else if (gagFx === "sweat_drop" || expr === "panic") {
    const dropY = hc - 22 * u + ((time * 18) % 8) * u;
    p.ell(300 + 42 * u * dir, dropY, 4.2 * u, 7.2 * u, "#8bd6ff", 2.4 * u);
  } else if (gagFx === "speech_wink") {
    const sx = 300 + dir * 48 * u;
    const sy = hc - 26 * u;
    p.poly(
      [
        [sx, sy - 14 * u],
        [sx + 4 * u, sy - 4 * u],
        [sx + 14 * u, sy],
        [sx + 4 * u, sy + 4 * u],
        [sx, sy + 14 * u],
        [sx - 4 * u, sy + 4 * u],
        [sx - 14 * u, sy],
        [sx - 4 * u, sy - 4 * u],
      ],
      "#ffe866",
      2.2 * u
    );
  } else if (gagFx === "impact_sparks") {
    const sx = 300 + dir * 60 * u;
    const sy = chin + 0.55 * HH;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + time * 10;
      p.stroke(
        [
          [sx + Math.cos(a) * 10 * u, sy + Math.sin(a) * 10 * u],
          [sx + Math.cos(a) * 26 * u, sy + Math.sin(a) * 26 * u],
        ],
        3.2 * u,
        i % 2 ? "#ffe866" : "#ffffff"
      );
    }
  }

  // Front arms + hand props drawn after head
  p.rot = torsoLean ? [rad(torsoLean), 300, hipY] : null;
  if (propDraw) propDraw();
  for (const a of arms) if (a.front) drawArm(a);
  p.rot = null;
};

// ---------------- 2D comic effects & contact shadows ----------------
export const fxContact = (p: Pen, col: string) => {
  const g = p.g;
  g.fillStyle = WHITE;
  g.fillRect(0, 0, 128, 128);
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [r, k] of [
    [0, 0],
    [0.32, 0.04],
    [0.52, 0.24],
    [0.68, 0.6],
    [0.84, 0.9],
    [1, 1],
  ] as const) {
    gr.addColorStop(r, mix(col, WHITE, k));
  }
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
};

export const fxShadow = (p: Pen, col: string) => {
  const g = p.g;
  g.fillStyle = WHITE;
  g.fillRect(0, 0, 128, 256);
  g.save();
  g.filter = "blur(9px)";
  const lg = g.createLinearGradient(0, 205, 0, 22);
  lg.addColorStop(0, mix(col, WHITE, 0.08));
  lg.addColorStop(0.55, mix(col, WHITE, 0.35));
  lg.addColorStop(1, mix(col, WHITE, 0.88));
  g.fillStyle = lg;
  g.beginPath();
  g.moveTo(40, 205);
  g.bezierCurveTo(36, 120, 46, 50, 64, 30);
  g.bezierCurveTo(82, 50, 92, 120, 88, 205);
  g.closePath();
  g.fill();
  g.fillStyle = col;
  g.beginPath();
  g.ellipse(64, 205, 30, 17, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
};

export const fxBurst = (p: Pen, t: number, col = "#fff3b0", rays = 10, r0 = 40, r1 = 230) => {
  const c = 250;
  const e = 1 - (1 - t) ** 3;
  for (let i = 0; i < rays; i++) {
    const a = rad((i * 360) / rays + 7 * (i % 2));
    const ra = r0 + (r1 - r0) * e * (0.75 + 0.25 * (i % 2));
    p.poly(
      [
        [c + r0 * 0.5 * Math.cos(a + 0.18), c + r0 * 0.5 * Math.sin(a + 0.18)],
        [c + ra * Math.cos(a), c + ra * Math.sin(a)],
        [c + r0 * 0.5 * Math.cos(a - 0.18), c + r0 * 0.5 * Math.sin(a - 0.18)],
      ],
      col,
      Math.max(3, 8 * (1 - t))
    );
  }
  if (t < 0.5) p.ell(c, c, r0 * (1.4 - t), r0 * (1.4 - t), WHITE, 8);
};

export const fxSteam = (p: Pen, t: number) => {
  const g = p.g;
  g.strokeStyle = "rgba(255,250,240,0.75)";
  g.lineWidth = 10;
  g.lineCap = "round";
  for (let k = 0; k < 2; k++) {
    const x0 = 64 + (k ? 24 : -24);
    const phase = t * Math.PI * 2 + k * 2.1;
    g.beginPath();
    for (let i = 0; i <= 14; i++) {
      const u = i / 14;
      const x = x0 + Math.sin(u * 4.5 - phase) * 14;
      const y = 220 - u * 185;
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.stroke();
  }
};
