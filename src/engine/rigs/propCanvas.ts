// Canvas2D procedural artwork for viral storytelling prop rigs:
//   - NewspaperPropRig (front-page newspaper with custom masthead, headline, subhead, ink illustration)
//   - ScreenMonitorRig (CCTV monochrome scanline feed & glowing cobalt/orange X-Ray scanner)
//   - TimeGaugeRig (animated flipping calendar + rising mercury thermometer + optional caliper)
//   - SpeedLines canvas for BulletTimeRig

import type {
  DiagramKind,
  NewspaperIllustration,
  ScreenMonitorMode,
  ScreenMonitorSilhouette,
} from "../../schema/episode.schema";

const INK = "#201628";

function fitText(
  g: CanvasRenderingContext2D,
  text: string,
  cx: number,
  y: number,
  maxWidth: number,
  startSize: number,
  fontTpl: (px: number) => string,
  minSize = 16
) {
  let px = startSize;
  while (px > minSize) {
    g.font = fontTpl(px);
    if (g.measureText(text).width <= maxWidth) break;
    px -= 2;
  }
  g.font = fontTpl(px);
  g.fillText(text, cx, y, maxWidth);
}

function wrapText(
  g: CanvasRenderingContext2D,
  text: string,
  cx: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 3
): number {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (g.measureText(test).width > maxWidth && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  const shown = lines.slice(0, maxLines);
  shown.forEach((line, idx) => {
    g.fillText(line, cx, y + idx * lineHeight);
  });
  return y + shown.length * lineHeight;
}

function drawNewspaperIllustration(
  g: CanvasRenderingContext2D,
  kind: NewspaperIllustration,
  x: number,
  y: number,
  w: number,
  h: number
) {
  g.save();
  g.fillStyle = "#d9d1be";
  g.fillRect(x, y, w, h);
  g.strokeStyle = INK;
  g.lineWidth = 6;
  g.strokeRect(x, y, w, h);

  // Subtle sky band
  g.fillStyle = "#b7c6d4";
  g.fillRect(x + 4, y + 4, w - 8, h * 0.56);

  const cx = x + w / 2;
  const base = y + h - 22;

  if (kind === "prison") {
    // Prison block with watchtower and iron bars
    g.fillStyle = "#8a919e";
    g.fillRect(x + 60, y + 85, w - 120, base - (y + 85));
    g.strokeRect(x + 60, y + 85, w - 120, base - (y + 85));
    g.fillRect(x + 85, y + 32, 74, 58);
    g.strokeRect(x + 85, y + 32, 74, 58);
    // Iron bars in center gate
    g.fillStyle = "#2b3040";
    g.fillRect(cx - 66, base - 120, 132, 120);
    g.strokeStyle = "#e8e3d5";
    g.lineWidth = 5;
    for (let bx = cx - 48; bx <= cx + 48; bx += 24) {
      g.beginPath();
      g.moveTo(bx, base - 118);
      g.lineTo(bx, base);
      g.stroke();
    }
    // Red stamp badge "100% SECURE"
    g.save();
    g.translate(x + w - 115, y + 72);
    g.rotate(-0.18);
    g.strokeStyle = "#b82e2e";
    g.fillStyle = "rgba(255,245,240,0.88)";
    g.lineWidth = 5;
    g.fillRect(-78, -28, 156, 56);
    g.strokeRect(-78, -28, 156, 56);
    g.fillStyle = "#b82e2e";
    g.font = "900 22px 'Arial Black', sans-serif";
    g.textAlign = "center";
    g.fillText("100% SAFE", 0, 8);
    g.restore();
  } else if (kind === "vault") {
    g.fillStyle = "#9aa4b2";
    g.fillRect(x + 40, y + 36, w - 80, h - 72);
    g.strokeRect(x + 40, y + 36, w - 80, h - 72);
    g.fillStyle = "#e0b34c";
    g.beginPath();
    g.arc(cx, y + h / 2, 92, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(cx, y + h / 2, 34, 0, Math.PI * 2);
    g.stroke();
  } else if (kind === "bridge") {
    g.fillStyle = "#b85c38";
    g.fillRect(x + 4, y + h * 0.45, 95, h * 0.55 - 4);
    g.fillRect(x + w - 99, y + h * 0.45, 95, h * 0.55 - 4);
    g.strokeStyle = INK;
    g.lineWidth = 8;
    g.beginPath();
    g.moveTo(x + 20, y + h * 0.48);
    g.lineTo(x + w - 20, y + h * 0.48);
    g.stroke();
    for (let px = x + 130; px <= x + w - 130; px += 70) {
      g.beginPath();
      g.moveTo(px, y + h * 0.48);
      g.lineTo(px, base);
      g.stroke();
    }
  } else if (kind === "tree") {
    g.fillStyle = "#6e513a";
    g.fillRect(cx - 34, y + 54, 68, base - (y + 54));
    g.strokeRect(cx - 34, y + 54, 68, base - (y + 54));
    g.fillStyle = "#527848";
    g.beginPath();
    g.arc(cx, y + 72, 68, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  } else if (kind === "elevator_snap" || kind === "elevator_safe") {
    const isSafe = kind === "elevator_safe";
    g.fillStyle = "#475569";
    g.fillRect(cx - 110, y + 18, 18, base - (y + 18));
    g.fillRect(cx + 92, y + 18, 18, base - (y + 18));
    g.fillStyle = "#a16207";
    g.fillRect(cx - 72, y + h * 0.56, 144, 26);
    g.strokeRect(cx - 72, y + h * 0.56, 144, 26);
    if (!isSafe) {
      g.strokeStyle = "#dc2626";
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(cx, y + 20);
      g.lineTo(cx - 14, y + h * 0.34);
      g.moveTo(cx + 14, y + h * 0.39);
      g.lineTo(cx, y + h * 0.56);
      g.stroke();
    } else {
      g.fillStyle = "#16a34a";
      g.fillRect(cx - 108, y + h * 0.48, 38, 18);
      g.fillRect(cx + 70, y + h * 0.48, 38, 18);
      g.fillStyle = "#15803d";
      g.font = "900 28px 'Arial Black', sans-serif";
      g.textAlign = "center";
      g.fillText("LOCKED SAFE!", cx, y + 54);
    }
  } else if (kind === "skyscraper") {
    g.fillStyle = "#334155";
    g.fillRect(cx - 72, y + 26, 144, base - (y + 26));
    g.strokeRect(cx - 72, y + 26, 144, base - (y + 26));
    g.fillStyle = "#38bdf8";
    for (let gy = y + 48; gy < base - 25; gy += 36) {
      g.fillRect(cx - 52, gy, 42, 20);
      g.fillRect(cx + 10, gy, 42, 20);
    }
  } else if (kind === "bomber_plane" || kind === "blueprint") {
    g.fillStyle = kind === "blueprint" ? "#1e3a8a" : "#64748b";
    g.fillRect(x + 6, y + 6, w - 12, h - 12);
    g.fillStyle = kind === "blueprint" ? "#7dd3fc" : "#cbd5e1";
    g.fillRect(cx - 24, y + 24, 48, h - 48);
    g.fillRect(cx - 140, y + h * 0.36, 280, 44);
    g.fillStyle = "#ef4444";
    for (const [bx, by] of [[-75, 0.42], [75, 0.45], [0, 0.72]]) {
      g.beginPath();
      g.arc(cx + bx, y + h * by, 9, 0, Math.PI * 2);
      g.fill();
    }
  } else if (kind === "eiffel_tower") {
    // Dark night sky + sweeping searchlight cones + curved 4-legged iron lattice tower + 3 decks
    g.fillStyle = "#162238";
    g.fillRect(x + 4, y + 4, w - 8, h - 8);
    g.fillStyle = "rgba(254, 240, 138, 0.22)";
    g.beginPath(); g.moveTo(x + 30, base); g.lineTo(cx - 40, y + 10); g.lineTo(cx + 30, y + 10); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(x + w - 30, base); g.lineTo(cx - 20, y + 10); g.lineTo(cx + 60, y + 10); g.closePath(); g.fill();
    g.fillStyle = "#4b5563";
    g.strokeStyle = INK;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(cx - 8, y + 16);
    g.lineTo(cx + 8, y + 16);
    g.quadraticCurveTo(cx + 28, y + h * 0.58, cx + 88, base);
    g.lineTo(cx + 46, base);
    g.arc(cx, base, 46, 0, Math.PI, true);
    g.lineTo(cx - 88, base);
    g.quadraticCurveTo(cx - 28, y + h * 0.58, cx - 8, y + 16);
    g.closePath();
    g.fill();
    g.stroke();
    // Observation decks + warm bulbs
    g.fillStyle = "#fbbf24";
    for (const [dy, dw] of [[0.72, 92], [0.5, 56], [0.26, 28]] as const) {
      g.fillRect(cx - dw / 2, y + h * dy, dw, 10);
      g.strokeRect(cx - dw / 2, y + h * dy, dw, 10);
    }
  } else if (kind === "warship") {
    g.fillStyle = "#1e3a5f";
    g.fillRect(x + 4, y + h * 0.62, w - 8, h * 0.38 - 4);
    g.fillStyle = "#64748b";
    g.beginPath();
    g.moveTo(cx - 150, y + h * 0.64);
    g.lineTo(cx + 160, y + h * 0.64);
    g.lineTo(cx + 120, y + h * 0.8);
    g.lineTo(cx - 125, y + h * 0.8);
    g.closePath();
    g.fill();
    g.stroke();
    // Stepped bridge + twin funnels + turret
    g.fillStyle = "#94a3b8";
    g.fillRect(cx - 58, y + h * 0.44, 88, h * 0.2);
    g.strokeRect(cx - 58, y + h * 0.44, 88, h * 0.2);
    g.fillStyle = "#334155";
    g.fillRect(cx - 26, y + h * 0.3, 18, h * 0.14);
    g.fillRect(cx + 6, y + h * 0.32, 18, h * 0.12);
    g.strokeRect(cx + 42, y + h * 0.55, 36, 18);
    g.strokeStyle = "#e0f2fe";
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(cx - 140, y + h * 0.84);
    g.quadraticCurveTo(cx, y + h * 0.78, cx + 140, y + h * 0.84);
    g.stroke();
  } else if (kind === "tank") {
    g.fillStyle = "#5c6b42";
    g.fillRect(cx - 115, y + h * 0.54, 230, 56);
    g.strokeRect(cx - 115, y + h * 0.54, 230, 56);
    g.fillRect(cx - 56, y + h * 0.36, 112, 34);
    g.strokeRect(cx - 56, y + h * 0.36, 112, 34);
    g.fillRect(cx + 56, y + h * 0.42, 100, 14);
    g.strokeRect(cx + 56, y + h * 0.42, 100, 14);
    g.fillStyle = "#27272a";
    for (let wx = cx - 88; wx <= cx + 88; wx += 44) {
      g.beginPath();
      g.arc(wx, y + h * 0.72, 16, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
  } else if (kind === "golf_ball") {
    g.fillStyle = "#4ade80";
    g.fillRect(x + 4, y + h * 0.65, w - 8, h * 0.35 - 4);
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.arc(cx, y + h * 0.48, 72, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = "#94a3b8";
    for (const [dx, dy] of [[-26, -18], [0, -24], [26, -18], [-16, 12], [16, 12], [0, 32]]) {
      g.beginPath(); g.arc(cx + dx, y + h * 0.48 + dy, 6, 0, Math.PI * 2); g.fill();
    }
  } else if (kind === "gold_coin") {
    g.fillStyle = "#fbbf24";
    g.beginPath();
    g.arc(cx, y + h / 2, 78, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.strokeStyle = "#b45309";
    g.lineWidth = 4;
    g.beginPath();
    g.arc(cx, y + h / 2, 64, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = "#78350f";
    g.font = "900 54px serif";
    g.textAlign = "center";
    g.fillText("$", cx, y + h / 2 + 18);
  } else if (kind === "pudding_deals") {
    // Cup stack + $0.25 sticker + barcode flight ticket
    g.fillStyle = "#fef3c7";
    g.fillRect(x + 6, y + 36, w - 12, h - 44);
    g.fillStyle = "#78350f";
    for (const cxOff of [-68, 0, 68]) {
      g.fillRect(cx + cxOff - 24, y + h * 0.48, 48, 44);
      g.strokeRect(cx + cxOff - 24, y + h * 0.48, 48, 44);
      g.fillStyle = "#fbbf24";
      g.fillRect(cx + cxOff - 27, y + h * 0.44, 54, 10);
      g.fillStyle = "#78350f";
    }
    g.fillStyle = "#dc2626";
    g.fillRect(cx - 88, y + 48, 176, 38);
    g.fillStyle = "#fef08a";
    fitText(g, "25¢ = MILES!", cx, y + 76, 160, 26, (p) => `900 ${p}px 'Arial Black', sans-serif`);
  } else if (kind === "airport_vip") {
    g.fillStyle = "#1e1b4b";
    g.fillRect(x + 6, y + 36, w - 12, h - 44);
    // Cloche + plane silhouette
    g.fillStyle = "#fbbf24";
    g.beginPath(); g.arc(cx - 58, y + h * 0.68, 46, Math.PI, 0); g.fill(); g.stroke();
    g.fillStyle = "#e0f2fe";
    g.fillRect(cx + 10, y + h * 0.50, 95, 20);
    g.fillRect(cx + 42, y + h * 0.36, 24, 52);
    g.fillStyle = "#4ade80";
    fitText(g, "VIP 100% FREE!", cx, y + 72, 230, 26, (p) => `900 ${p}px 'Arial Black', sans-serif`);
  } else if (kind === "dam_vortex") {
    g.fillStyle = "#0284c7";
    g.fillRect(x + 8, y + 40, w - 16, h - 48);
    for (const [r, col] of [[68, "#bae6fd"], [52, "#0369a1"], [34, "#082f49"]] as const) {
      g.fillStyle = col;
      g.beginPath(); g.arc(cx, y + h * 0.62, r, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = "#e0f2fe";
    g.lineWidth = 4;
    g.beginPath(); g.arc(cx, y + h * 0.62, 58, 0.2, Math.PI * 1.4); g.stroke();
  } else if (kind === "suburb_factory") {
    // Split cross-section: green suburb lawn + houses on top, steel truss + bomber plane below!
    g.fillStyle = "#4ade80";
    g.fillRect(x + 6, y + 52, w - 12, 34);
    g.fillStyle = "#f59e0b";
    g.fillRect(cx - 110, y + 20, 62, 36); g.strokeRect(cx - 110, y + 20, 62, 36);
    g.fillStyle = "#93c5fd";
    g.fillRect(cx + 38, y + 20, 62, 36); g.strokeRect(cx + 38, y + 20, 62, 36);
    g.fillStyle = "#1e293b";
    g.fillRect(x + 6, y + 90, w - 12, h - 96);
    g.fillStyle = "#cbd5e1";
    g.fillRect(cx - 110, y + h * 0.66, 220, 26);
    g.fillRect(cx - 22, y + h * 0.56, 44, 54);
  } else {
    g.fillStyle = "#487aa8";
    g.fillRect(x + 4, y + h * 0.62, w - 8, h * 0.38 - 4);
    g.fillStyle = "#3a4559";
    g.beginPath();
    g.moveTo(cx - 120, y + h * 0.62);
    g.lineTo(cx + 120, y + h * 0.62);
    g.lineTo(cx + 95, y + h * 0.78);
    g.lineTo(cx - 95, y + h * 0.78);
    g.closePath();
    g.fill();
    g.stroke();
  }
  g.restore();
}

export function drawNewspaperCanvas(
  cv: HTMLCanvasElement,
  paperName: string,
  headline: string,
  subhead: string,
  illustration: NewspaperIllustration
) {
  const g = cv.getContext("2d")!;
  const W = cv.width;
  const H = cv.height;

  // Warm newsprint paper base
  g.fillStyle = "#f2ead7";
  g.fillRect(0, 0, W, H);

  // Subtle paper fibers
  g.fillStyle = "rgba(110, 88, 62, 0.06)";
  for (let i = 0; i < 48; i++) {
    g.fillRect((i * 97) % W, (i * 173) % H, 28 + (i % 5) * 14, 3);
  }

  // Thick cartoon ink outer border + inner rule
  g.strokeStyle = INK;
  g.lineWidth = 14;
  g.strokeRect(10, 10, W - 20, H - 20);
  g.lineWidth = 4;
  g.strokeRect(28, 28, W - 56, H - 56);

  // Masthead banner (>= 48px padding + auto-fit font)
  g.fillStyle = INK;
  g.fillRect(48, 48, W - 96, 88);
  g.fillStyle = "#f7f0df";
  g.textAlign = "center";
  fitText(g, paperName.toUpperCase().slice(0, 26), W / 2, 108, W - 128, 42, (p) => `900 ${p}px 'Georgia', serif`);

  // Date & edition bar
  g.fillStyle = INK;
  g.font = "700 20px 'Helvetica Neue', sans-serif";
  g.fillText("SPECIAL EDITION  •  BREAKING NEWS  •  5¢", W / 2, 172);
  g.fillRect(48, 186, W - 96, 5);

  // Bold headline
  g.fillStyle = INK;
  g.font = "900 50px 'Arial Black', 'Impact', sans-serif";
  const nextY = wrapText(g, headline.toUpperCase(), W / 2, 254, W - 120, 58, 3);

  // Subhead strip
  g.fillStyle = "#b82e2e";
  fitText(g, subhead.toUpperCase().slice(0, 46), W / 2, nextY + 12, W - 116, 26, (p) => `800 ${p}px 'Helvetica Neue', sans-serif`);

  // Editorial illustration box
  const illY = nextY + 36;
  const illH = Math.min(340, H - illY - 190);
  drawNewspaperIllustration(g, illustration, 56, illY, W - 112, illH);

  // Fake column text lines underneath
  const colY = illY + illH + 28;
  g.fillStyle = "#5b514a";
  for (let col = 0; col < 3; col++) {
    const cx = 56 + col * ((W - 112) / 3);
    const cw = (W - 144) / 3;
    for (let row = 0; row < 5; row++) {
      const ry = colY + row * 22;
      if (ry > H - 54) break;
      g.fillRect(cx, ry, cw * (row === 4 ? 0.65 : 0.94), 9);
    }
  }
}

export function drawScreenMonitorCanvas(
  cv: HTMLCanvasElement,
  mode: ScreenMonitorMode,
  camLabel: string,
  readoutLabel: string,
  silhouette: ScreenMonitorSilhouette,
  timeSec: number,
  shotProgress: number
) {
  const g = cv.getContext("2d")!;
  const W = cv.width;
  const H = cv.height;

  // Outer monitor bezel
  g.fillStyle = "#2b303c";
  g.fillRect(0, 0, W, H);
  g.strokeStyle = INK;
  g.lineWidth = 14;
  g.strokeRect(8, 8, W - 16, H - 16);

  const sx = 48;
  const sy = 44;
  const sw = W - 96;
  const sh = H - 102;

  if (mode === "cctv") {
    // Monochrome green-tinted security feed
    g.fillStyle = "#182420";
    g.fillRect(sx, sy, sw, sh);

    // Subtle room perspective lines
    g.strokeStyle = "rgba(155, 220, 185, 0.25)";
    g.lineWidth = 3;
    g.strokeRect(sx + 60, sy + 60, sw - 120, sh - 150);
    g.beginPath();
    g.moveTo(sx, sy + sh - 70);
    g.lineTo(sx + sw, sy + sh - 70);
    g.stroke();

    // Animated subject silhouette inside CCTV frame (distinct shapes for vehicles/objects vs people!)
    const walkX = sx + sw * (0.28 + 0.42 * shotProgress);
    const bob = Math.sin(timeSec * 9) * 6;
    const baseY = sy + sh - 72;
    if (silhouette !== "empty") {
      g.fillStyle = "#9de0be";
      if (silhouette === "tank") {
        g.fillRect(walkX - 95, baseY - 62, 190, 48);
        g.fillRect(walkX - 45, baseY - 100, 90, 38);
        g.fillRect(walkX + 45, baseY - 88, 78, 14);
      } else if (silhouette === "warship") {
        g.beginPath();
        g.moveTo(walkX - 115, baseY - 45);
        g.lineTo(walkX + 125, baseY - 45);
        g.lineTo(walkX + 95, baseY - 12);
        g.lineTo(walkX - 95, baseY - 12);
        g.closePath();
        g.fill();
        g.fillRect(walkX - 35, baseY - 85, 58, 40);
      } else if (silhouette === "plane") {
        g.fillRect(walkX - 95, baseY - 95 + bob, 190, 28);
        g.fillRect(walkX - 24, baseY - 135 + bob, 48, 95);
      } else if (silhouette === "coin") {
        g.beginPath(); g.arc(walkX, baseY - 90, 56, 0, Math.PI * 2); g.fill();
      } else if (silhouette === "pudding_stack" || silhouette === "crate") {
        g.fillRect(walkX - 74, baseY - 96, 148, 86);
      } else {
        // Bean head + torso silhouette for human characters
        g.beginPath();
        g.arc(walkX, baseY - 175 + bob, 40, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.ellipse(walkX, baseY - 90 + bob, 36, 56, 0, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = "#9de0be";
        g.lineWidth = 10;
        g.beginPath();
        g.moveTo(walkX - 12, baseY - 40);
        g.lineTo(walkX - 20 + Math.sin(timeSec * 8) * 14, baseY);
        g.moveTo(walkX + 12, baseY - 40);
        g.lineTo(walkX + 20 - Math.sin(timeSec * 8) * 14, baseY);
        g.stroke();
        if (silhouette === "cash_bag") {
          g.fillStyle = "#c9f7df";
          g.beginPath();
          g.arc(walkX + 52, baseY - 95 + bob, 32, 0, Math.PI * 2);
          g.fill();
        } else if (silhouette === "guard") {
          g.fillStyle = "#c9f7df";
          g.fillRect(walkX - 42, baseY - 216 + bob, 84, 16);
        }
      }
    }

    // Scanlines
    g.fillStyle = "rgba(0, 0, 0, 0.24)";
    for (let y = sy; y < sy + sh; y += 8) {
      g.fillRect(sx, y, sw, 3);
    }

    // Corner reticles
    g.strokeStyle = "#d9fff0";
    g.lineWidth = 4;
    const cl = 34;
    for (const [cx, cy, dx, dy] of [
      [sx + 20, sy + 20, 1, 1],
      [sx + sw - 20, sy + 20, -1, 1],
      [sx + 20, sy + sh - 20, 1, -1],
      [sx + sw - 20, sy + sh - 20, -1, -1],
    ]) {
      g.beginPath();
      g.moveTo(cx + dx * cl, cy);
      g.lineTo(cx, cy);
      g.lineTo(cx, cy + dy * cl);
      g.stroke();
    }

    // CAM label & blinking REC
    g.fillStyle = "#e8fff5";
    g.font = "900 34px 'Courier New', monospace";
    g.textAlign = "left";
    g.fillText(camLabel.toUpperCase(), sx + 34, sy + 64);

    const blink = Math.floor(timeSec * 2.5) % 2 === 0;
    if (blink) {
      g.fillStyle = "#ff3b3b";
      g.beginPath();
      g.arc(sx + sw - 132, sy + 52, 13, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = "#ff6b6b";
    g.textAlign = "right";
    g.fillText("REC", sx + sw - 34, sy + 64);

    // Live timestamp
    const mins = Math.floor(timeSec / 60).toString().padStart(2, "0");
    const secs = Math.floor(timeSec % 60).toString().padStart(2, "0");
    const frms = Math.floor((timeSec % 1) * 30).toString().padStart(2, "0");
    g.fillStyle = "#c8f2dc";
    g.font = "700 28px 'Courier New', monospace";
    g.textAlign = "left";
    g.fillText(`02:${mins}:${secs}:${frms}`, sx + 34, sy + sh - 28);
  } else if (mode === "periscope") {
    // Submarine circular green optics + sea horizon + mil-dot rangefinder crosshairs + bearing ticks + target ship
    g.fillStyle = "#04080a";
    g.fillRect(sx, sy, sw, sh);
    const cx = sx + sw / 2;
    const cy = sy + sh / 2;
    const rad = Math.min(sw, sh) * 0.44;
    g.save();
    g.beginPath();
    g.arc(cx, cy, rad, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = "#0b2e24";
    g.fillRect(cx - rad, cy - rad, rad * 2, rad);
    g.fillStyle = "#061c17";
    g.fillRect(cx - rad, cy, rad * 2, rad);
    // Dazzle-striped ship silhouette on horizon
    const shipX = cx + Math.sin(shotProgress * Math.PI) * 75 - 20;
    g.fillStyle = "#34d399";
    g.beginPath();
    g.moveTo(shipX - 105, cy - 6);
    g.lineTo(shipX + 115, cy - 6);
    g.lineTo(shipX + 90, cy + 16);
    g.lineTo(shipX - 85, cy + 16);
    g.closePath();
    g.fill();
    g.fillRect(shipX - 28, cy - 36, 52, 30);
    g.fillRect(shipX - 10, cy - 52, 12, 16);
    g.fillRect(shipX + 10, cy - 48, 12, 12);
    g.restore();

    g.strokeStyle = "#6ee7b7";
    g.lineWidth = 4;
    g.beginPath();
    g.arc(cx, cy, rad, 0, Math.PI * 2);
    g.moveTo(cx - rad + 12, cy);
    g.lineTo(cx + rad - 12, cy);
    g.moveTo(cx, cy - rad + 12);
    g.lineTo(cx, cy + rad - 12);
    g.stroke();
    // Mil-dots & bearing ticks
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      g.beginPath();
      g.moveTo(cx + i * 48, cy - 10);
      g.lineTo(cx + i * 48, cy + 10);
      g.moveTo(cx - 10, cy + i * 42);
      g.lineTo(cx + 10, cy + i * 42);
      g.stroke();
    }
    g.fillStyle = "#a7f3d0";
    g.textAlign = "left";
    fitText(g, `PERISCOPE // ${camLabel.toUpperCase()}`, sx + 18, sy + 36, sw * 0.65, 24, (p) => `900 ${p}px 'Courier New', monospace`);
    g.textAlign = "center";
    fitText(g, readoutLabel.toUpperCase(), cx, sy + sh - 18, sw - 48, 26, (p) => `900 ${p}px 'Courier New', monospace`);
  } else if (mode === "bomber_sight") {
    // Circular dark night-recon optical reticle with glowing amber/cyan crosshairs, alt/speed readout & target grid
    g.fillStyle = "#06080f";
    g.fillRect(sx, sy, sw, sh);
    const cx = sx + sw / 2;
    const cy = sy + sh / 2;
    const rad = Math.min(sw, sh) * 0.43;
    g.save();
    g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.clip();
    g.fillStyle = "#0c1222";
    g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    g.fillStyle = "#fbbf24";
    for (let i = 0; i < 28; i++) {
      const lx = cx - rad + 40 + ((i * 73) % (rad * 2 - 80));
      const ly = cy - rad + 40 + ((i * 59) % (rad * 2 - 80));
      g.fillRect(lx, ly, 10, 10);
    }
    g.restore();
    g.strokeStyle = "#38bdf8";
    g.lineWidth = 4;
    g.beginPath();
    g.arc(cx, cy, rad, 0, Math.PI * 2);
    g.moveTo(cx - rad, cy); g.lineTo(cx + rad, cy);
    g.moveTo(cx, cy - rad); g.lineTo(cx, cy + rad);
    g.stroke();
    g.strokeStyle = "#f59e0b";
    g.beginPath();
    g.arc(cx, cy, rad * 0.48, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = "#7dd3fc";
    g.textAlign = "left";
    fitText(g, `ALT 18,000 FT • 210 KTS`, sx + 18, sy + 36, sw * 0.65, 22, (p) => `900 ${p}px 'Courier New', monospace`);
    g.fillStyle = "#fde047";
    g.textAlign = "center";
    fitText(g, readoutLabel.toUpperCase(), cx, sy + sh - 18, sw - 48, 26, (p) => `900 ${p}px 'Courier New', monospace`);
  } else {
    // X-RAY SCANNER MODE (glowing dark-blue & vivid orange highlight)
    g.fillStyle = "#08142b";
    g.fillRect(sx, sy, sw, sh);

    // Subtle scanner grid
    g.strokeStyle = "rgba(42, 138, 255, 0.2)";
    g.lineWidth = 2;
    for (let gx = sx; gx < sx + sw; gx += 48) {
      g.beginPath();
      g.moveTo(gx, sy);
      g.lineTo(gx, sy + sh);
      g.stroke();
    }
    for (let gy = sy; gy < sy + sh; gy += 48) {
      g.beginPath();
      g.moveTo(sx, gy);
      g.lineTo(sx + sw, gy);
      g.stroke();
    }

    // Moving outer shell / luggage / tunnel crate sliding across conveyor
    const itemX = sx + sw * (0.24 + 0.52 * shotProgress);
    const itemY = sy + sh * 0.54;
    g.fillStyle = "rgba(38, 138, 235, 0.35)";
    g.strokeStyle = "#48b6ff";
    g.lineWidth = 5;
    g.fillRect(itemX - 150, itemY - 95, 300, 190);
    g.strokeRect(itemX - 150, itemY - 95, 300, 190);

    // Glowing orange contraband / hidden figure inside
    g.fillStyle = "#ff8c1a";
    g.shadowColor = "#ff6a00";
    g.shadowBlur = 24;
    if (silhouette === "inmate" || silhouette === "crate_person") {
      // Curled / sneaking figure inside crate or tunnel!
      g.beginPath();
      g.arc(itemX - 42, itemY - 26, 36, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.ellipse(itemX + 18, itemY + 12, 62, 36, 0.25, 0, Math.PI * 2);
      g.fill();
    } else if (silhouette === "cash_bag" || silhouette === "pudding_stack") {
      for (let i = -1; i <= 1; i++) {
        g.fillRect(itemX + i * 74 - 28, itemY - 40, 56, 82);
      }
    } else if (silhouette === "coin") {
      // Glowing orange balance scale with tilted beam & clipped gold coin
      g.fillRect(itemX - 6, itemY - 56, 12, 118);
      g.fillRect(itemX - 54, itemY + 56, 108, 12);
      g.save();
      g.translate(itemX, itemY - 46);
      g.rotate(-0.22);
      g.fillRect(-76, -5, 152, 10);
      g.beginPath(); g.arc(-66, 34, 24, 0, Math.PI * 2); g.fill();
      g.fillRect(46, 22, 40, 16);
      g.restore();
    } else if (silhouette === "plane" || silhouette === "tank" || silhouette === "warship") {
      g.fillRect(itemX - 88, itemY - 26, 176, 52);
      g.fillRect(itemX - 24, itemY - 62, 48, 124);
    } else {
      g.fillRect(itemX - 64, itemY - 46, 128, 92);
    }
    g.shadowBlur = 0;

    // Animated vertical laser scan line
    const scanX = sx + ((timeSec * 280) % sw);
    g.fillStyle = "rgba(92, 240, 255, 0.55)";
    g.fillRect(scanX, sy, 6, sh);

    // Top-left scanner badge
    g.fillStyle = "#5ee7ff";
    g.font = "900 30px 'Courier New', monospace";
    g.textAlign = "left";
    g.fillText(`X-RAY // ${camLabel.toUpperCase()}`, sx + 28, sy + 52);

    // Flashing orange detection readout box
    g.fillStyle = "rgba(255, 118, 24, 0.92)";
    g.fillRect(sx + 28, sy + sh - 86, sw - 56, 58);
    g.fillStyle = "#120c08";
    g.font = "900 34px 'Arial Black', sans-serif";
    g.textAlign = "center";
    g.fillText(`▲ ALERT: ${readoutLabel.toUpperCase()}`, sx + sw / 2, sy + sh - 46);
  }

  // Bottom monitor LED indicator
  g.fillStyle = mode === "cctv" ? "#45d97c" : "#ff9b30";
  g.beginPath();
  g.arc(W - 56, H - 28, 10, 0, Math.PI * 2);
  g.fill();
}

export function drawTimeGaugeCanvas(
  cv: HTMLCanvasElement,
  startMonth: string,
  endMonth: string,
  tempStart: number,
  tempEnd: number,
  showCaliper: boolean,
  shotProgress: number
) {
  const g = cv.getContext("2d")!;
  const W = cv.width;
  const H = cv.height;

  // Wooden backing board
  g.fillStyle = "#a36c40";
  g.fillRect(0, 0, W, H);
  g.strokeStyle = INK;
  g.lineWidth = 14;
  g.strokeRect(8, 8, W - 16, H - 16);
  // Subtle wood plank seams
  g.strokeStyle = "rgba(32, 22, 40, 0.25)";
  g.lineWidth = 4;
  for (let py = 120; py < H; py += 120) {
    g.beginPath();
    g.moveTo(14, py);
    g.lineTo(W - 14, py);
    g.stroke();
  }

  // ---- Left side: Flipping Calendar ----
  const calX = 56;
  const calY = 72;
  const calW = 430;
  const calH = 440;
  g.fillStyle = "#faf4e6";
  g.fillRect(calX, calY, calW, calH);
  g.strokeStyle = INK;
  g.lineWidth = 10;
  g.strokeRect(calX, calY, calW, calH);

  // Red calendar header bar
  g.fillStyle = "#d13f36";
  g.fillRect(calX + 4, calY + 4, calW - 8, 118);
  g.fillStyle = INK;
  g.fillRect(calX, calY + 122, calW, 8);
  // Binding rings
  for (const rx of [calX + 86, calX + calW / 2, calX + calW - 86]) {
    g.fillStyle = "#cfd6e0";
    g.fillRect(rx - 14, calY - 24, 28, 56);
    g.strokeRect(rx - 14, calY - 24, 28, 56);
  }

  const flipped = shotProgress > 0.48;
  const activeMonth = (flipped ? endMonth : startMonth).toUpperCase();
  const dayNum = Math.max(1, Math.min(31, Math.round(1 + shotProgress * 29)));

  g.fillStyle = "#ffffff";
  g.font = "900 58px 'Arial Black', sans-serif";
  g.textAlign = "center";
  g.fillText(activeMonth.slice(0, 9), calX + calW / 2, calY + 88);

  g.fillStyle = INK;
  g.font = "900 185px 'Arial Black', sans-serif";
  g.fillText(String(dayNum), calX + calW / 2, calY + 340);

  // Page peel corner curl during transition
  if (shotProgress > 0.32 && shotProgress < 0.68) {
    const curl = Math.sin(((shotProgress - 0.32) / 0.36) * Math.PI) * 110;
    g.fillStyle = "#e3d7be";
    g.beginPath();
    g.moveTo(calX + calW, calY + calH);
    g.lineTo(calX + calW - curl, calY + calH);
    g.lineTo(calX + calW, calY + calH - curl);
    g.closePath();
    g.fill();
    g.stroke();
  }

  // ---- Right side: Rising Mercury Thermometer ----
  const tx = 655;
  const ty = 78;
  const th = 355;
  const tw = 64;
  g.fillStyle = "#e9eff5";
  g.fillRect(tx - tw / 2, ty, tw, th);
  g.strokeStyle = INK;
  g.lineWidth = 9;
  g.strokeRect(tx - tw / 2, ty, tw, th);

  // Mercury fill
  const tVal = tempStart + (tempEnd - tempStart) * shotProgress;
  const fillH = Math.max(24, (th - 16) * Math.max(0.05, Math.min(1, tVal)));
  const hotCol = tVal > 0.72 ? "#ff3b24" : "#e8543e";
  g.fillStyle = hotCol;
  g.fillRect(tx - tw / 2 + 10, ty + th - fillH, tw - 20, fillH);

  // Thermometer bulb
  g.beginPath();
  g.arc(tx, ty + th + 34, 54, 0, Math.PI * 2);
  g.fillStyle = hotCol;
  g.fill();
  g.stroke();

  // Scale ticks
  g.strokeStyle = INK;
  g.lineWidth = 5;
  for (let i = 0; i <= 5; i++) {
    const gy = ty + 24 + (i / 5) * (th - 48);
    g.beginPath();
    g.moveTo(tx + tw / 2 + 6, gy);
    g.lineTo(tx + tw / 2 + 34, gy);
    g.stroke();
  }

  // Optional bottom precision caliper bar
  if (showCaliper) {
    const cy = H - 104;
    g.fillStyle = "#cfd7e2";
    g.fillRect(56, cy, W - 112, 48);
    g.strokeStyle = INK;
    g.lineWidth = 7;
    g.strokeRect(56, cy, W - 112, 48);
    const gapMm = Math.max(0.2, 14.0 * (1 - shotProgress)).toFixed(1);
    const jawX = 160 + (1 - shotProgress) * 420;
    g.fillStyle = "#5f6b7a";
    g.fillRect(jawX, cy - 16, 44, 80);
    g.strokeRect(jawX, cy - 16, 44, 80);
    g.fillStyle = INK;
    g.font = "900 32px 'Courier New', monospace";
    g.textAlign = "right";
    g.fillText(`GAP: ${gapMm} mm`, W - 78, cy + 35);
  }
}

export function drawSpeedLinesCanvas(cv: HTMLCanvasElement, timeSec: number) {
  const g = cv.getContext("2d")!;
  const W = cv.width;
  const H = cv.height;
  g.clearRect(0, 0, W, H);
  const cx = W / 2;
  const cy = H / 2;
  const rays = 36;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2 + Math.sin(timeSec * 14 + i) * 0.03;
    const inner = 150 + ((i * 37 + Math.floor(timeSec * 30) * 19) % 70);
    const outer = 520;
    g.strokeStyle = i % 3 === 0 ? "rgba(255, 250, 210, 0.85)" : "rgba(255, 255, 255, 0.6)";
    g.lineWidth = 4 + (i % 4) * 2.5;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    g.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
    g.stroke();
  }
}

export function drawDiagramCardCanvas(
  cv: HTMLCanvasElement,
  style: "blueprint" | "airflow" | "money_loop" | "comparison",
  title: string,
  leftLabel: string,
  rightLabel: string,
  diagramKind: DiagramKind,
  timeSec: number,
  shotProgress: number
) {
  const g = cv.getContext("2d")!;
  const W = cv.width;
  const H = cv.height;

  const palettes = {
    blueprint: { bg: "#0f274d", panel: "#163566", border: "#38bdf8", accent: "#fde047", text: "#f0f9ff" },
    airflow: { bg: "#071e26", panel: "#0f2f3b", border: "#2dd4bf", accent: "#67e8f9", text: "#ecfeff" },
    money_loop: { bg: "#1a1408", panel: "#2b210d", border: "#fbbf24", accent: "#4ade80", text: "#fefce8" },
    comparison: { bg: "#18181b", panel: "#27272a", border: "#a1a1aa", accent: "#22c55e", text: "#fafafa" },
  };
  const pal = palettes[style] ?? palettes.blueprint;

  g.fillStyle = pal.bg;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = pal.border;
  g.lineWidth = 12;
  g.strokeRect(10, 10, W - 20, H - 20);

  // Subtle grid lines
  g.strokeStyle = "rgba(255,255,255,0.06)";
  g.lineWidth = 2;
  for (let gx = 40; gx < W; gx += 48) {
    g.beginPath(); g.moveTo(gx, 0); g.lineTo(gx, H); g.stroke();
  }
  for (let gy = 40; gy < H; gy += 48) {
    g.beginPath(); g.moveTo(0, gy); g.lineTo(W, gy); g.stroke();
  }

  // Title banner (>= 48px padding + auto-fit font)
  g.fillStyle = pal.panel;
  g.fillRect(48, 36, W - 96, 76);
  g.strokeStyle = pal.border;
  g.lineWidth = 4;
  g.strokeRect(48, 36, W - 96, 76);
  g.fillStyle = pal.text;
  g.textAlign = "center";
  fitText(g, title.toUpperCase().slice(0, 32), W / 2, 86, W - 128, 34, (p) => `900 ${p}px 'Arial Black', sans-serif`);

  // Split comparison boxes (>= 48px outer margins)
  const boxY = 132;
  const boxH = H - 176;
  const leftX = 48;
  const halfW = (W - 120) / 2;
  const rightX = leftX + halfW + 24;

  for (const [bx, col, lbl] of [[leftX, "#ef4444", leftLabel], [rightX, "#22c55e", rightLabel]] as const) {
    g.fillStyle = pal.panel;
    g.fillRect(bx, boxY, halfW, boxH);
    g.strokeStyle = col;
    g.lineWidth = 5;
    g.strokeRect(bx, boxY, halfW, boxH);
    g.fillStyle = col;
    g.textAlign = "center";
    fitText(g, lbl.toUpperCase().slice(0, 20), bx + halfW / 2, boxY + boxH - 22, halfW - 24, 22, (p) => `900 ${p}px 'Arial Black', sans-serif`);
  }

  const cy = boxY + (boxH - 40) / 2;
  const lcx = leftX + halfW / 2;
  const rcx = rightX + halfW / 2;
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 6);

  if (diagramKind === "otis_brake") {
    // Left: rope taut -> bow spring curved up -> pawls retracted; Right: rope cut -> spring flat -> pawls locked in rail teeth!
    for (const [cx, locked] of [[lcx, false], [rcx, true]] as const) {
      g.fillStyle = "#94a3b8";
      g.fillRect(cx - 125, boxY + 28, 22, boxH - 96);
      g.fillRect(cx + 103, boxY + 28, 22, boxH - 96);
      // Leaf spring + pawls
      g.strokeStyle = pal.accent;
      g.lineWidth = 10;
      g.beginPath();
      g.moveTo(cx - (locked ? 105 : 70), cy + 16);
      g.quadraticCurveTo(cx, cy - (locked ? -14 : 46), cx + (locked ? 105 : 70), cy + 16);
      g.stroke();
      g.fillStyle = locked ? "#22c55e" : "#fbbf24";
      g.fillRect(cx - (locked ? 114 : 78), cy + 8, 28, 16);
      g.fillRect(cx + (locked ? 86 : 50), cy + 8, 28, 16);
    }
  } else if (diagramKind === "tuned_mass_damper") {
    const sway = Math.sin(timeSec * 3.5) * 28;
    // Left: swaying tower; Right: tower vertical while golden ball swings opposite!
    g.strokeStyle = "#ef4444";
    g.lineWidth = 14;
    g.beginPath(); g.moveTo(lcx, boxY + boxH - 55); g.lineTo(lcx + sway, boxY + 42); g.stroke();
    g.strokeStyle = "#22c55e";
    g.beginPath(); g.moveTo(rcx, boxY + boxH - 55); g.lineTo(rcx, boxY + 42); g.stroke();
    g.fillStyle = "#fbbf24";
    g.beginPath(); g.arc(rcx - sway * 0.9, cy, 42, 0, Math.PI * 2); g.fill();
  } else if (diagramKind === "survivorship_bomber") {
    for (const [cx, spots] of [[lcx, "red"], [rcx, "green"]] as const) {
      g.fillStyle = "#cbd5e1";
      g.fillRect(cx - 22, boxY + 45, 44, boxH - 120);
      g.fillRect(cx - 115, cy - 22, 230, 36);
      g.fillStyle = spots === "red" ? "#ef4444" : "#22c55e";
      if (spots === "red") {
        for (const dx of [-65, 65, 0]) {
          g.beginPath(); g.arc(cx + dx, cy - 4, 10, 0, Math.PI * 2); g.fill();
        }
      } else {
        g.fillRect(cx - 22, boxY + 54, 44, 42);
      }
    }
  } else if (diagramKind === "conical_wheels") {
    // Front-view schematic of TWO tapered cone wheels connected by a steel axle sitting on two rails
    for (const [cx, shift] of [[lcx, 0], [rcx, 18 * (0.4 + 0.6 * pulse)]] as const) {
      // Steel rails
      g.fillStyle = "#64748b";
      g.fillRect(cx - 105, cy + 56, 28, 28);
      g.fillRect(cx + 77, cy + 56, 28, 28);
      // Connecting axle
      g.fillStyle = "#cbd5e1";
      g.fillRect(cx - 110 + shift, cy - 10, 220, 20);
      // Left & right tapered trapezoid cone wheels
      g.fillStyle = shift > 0 ? "#22c55e" : "#94a3b8";
      g.beginPath();
      g.moveTo(cx - 112 + shift, cy - 32);
      g.lineTo(cx - 72 + shift, cy - 56);
      g.lineTo(cx - 72 + shift, cy + 56);
      g.lineTo(cx - 112 + shift, cy + 32);
      g.closePath();
      g.fill();
      g.fillStyle = shift > 0 ? "#f59e0b" : "#94a3b8";
      g.beginPath();
      g.moveTo(cx + 72 + shift, cy - 56);
      g.lineTo(cx + 112 + shift, cy - 32);
      g.lineTo(cx + 112 + shift, cy + 32);
      g.lineTo(cx + 72 + shift, cy + 56);
      g.closePath();
      g.fill();
      // Callout labels
      g.fillStyle = pal.text;
      g.font = "800 18px sans-serif";
      g.fillText(shift > 0 ? "OUTER: WIDE DIA" : "EQUAL DIA", cx, boxY + 34);
    }
  } else if (diagramKind === "pudding_miles") {
    // Left: chocolate pudding cup; Right: 1.25M miles golden ticket + arrow
    g.fillStyle = "#78350f";
    g.fillRect(lcx - 56, cy - 42, 112, 92);
    g.fillStyle = "#fbbf24";
    g.fillRect(lcx - 62, cy - 56, 124, 18);
    g.fillStyle = "#fef08a";
    g.font = "900 28px 'Arial Black', sans-serif";
    g.fillText("$3,140", lcx, cy + 16);
    g.fillStyle = "#22c55e";
    g.fillRect(rcx - 105, cy - 48, 210, 96);
    g.fillStyle = "#052e16";
    g.font = "900 30px 'Arial Black', sans-serif";
    g.fillText("1.25M MILES", rcx, cy + 10);
  } else if (diagramKind === "ticket_loop") {
    // Left: VIP banquet dome; Right: circular rebook loop
    g.fillStyle = "#fbbf24";
    g.beginPath(); g.arc(lcx, cy + 18, 64, Math.PI, 0); g.fill();
    g.fillStyle = "#e2e8f0";
    g.fillRect(lcx - 78, cy + 18, 156, 14);
    g.strokeStyle = "#4ade80";
    g.lineWidth = 10;
    g.beginPath(); g.arc(rcx, cy, 56, 0, Math.PI * 1.65); g.stroke();
    g.fillStyle = "#4ade80";
    g.font = "900 26px 'Arial Black', sans-serif";
    g.fillText("300X LOOP", rcx, cy + 10);
  } else if (diagramKind === "dam_spillway") {
    // Left: water spilling over top dam wall (erosion!); Right: curved Morning Glory pipe exit
    g.fillStyle = "#94a3b8";
    g.fillRect(lcx - 24, cy - 28, 48, 110);
    g.fillStyle = "#ef4444";
    g.fillRect(lcx - 100, cy - 46, 140, 26);
    g.fillStyle = "#0284c7";
    g.fillRect(rcx - 110, cy - 54, 220, 44);
    g.strokeStyle = "#cbd5e1";
    g.lineWidth = 26;
    g.beginPath(); g.moveTo(rcx - 20, cy - 34); g.lineTo(rcx - 20, cy + 48); g.lineTo(rcx + 95, cy + 48); g.stroke();
    g.strokeStyle = "#38bdf8";
    g.lineWidth = 12;
    g.beginPath(); g.moveTo(rcx - 20, cy - 34); g.lineTo(rcx - 20, cy + 48); g.lineTo(rcx + 105, cy + 48); g.stroke();
  } else if (diagramKind === "airflow_dimples") {
    // Left: Smooth ball with wide jagged red wake; Right: Dimpled ball with tight cyan flow lines
    g.fillStyle = "#f8fafc";
    g.beginPath(); g.arc(lcx - 52, cy, 42, 0, Math.PI * 2); g.fill();
    g.fillStyle = "rgba(239,68,68,0.65)";
    g.beginPath(); g.moveTo(lcx - 20, cy - 42); g.lineTo(lcx + 115, cy - 72); g.lineTo(lcx + 115, cy + 72); g.lineTo(lcx - 20, cy + 42); g.closePath(); g.fill();
    g.fillStyle = "#f8fafc";
    g.beginPath(); g.arc(rcx - 52, cy, 42, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#64748b";
    for (const [dx, dy] of [[-12, -12], [6, 0], [-10, 14], [12, -14]] as const) {
      g.beginPath(); g.arc(rcx - 52 + dx, cy + dy, 4, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = "#22d3ee";
    g.lineWidth = 6;
    for (const sgn of [-1, 1]) {
      g.beginPath();
      g.moveTo(rcx - 105, cy + sgn * 18);
      g.quadraticCurveTo(rcx - 52, cy + sgn * 56, rcx + 105, cy + sgn * 14);
      g.stroke();
    }
  } else if (diagramKind === "stack_effect_door") {
    // Left: Hinged open door with huge red wind arrow; Right: 4-wing revolving airlock blocking wind
    g.strokeStyle = "#94a3b8";
    g.lineWidth = 8;
    g.strokeRect(lcx - 75, cy - 68, 150, 136);
    g.fillStyle = "#ef4444";
    g.fillRect(lcx - 105, cy - 16, 175, 32);
    g.strokeStyle = "#38bdf8";
    g.lineWidth = 8;
    g.beginPath(); g.arc(rcx, cy, 66, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = "#fbbf24";
    g.lineWidth = 10;
    g.beginPath(); g.moveTo(rcx - 46, cy - 46); g.lineTo(rcx + 46, cy + 46); g.moveTo(rcx - 46, cy + 46); g.lineTo(rcx + 46, cy - 46); g.stroke();
  } else if (diagramKind === "escalator_skirt") {
    // Left: red shoe sliding into gap + gears; Right: black bristle brush deflecting shoe safely inward
    g.fillStyle = "#64748b";
    g.fillRect(lcx - 95, cy - 58, 150, 116);
    g.fillRect(rcx - 95, cy - 58, 150, 116);
    g.fillStyle = "#ef4444";
    g.fillRect(lcx + 15, cy - 22, 62, 36);
    g.fillStyle = "#0f172a";
    g.fillRect(rcx + 36, cy - 58, 24, 116);
    g.fillStyle = "#22c55e";
    g.fillRect(rcx - 48, cy - 22, 62, 36);
  } else if (diagramKind === "coin_clipping") {
    // Left: Smooth coin circle with cut chord unnoticed; Right: Grooved notched rim exposing cut gap!
    g.fillStyle = "#eab308";
    g.beginPath(); g.arc(lcx, cy, 62, 0.35, Math.PI * 2 - 0.35); g.closePath(); g.fill();
    g.beginPath(); g.arc(rcx, cy, 62, 0.45, Math.PI * 2 - 0.45); g.closePath(); g.fill();
    g.strokeStyle = "#22c55e";
    g.lineWidth = 8;
    for (let i = 2; i < 16; i++) {
      const a = (i / 18) * Math.PI * 2 + 0.35;
      g.beginPath();
      g.moveTo(rcx + Math.cos(a) * 56, cy + Math.sin(a) * 56);
      g.lineTo(rcx + Math.cos(a) * 68, cy + Math.sin(a) * 68);
      g.stroke();
    }
    g.strokeStyle = "#ef4444";
    g.lineWidth = 6;
    g.strokeRect(rcx + 44, cy - 28, 28, 56);
  } else {
    // Universal crisp comparative visual bars / loop indicator for remaining kinds
    const progW = (halfW - 72) * (0.35 + 0.65 * Math.min(1, shotProgress * 1.3));
    g.fillStyle = "rgba(239,68,68,0.65)";
    g.fillRect(leftX + 36, cy - 28, halfW - 72, 56);
    g.fillStyle = "#22c55e";
    g.fillRect(rightX + 36, cy - 28, progW, 56);
    g.fillStyle = pal.text;
    g.font = "900 32px 'Arial Black', sans-serif";
    g.fillText("✕", lcx, cy + 12);
    g.fillText("✓", rcx, cy + 12);
  }
}
