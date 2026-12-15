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
  } else if (kind === "bomber_plane") {
    // WW2 heavy bomber top-down damage diagram with clustered red bullet holes on wings/tail
    g.fillStyle = "#1e3a5f";
    g.fillRect(x + 6, y + 6, w - 12, h - 12);
    // Blueprint grid
    g.strokeStyle = "rgba(125,211,252,0.22)";
    g.lineWidth = 2;
    for (let gx = x + 28; gx < x + w; gx += 32) { g.beginPath(); g.moveTo(gx, y + 6); g.lineTo(gx, base - 6); g.stroke(); }
    for (let gy = y + 28; gy < base; gy += 32) { g.beginPath(); g.moveTo(x + 6, gy); g.lineTo(x + w - 6, gy); g.stroke(); }
    // Detailed top-down B-17 silhouette (fuselage, swept wings, tailplane, 4 engine nacelles)
    g.fillStyle = "#cbd5e1";
    g.strokeStyle = INK;
    g.lineWidth = 4;
    g.beginPath();
    g.roundRect(cx - 22, y + 22, 44, h - 46, 18);
    g.fill(); g.stroke();
    g.beginPath();
    g.moveTo(cx - 22, y + h * 0.34); g.lineTo(cx - 155, y + h * 0.42); g.lineTo(cx - 150, y + h * 0.54); g.lineTo(cx - 22, y + h * 0.50);
    g.closePath(); g.fill(); g.stroke();
    g.beginPath();
    g.moveTo(cx + 22, y + h * 0.34); g.lineTo(cx + 155, y + h * 0.42); g.lineTo(cx + 150, y + h * 0.54); g.lineTo(cx + 22, y + h * 0.50);
    g.closePath(); g.fill(); g.stroke();
    // Tailplane
    g.fillRect(cx - 64, base - 46, 128, 22);
    g.strokeRect(cx - 64, base - 46, 128, 22);
    // 4 Engines (untouched)
    g.fillStyle = "#64748b";
    for (const ex of [-94, -52, 52, 94]) {
      g.fillRect(cx + ex - 9, y + h * 0.34, 18, 28);
      g.strokeRect(cx + ex - 9, y + h * 0.34, 18, 28);
    }
    // Red bullet hole clusters on outer wings & rear fuselage
    g.fillStyle = "#ef4444";
    for (const [bx, by] of [
      [-125, 0.46], [-112, 0.49], [-76, 0.44], [-132, 0.50],
      [122, 0.45], [108, 0.48], [76, 0.46], [134, 0.50],
      [-8, 0.66], [10, 0.72], [-4, 0.79], [36, 0.85], [-38, 0.86],
    ]) {
      g.beginPath();
      g.arc(cx + bx, y + h * by, 6.5, 0, Math.PI * 2);
      g.fill();
    }
  } else if (kind === "blueprint") {
    // Clean mechanical engineering blueprint (grid + interlocking gears + safety callout — never a plane!)
    g.fillStyle = "#163566";
    g.fillRect(x + 6, y + 6, w - 12, h - 12);
    g.strokeStyle = "rgba(125,211,252,0.28)";
    g.lineWidth = 2;
    for (let gx = x + 28; gx < x + w; gx += 32) { g.beginPath(); g.moveTo(gx, y + 6); g.lineTo(gx, base - 6); g.stroke(); }
    for (let gy = y + 28; gy < base; gy += 32) { g.beginPath(); g.moveTo(x + 6, gy); g.lineTo(x + w - 6, gy); g.stroke(); }
    // Twin interlocking schematic gears + dimension ticks
    g.strokeStyle = "#7dd3fc";
    g.lineWidth = 5;
    for (const [gx, gy, r] of [[cx - 58, y + h * 0.52, 48], [cx + 52, y + h * 0.46, 36]] as const) {
      g.beginPath(); g.arc(gx, gy, r, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(gx, gy, r * 0.36, 0, Math.PI * 2); g.stroke();
      for (let ti = 0; ti < 10; ti++) {
        const a = (ti / 10) * Math.PI * 2;
        g.beginPath();
        g.moveTo(gx + Math.cos(a) * r, gy + Math.sin(a) * r);
        g.lineTo(gx + Math.cos(a) * (r + 12), gy + Math.sin(a) * (r + 12));
        g.stroke();
      }
    }
    g.strokeStyle = "#fde047";
    g.lineWidth = 4;
    g.strokeRect(cx - 125, y + 24, 250, h - 48);
  } else if (kind === "escalator") {
    // Escalator steps + yellow warning borders + dark skirt gap hazard + bristle brush callout
    g.fillStyle = "#0f274d";
    g.fillRect(x + 6, y + 6, w - 12, h - 12);
    g.strokeStyle = INK;
    g.lineWidth = 4;
    // Diagonal metal stairs
    for (let si = 0; si < 5; si++) {
      const sx0 = x + 46 + si * 54;
      const sy0 = base - 26 - si * 34;
      g.fillStyle = "#94a3b8";
      g.fillRect(sx0, sy0 - 24, 96, 24);
      g.strokeRect(sx0, sy0 - 24, 96, 24);
      // Yellow safety edge stripe
      g.fillStyle = "#facc15";
      g.fillRect(sx0, sy0 - 24, 96, 7);
    }
    // Side skirt wall + dense black bristle brush line
    g.strokeStyle = "#38bdf8";
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(x + 32, base - 24);
    g.lineTo(x + w - 42, y + 34);
    g.stroke();
    g.strokeStyle = "#111827";
    g.lineWidth = 14;
    g.setLineDash([6, 6]);
    g.beginPath();
    g.moveTo(x + 42, base - 16);
    g.lineTo(x + w - 32, y + 42);
    g.stroke();
    g.setLineDash([]);
    // Red hazard callout circle on skirt gap
    g.strokeStyle = "#ef4444";
    g.lineWidth = 5;
    g.beginPath();
    g.arc(cx + 22, y + h * 0.52, 38, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = "#ef4444";
    g.font = "900 34px 'Arial Black', sans-serif";
    g.textAlign = "center";
    g.fillText("!", cx + 22, y + h * 0.52 + 12);
  } else if (kind === "dazzle_ship") {
    // High-contrast WW1 black/white/teal geometric zebra dazzle battleship + U-boat periscope!
    g.fillStyle = "#0e3a4c";
    g.fillRect(x + 4, y + h * 0.62, w - 8, h * 0.38 - 4);
    g.save();
    g.beginPath();
    g.moveTo(cx - 155, y + h * 0.62);
    g.lineTo(cx + 162, y + h * 0.62);
    g.lineTo(cx + 126, y + h * 0.80);
    g.lineTo(cx - 128, y + h * 0.80);
    g.closePath();
    g.fillStyle = "#f8fafc";
    g.fill();
    g.clip();
    // Bold angled zebra dazzle bands
    for (let si = -6; si <= 6; si++) {
      g.fillStyle = si % 3 === 0 ? "#0f172a" : si % 3 === 1 ? "#0ea5e9" : "#f8fafc";
      g.beginPath();
      g.moveTo(cx + si * 34 - 14, y + h * 0.58);
      g.lineTo(cx + si * 34 + 14, y + h * 0.58);
      g.lineTo(cx + si * 34 - 10, y + h * 0.84);
      g.lineTo(cx + si * 34 - 38, y + h * 0.84);
      g.closePath();
      g.fill();
    }
    g.restore();
    g.strokeStyle = INK;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(cx - 155, y + h * 0.62);
    g.lineTo(cx + 162, y + h * 0.62);
    g.lineTo(cx + 126, y + h * 0.80);
    g.lineTo(cx - 128, y + h * 0.80);
    g.closePath();
    g.stroke();
    // Dazzle-striped bridge & twin funnels
    g.fillStyle = "#0f172a";
    g.fillRect(cx - 56, y + h * 0.42, 86, h * 0.2);
    g.fillStyle = "#f8fafc";
    g.fillRect(cx - 40, y + h * 0.42, 22, h * 0.2);
    g.fillRect(cx + 2, y + h * 0.42, 20, h * 0.2);
    g.strokeRect(cx - 56, y + h * 0.42, 86, h * 0.2);
    g.fillStyle = "#0f172a";
    g.fillRect(cx - 24, y + h * 0.28, 18, h * 0.14);
    g.fillRect(cx + 8, y + h * 0.30, 18, h * 0.12);
    // Distant U-boat periscope poking from waves
    g.strokeStyle = "#ef4444";
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(cx - 128, base - 6);
    g.lineTo(cx - 128, base - 34);
    g.lineTo(cx - 114, base - 34);
    g.stroke();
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
  } else if (kind === "gold_coin" || kind === "silver_coin") {
    const isSilver = kind === "silver_coin";
    const coinY = y + h / 2;
    g.fillStyle = isSilver ? "#e2e8f0" : "#fbbf24";
    g.beginPath();
    g.arc(cx, coinY, 78, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    // Serrated reeded edge notches around coin perimeter
    g.strokeStyle = isSilver ? "#475569" : "#b45309";
    g.lineWidth = 3.5;
    for (let ni = 0; ni < 28; ni++) {
      const a = (ni / 28) * Math.PI * 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * 69, coinY + Math.sin(a) * 69);
      g.lineTo(cx + Math.cos(a) * 78, coinY + Math.sin(a) * 78);
      g.stroke();
    }
    g.lineWidth = 4;
    g.beginPath();
    g.arc(cx, coinY, 62, 0, Math.PI * 2);
    g.stroke();
    // Royal crown & £ (silver_coin) or $ (gold_coin)
    g.fillStyle = isSilver ? "#334155" : "#78350f";
    if (isSilver) {
      g.beginPath();
      g.moveTo(cx - 26, coinY - 22);
      g.lineTo(cx - 20, coinY - 40);
      g.lineTo(cx - 8, coinY - 28);
      g.lineTo(cx, coinY - 44);
      g.lineTo(cx + 8, coinY - 28);
      g.lineTo(cx + 20, coinY - 40);
      g.lineTo(cx + 26, coinY - 22);
      g.closePath();
      g.fill();
      g.font = "900 50px serif";
      g.textAlign = "center";
      g.fillText("£", cx, coinY + 34);
    } else {
      g.font = "900 54px serif";
      g.textAlign = "center";
      g.fillText("£", cx, coinY + 18);
    }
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
    // Rich editorial illustration: evening airport lounge window + taking-off jetliner + golden cloche steak & wine + VIP boarding pass
    const sky = g.createLinearGradient(x, y + 34, x, y + h - 8);
    sky.addColorStop(0, "#1e1b4b");
    sky.addColorStop(0.55, "#312e81");
    sky.addColorStop(1, "#7c2d12");
    g.fillStyle = sky;
    g.fillRect(x + 6, y + 34, w - 12, h - 42);
    // Swept-wing jetliner ascending on upper-right
    g.save();
    g.translate(cx + 68, y + h * 0.36);
    g.rotate(-0.22);
    g.fillStyle = "#f8fafc";
    g.beginPath(); g.ellipse(0, 0, 56, 11, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-12, 0); g.lineTo(-34, -30); g.lineTo(-14, -30); g.lineTo(14, 0); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-42, -4); g.lineTo(-56, -24); g.lineTo(-44, -24); g.lineTo(-32, -4); g.closePath(); g.fill(); g.stroke();
    g.restore();
    // Fine-dining white tablecloth foreground + silver platter + golden cloche + wine glass
    g.fillStyle = "#f8fafc";
    g.fillRect(x + 12, y + h * 0.72, w - 24, h * 0.24);
    g.strokeRect(x + 12, y + h * 0.72, w - 24, h * 0.24);
    g.fillStyle = "#94a3b8";
    g.fillRect(cx - 118, y + h * 0.69, 128, 12);
    g.fillStyle = "#fbbf24";
    g.beginPath(); g.arc(cx - 54, y + h * 0.69, 48, Math.PI, 0); g.fill(); g.stroke();
    g.beginPath(); g.arc(cx - 54, y + h * 0.69 - 52, 8, 0, Math.PI * 2); g.fill(); g.stroke();
    // Wine goblet beside cloche
    g.fillStyle = "#dc2626";
    g.beginPath(); g.arc(cx + 38, y + h * 0.56, 16, 0, Math.PI); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(cx + 38, y + h * 0.56 + 16); g.lineTo(cx + 38, y + h * 0.72); g.stroke();
    // Gold VIP boarding pass ribbon
    g.fillStyle = "#fef3c7";
    g.fillRect(cx + 68, y + h * 0.55, 92, 34); g.strokeRect(cx + 68, y + h * 0.55, 92, 34);
    g.fillStyle = "#92400e";
    fitText(g, "1ST CLASS", cx + 114, y + h * 0.55 + 22, 82, 14, (p) => `900 ${p}px 'Arial Black', sans-serif`);
    g.fillStyle = "#fde047";
    fitText(g, "UNLIMITED VIP REBOOKING!", cx, y + 66, w - 36, 22, (p) => `900 ${p}px 'Arial Black', sans-serif`);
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
    // Supports: (a) aerial recon palm-island scan ("island_warship"), (b) split-image dazzle rangefinder ("dazzle_ship"), (c) classic submarine periscope
    g.fillStyle = "#04080a";
    g.fillRect(sx, sy, sw, sh);
    const cx = sx + sw / 2;
    const cy = sy + sh / 2;
    const rad = Math.min(sw, sh) * 0.44;
    const isRecon = silhouette === "island_warship" || /RECON|AERIAL/i.test(camLabel);
    const isDazzle = silhouette === "dazzle_ship" || /HEADING|DAZZLE/i.test(readoutLabel);

    g.save();
    g.beginPath();
    g.arc(cx, cy, rad, 0, Math.PI * 2);
    g.clip();
    if (isRecon) {
      // Top-down teal ocean + lush green jungle island hiding a faint dashed warship underneath
      g.fillStyle = "#0b3b49";
      g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
      // Subtle sea wave ripples
      g.strokeStyle = "rgba(125,211,252,0.22)";
      g.lineWidth = 3;
      for (let wy = -rad + 24; wy < rad; wy += 36) {
        g.beginPath(); g.moveTo(cx - rad, cy + wy); g.lineTo(cx + rad, cy + wy); g.stroke();
      }
      // Dense jungle island blob with palm frond puffs
      g.fillStyle = "#15803d";
      g.beginPath(); g.ellipse(cx, cy, 118, 44, -0.1, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#22c55e";
      for (const [ox, oy, rr] of [[-78, -8, 28], [-32, -16, 34], [18, -12, 32], [68, -4, 28], [-10, 14, 26], [42, 12, 24]] as const) {
        g.beginPath(); g.arc(cx + ox, cy + oy, rr, 0, Math.PI * 2); g.fill();
      }
      // Faint dashed warship hull hidden beneath canopy
      g.strokeStyle = "rgba(254, 240, 138, 0.35)";
      g.lineWidth = 3;
      g.setLineDash([8, 8]);
      g.strokeRect(cx - 95, cy - 16, 190, 32);
      g.setLineDash([]);
    } else if (isDazzle) {
      // Split-image coincidence rangefinder: top half & bottom half of zebra dazzle warship shifted apart!
      g.fillStyle = "#0b2e24";
      g.fillRect(cx - rad, cy - rad, rad * 2, rad);
      g.fillStyle = "#061c17";
      g.fillRect(cx - rad, cy, rad * 2, rad);
      const splitErr = 38 + Math.sin(timeSec * 4.5) * 14;
      // Top half (shifted right) — dazzle bridge & funnels
      g.save();
      g.beginPath(); g.rect(cx - rad, cy - rad, rad * 2, rad); g.clip();
      const tx = cx + splitErr;
      g.fillStyle = "#f8fafc"; g.fillRect(tx - 58, cy - 42, 116, 42);
      g.fillStyle = "#0f172a";
      g.fillRect(tx - 46, cy - 42, 22, 42); g.fillRect(tx + 8, cy - 42, 24, 42);
      g.fillStyle = "#34d399";
      g.fillRect(tx - 24, cy - 68, 16, 26); g.fillRect(tx + 12, cy - 62, 16, 20);
      g.restore();
      // Bottom half (shifted left) — zebra dazzle hull
      g.save();
      g.beginPath(); g.rect(cx - rad, cy, rad * 2, rad); g.clip();
      const bx = cx - splitErr;
      g.fillStyle = "#f8fafc";
      g.beginPath(); g.moveTo(bx - 120, cy); g.lineTo(bx + 128, cy); g.lineTo(bx + 98, cy + 28); g.lineTo(bx - 96, cy + 28); g.closePath(); g.fill();
      g.fillStyle = "#0f172a";
      for (let si = -3; si <= 3; si++) {
        g.beginPath();
        g.moveTo(bx + si * 34, cy); g.lineTo(bx + si * 34 + 16, cy);
        g.lineTo(bx + si * 34 - 4, cy + 28); g.lineTo(bx + si * 34 - 20, cy + 28);
        g.closePath(); g.fill();
      }
      g.restore();
      // Red misalignment vector arrows
      g.strokeStyle = "#f87171";
      g.lineWidth = 4;
      g.setLineDash([8, 6]);
      g.beginPath(); g.moveTo(cx - 110, cy - 82); g.lineTo(cx + 110, cy - 28); g.stroke();
      g.setLineDash([]);
    } else {
      g.fillStyle = "#0b2e24";
      g.fillRect(cx - rad, cy - rad, rad * 2, rad);
      g.fillStyle = "#061c17";
      g.fillRect(cx - rad, cy, rad * 2, rad);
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
    }
    g.restore();

    g.strokeStyle = isRecon ? "#7dd3fc" : "#6ee7b7";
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
    g.fillStyle = isRecon ? "#bae6fd" : "#a7f3d0";
    g.textAlign = "left";
    const prefix = isRecon ? "AERIAL OPTICS" : "PERISCOPE";
    fitText(g, `${prefix} // ${camLabel.toUpperCase()}`, sx + 18, sy + 36, sw * 0.72, 24, (p) => `900 ${p}px 'Courier New', monospace`);
    g.fillStyle = isDazzle ? "#fca5a5" : "#fde047";
    g.textAlign = "center";
    fitText(g, readoutLabel.toUpperCase(), cx, sy + sh - 18, sw - 48, 26, (p) => `900 ${p}px 'Courier New', monospace`);
  } else if (mode === "bomber_sight") {
    // Supports: (a) top-down bomber damage map when silhouette === "plane", (b) classic night-recon reticle
    g.fillStyle = "#06080f";
    g.fillRect(sx, sy, sw, sh);
    const cx = sx + sw / 2;
    const cy = sy + sh / 2;
    const rad = Math.min(sw, sh) * 0.43;
    g.save();
    g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.clip();
    g.fillStyle = "#0c182c";
    g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    if (silhouette === "plane") {
      // Tactical blue grid + top-down bomber outline + glowing red wing/tail hits + untouched cyan engine rings
      g.strokeStyle = "rgba(56,189,248,0.22)";
      g.lineWidth = 2;
      for (let gx = cx - rad; gx <= cx + rad; gx += 36) { g.beginPath(); g.moveTo(gx, cy - rad); g.lineTo(gx, cy + rad); g.stroke(); }
      for (let gy = cy - rad; gy <= cy + rad; gy += 36) { g.beginPath(); g.moveTo(cx - rad, gy); g.lineTo(cx + rad, gy); g.stroke(); }
      g.fillStyle = "#94a3b8";
      g.strokeStyle = "#e0f2fe";
      g.lineWidth = 3;
      g.beginPath(); g.roundRect(cx - 22, cy - 135, 44, 270, 16); g.fill(); g.stroke();
      g.fillRect(cx - 172, cy - 36, 344, 52); g.strokeRect(cx - 172, cy - 36, 344, 52);
      g.fillRect(cx - 72, cy + 92, 144, 28); g.strokeRect(cx - 72, cy + 92, 144, 28);
      // Dense red bullet-hole dots on outer wings & rear fuselage
      g.fillStyle = "#ef4444";
      for (const [bx, by] of [
        [-142, -14], [-126, 2], [-108, -20], [-88, 6], [-152, 4],
        [140, -10], [122, 4], [104, -18], [86, 4], [150, -2],
        [-10, 48], [12, 62], [-6, 82], [44, 106], [-46, 104], [0, 114],
      ]) {
        g.beginPath(); g.arc(cx + bx, cy + by, 7, 0, Math.PI * 2); g.fill();
      }
      // Pulsing emerald/cyan rings on untouched engines & nose cockpit
      const pulseR = 19 + Math.sin(timeSec * 7) * 3;
      g.strokeStyle = "#4ade80";
      g.lineWidth = 4;
      for (const [ex, ey] of [[-54, -26], [54, -26], [0, -96]] as const) {
        g.beginPath(); g.arc(cx + ex, cy + ey, pulseR, 0, Math.PI * 2); g.stroke();
      }
    } else {
      g.fillStyle = "#fbbf24";
      for (let i = 0; i < 28; i++) {
        const lx = cx - rad + 40 + ((i * 73) % (rad * 2 - 80));
        const ly = cy - rad + 40 + ((i * 59) % (rad * 2 - 80));
        g.fillRect(lx, ly, 10, 10);
      }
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
    fitText(g, camLabel ? `TACTICAL // ${camLabel.toUpperCase()}` : "ALT 18,000 FT • 210 KTS", sx + 18, sy + 36, sw * 0.72, 22, (p) => `900 ${p}px 'Courier New', monospace`);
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
      // High-magnification X-ray scan of serrated coin rim grooves + micrometer lock
      g.strokeStyle = "#fbbf24";
      g.lineWidth = 6;
      g.beginPath();
      g.arc(itemX, itemY, 68, 0, Math.PI * 2);
      g.stroke();
      // Zoomed radial reeded rim ridges around perimeter
      for (let ri = 0; ri < 24; ri++) {
        const a = (ri / 24) * Math.PI * 2 + shotProgress * 0.4;
        g.fillStyle = "#ff9f1c";
        g.save();
        g.translate(itemX + Math.cos(a) * 76, itemY + Math.sin(a) * 76);
        g.rotate(a);
        g.fillRect(-5, -3, 14, 6);
        g.restore();
      }
      // Inner crown/profile ring
      g.fillStyle = "#ff8c1a";
      g.beginPath();
      g.arc(itemX, itemY, 46, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#08142b";
      g.font = "900 44px serif";
      g.textAlign = "center";
      g.fillText("£", itemX, itemY + 15);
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
  const sUp = startMonth.trim().toUpperCase();
  const eUp = endMonth.trim().toUpperCase();
  const yearMatchS = sUp.match(/^(\d{4})$/);
  const yearMatchE = eUp.match(/^(\d{4})$/);
  const numMatchS = sUp.match(/^([A-Z]+)\s*(\d+)$/);
  const numMatchE = eUp.match(/^([A-Z]+)\s*(\d+)$/);

  let headerText = (flipped ? eUp : sUp).slice(0, 10);
  let bigValue = String(Math.max(1, Math.min(31, Math.round(1 + shotProgress * 29))));
  let caliperUnit = "GAP";
  let gaugeLabel = "LEVEL";

  if (yearMatchS && yearMatchE) {
    // Historical year timeline (e.g. 1858 -> 1905, 1690 -> 1696)
    const y0 = parseInt(yearMatchS[1], 10);
    const y1 = parseInt(yearMatchE[1], 10);
    const curY = Math.round(y0 + (y1 - y0) * shotProgress);
    headerText = `${y0} → ${y1}`;
    bigValue = String(curY);
    caliperUnit = "SPEC";
    gaugeLabel = "ERA";
  } else if (numMatchS && numMatchE && numMatchS[1] === numMatchE[1]) {
    // Numeric unit counter (e.g. MILE 01 -> MILE 90, DAY 01 -> DAY 08, MAY 01 -> MAY 31)
    const unit = numMatchS[1];
    const n0 = parseInt(numMatchS[2], 10);
    const n1 = parseInt(numMatchE[2], 10);
    const curN = Math.round(n0 + (n1 - n0) * shotProgress);
    headerText = unit;
    bigValue = String(curN).padStart(2, "0");
    caliperUnit = unit === "MILE" ? "CURVE" : "SHIFT";
    gaugeLabel = unit === "MILE" ? "LOAD" : "PACE";
  }

  g.fillStyle = "#ffffff";
  g.textAlign = "center";
  fitText(g, headerText, calX + calW / 2, calY + 86, calW - 36, 54, (p) => `900 ${p}px 'Arial Black', sans-serif`);

  g.fillStyle = INK;
  fitText(g, bigValue, calX + calW / 2, calY + 340, calW - 36, bigValue.length >= 4 ? 132 : 182, (p) => `900 ${p}px 'Arial Black', sans-serif`);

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

  // ---- Right side: Rising Pressure / Intensity Gauge ----
  const tx = 655;
  const ty = 78;
  const th = 355;
  const tw = 64;
  g.fillStyle = "#e9eff5";
  g.fillRect(tx - tw / 2, ty, tw, th);
  g.strokeStyle = INK;
  g.lineWidth = 9;
  g.strokeRect(tx - tw / 2, ty, tw, th);

  // Mercury / gauge fill
  const tVal = tempStart + (tempEnd - tempStart) * shotProgress;
  const fillH = Math.max(24, (th - 16) * Math.max(0.05, Math.min(1, tVal)));
  const hotCol = tVal > 0.72 ? "#ff3b24" : "#e8543e";
  g.fillStyle = hotCol;
  g.fillRect(tx - tw / 2 + 10, ty + th - fillH, tw - 20, fillH);

  // Bulb
  g.beginPath();
  g.arc(tx, ty + th + 34, 54, 0, Math.PI * 2);
  g.fillStyle = hotCol;
  g.fill();
  g.stroke();
  g.fillStyle = "#ffffff";
  g.font = "900 24px 'Arial Black', sans-serif";
  g.textAlign = "center";
  g.fillText(gaugeLabel, tx, ty + th + 42);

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
    g.fillText(`${caliperUnit}: ${gapMm} mm`, W - 78, cy + 35);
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
  } else if (diagramKind === "vortex_wind_slots") {
    // Left: solid slender tower swaying violently with red Karman vortex eddies; Right: hollow sky-slots letting cyan wind pass cleanly!
    const sway = Math.sin(timeSec * 4.5) * 18;
    // Left solid swaying tower
    g.fillStyle = "#475569";
    g.strokeStyle = "#ef4444";
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(lcx - 32, boxY + boxH - 60);
    g.lineTo(lcx + 32, boxY + boxH - 60);
    g.lineTo(lcx + 32 + sway, boxY + 34);
    g.lineTo(lcx - 32 + sway, boxY + 34);
    g.closePath();
    g.fill();
    g.stroke();
    // Swirling red vortex spirals peeling off leeward side
    g.strokeStyle = "#f87171";
    g.lineWidth = 5;
    for (let vi = 0; vi < 3; vi++) {
      const vx = lcx + 76 + ((timeSec * 55 + vi * 26) % 44);
      const vy = boxY + 86 + vi * 78 + Math.sin(timeSec * 5 + vi) * 10;
      g.beginPath();
      g.arc(vx, vy, 20, 0, Math.PI * 1.65);
      g.stroke();
    }
    // Right rock-steady hollow tower with 2 open wind-slot gaps
    g.fillStyle = "#475569";
    g.strokeStyle = "#22c55e";
    g.lineWidth = 5;
    const segs: [number, number][] = [
      [boxY + 34, 72],
      [boxY + 148, 86],
      [boxY + 276, boxH - 336],
    ];
    for (const [sy0, sh0] of segs) {
      g.fillRect(rcx - 32, sy0, 64, Math.max(36, sh0));
      g.strokeRect(rcx - 32, sy0, 64, Math.max(36, sh0));
    }
    // Cyan laminar wind arrows streaming cleanly THROUGH the 2 open hollow slots!
    g.strokeStyle = "#38bdf8";
    g.lineWidth = 6;
    for (const slotY of [boxY + 126, boxY + 254]) {
      const flowShift = ((timeSec * 90) % 42) - 21;
      g.beginPath();
      g.moveTo(rcx - 135 + flowShift, slotY);
      g.lineTo(rcx + 125 + flowShift, slotY);
      g.stroke();
      g.beginPath();
      g.moveTo(rcx + 112 + flowShift, slotY - 10);
      g.lineTo(rcx + 130 + flowShift, slotY);
      g.lineTo(rcx + 112 + flowShift, slotY + 10);
      g.stroke();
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
