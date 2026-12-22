// All vector rendering: factory floor, monitor wall, belt + press, stations, minions, effects.

import { PART_COLORS, PART_NAMES, PALETTE as P } from './constants';
import type { Bench, BoxSpot, Minion, PartId, Sim, Vec, View } from './types';

const FONT = "system-ui, -apple-system, 'Segoe UI', sans-serif";

export function drawFrame(
  ctx: CanvasRenderingContext2D,
  sim: Sim,
  view: View,
  cssW: number,
  cssH: number,
): void {
  // Page background, then the letterboxed world.
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  ctx.fillStyle = P.pageBg;
  ctx.fillRect(0, 0, cssW, cssH);
  ctx.setTransform(
    view.dpr * view.scale,
    0,
    0,
    view.dpr * view.scale,
    view.dpr * view.offsetX,
    view.dpr * view.offsetY,
  );

  const t = sim.time;
  drawFloor(ctx, sim);
  drawBelt(ctx, sim);
  for (const b of sim.layout.boxes) drawBox(ctx, sim, b);
  for (const bench of sim.layout.benches) drawBench(ctx, sim, bench);
  drawItems(ctx, sim, t);
  drawBeltItems(ctx, sim, t);
  drawDockProps(ctx, sim);

  // Minions painter-sorted by y; the press housing goes after so a pressed
  // minion reads as sliding into the machine's mouth.
  const sorted = [...sim.minions].sort((a, b) => a.y - b.y);
  for (const m of sorted) drawMinion(ctx, sim, m, t);
  drawPress(ctx, sim, t);

  drawMonitorWall(ctx, sim, t);
  drawEffects(ctx, sim);
}

/** Toasts in screen space (bottom centre), outside the world transform. */
export function drawToasts(
  ctx: CanvasRenderingContext2D,
  sim: Sim,
  view: View,
  cssW: number,
  cssH: number,
  bottomInset: number,
): void {
  if (sim.toasts.length === 0) return;
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  let y = cssH - bottomInset - 24;
  for (let i = sim.toasts.length - 1; i >= 0; i--) {
    const toast = sim.toasts[i]!;
    const k = toast.t / toast.life;
    const alpha = k > 0.85 ? (1 - k) / 0.15 : Math.min(1, toast.t / 0.15);
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.font = `600 12px ${FONT}`;
    const w = Math.min(cssW - 24, ctx.measureText(toast.text).width + 24);
    const x = cssW / 2 - w / 2;
    ctx.fillStyle = 'rgba(20,25,35,0.88)';
    rr(ctx, x, y - 26, w, 26, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(154,165,181,0.5)';
    ctx.lineWidth = 1;
    rr(ctx, x, y - 26, w, 26, 8);
    ctx.stroke();
    ctx.fillStyle = P.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(toast.text, cssW / 2, y - 12.5, w - 12);
    ctx.restore();
    y -= 32;
  }
}

/* ---------- helpers ---------- */

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
}

function text(
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  size: number,
  color: string,
  weight = 600,
  align: CanvasTextAlign = 'center',
): void {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

function outlinedText(
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  size: number,
  fill: string,
  stroke: string,
  weight = 700,
): void {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = stroke;
  ctx.strokeText(s, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(s, x, y);
}

/* ---------- part icons (shared with DOM cards via iconDataURL) ---------- */

export function drawPartIcon(
  ctx: CanvasRenderingContext2D,
  part: PartId,
  x: number,
  y: number,
  s: number,
): void {
  const col = PART_COLORS[part];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 24, s / 24);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(15,20,30,0.55)';
  ctx.fillStyle = col;
  switch (part) {
    case 'lens': {
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-3, -3, 2, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      break;
    }
    case 'coil': {
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.ellipse(0, i * 6, 9, 3.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      break;
    }
    case 'battery': {
      rr(ctx, -6, -9, 12, 19, 2.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(-2.5, -12, 5, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(-1, -5, 2, 8);
      ctx.fillRect(-4, -2, 8, 2);
      break;
    }
    case 'tank': {
      rr(ctx, -7, -10, 14, 20, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(-7, -2, 14, 3);
      ctx.fillStyle = P.steelDark;
      ctx.fillRect(-2.5, -13, 5, 4);
      break;
    }
    case 'nozzle': {
      ctx.beginPath();
      ctx.moveTo(-9, 8);
      ctx.lineTo(-4, -6);
      ctx.lineTo(4, -6);
      ctx.lineTo(9, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(-2.5, -12, 5, 6);
      break;
    }
    case 'fin': {
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(9, 9);
      ctx.lineTo(-9, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(4, 7);
      ctx.lineTo(-4, 7);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'vial': {
      rr(ctx, -5, -6, 10, 16, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(-5, 2, 10, 4);
      ctx.fillStyle = P.steelDark;
      ctx.fillRect(-3.5, -11, 7, 5);
      break;
    }
    case 'gear': {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.save();
        ctx.rotate(a);
        ctx.fillRect(-2.4, -12, 4.8, 5);
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = P.floor;
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

const iconCache = new Map<string, string>();
export function iconDataURL(part: PartId, px: number): string {
  const key = `${part}:${px}`;
  const hit = iconCache.get(key);
  if (hit !== undefined) return hit;
  const cv = document.createElement('canvas');
  cv.width = px;
  cv.height = px;
  const c = cv.getContext('2d');
  if (c === null) return '';
  drawPartIcon(c, part, px / 2, px / 2, px * 0.86);
  const url = cv.toDataURL();
  iconCache.set(key, url);
  return url;
}

const gadgetCache = new Map<string, string>();
export function gadgetIconDataURL(gadget: string, px: number): string {
  const key = `${gadget}:${px}`;
  const hit = gadgetCache.get(key);
  if (hit !== undefined) return hit;
  const cv = document.createElement('canvas');
  cv.width = px;
  cv.height = px;
  const c = cv.getContext('2d');
  if (c === null) return '';
  drawGadgetGlyph(c, gadget, px / 2, px / 2, px * 0.9);
  const url = cv.toDataURL();
  gadgetCache.set(key, url);
  return url;
}

/** Gru-verse gadget silhouettes, drawn in a 24-unit box. */
export function drawGadgetGlyph(
  ctx: CanvasRenderingContext2D,
  id: string,
  x: number,
  y: number,
  s: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 24, s / 24);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(15,20,30,0.55)';
  switch (id) {
    case 'laser': {
      ctx.fillStyle = P.steel;
      rr(ctx, -9, -3, 13, 7, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff5d5d';
      ctx.beginPath();
      ctx.moveTo(9, -2);
      ctx.lineTo(14, -2);
      ctx.lineTo(9, 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = P.glass;
      ctx.beginPath();
      ctx.arc(5, 0.5, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'taser': {
      ctx.fillStyle = '#3a4356';
      rr(ctx, -9, -4, 14, 9, 3);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = P.steel;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(5, -2);
      ctx.lineTo(10, -5);
      ctx.moveTo(5, 2);
      ctx.lineTo(10, 5);
      ctx.stroke();
      ctx.strokeStyle = '#9fd8ff';
      ctx.beginPath();
      ctx.moveTo(10, -5);
      ctx.lineTo(12, -1);
      ctx.lineTo(11, 1);
      ctx.lineTo(13, 5);
      ctx.stroke();
      break;
    }
    case 'sprayer': {
      ctx.fillStyle = '#7fd1ff';
      rr(ctx, -10, -6, 11, 13, 5);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(1, -3);
      ctx.lineTo(8, -5);
      ctx.lineTo(8, 3);
      ctx.lineTo(1, 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7fd1ff';
      for (const [dx, dy] of [
        [11, -4],
        [13, 0],
        [11, 4],
      ] as [number, number][]) {
        ctx.beginPath();
        ctx.arc(dx, dy, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'shrink': {
      ctx.fillStyle = P.steel;
      rr(ctx, -9, -3, 14, 6, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#3a4356';
      rr(ctx, -7, 3, 5, 8, 2);
      ctx.fill();
      ctx.strokeStyle = '#ffd76a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(8, 0, 4.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(8, -2.5);
      ctx.lineTo(8, 2.5);
      ctx.moveTo(6, 0.5);
      ctx.lineTo(8, 2.5);
      ctx.lineTo(10, 0.5);
      ctx.stroke();
      break;
    }
    case 'freeze': {
      ctx.fillStyle = P.steel;
      rr(ctx, -9, -3, 14, 6, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#3a4356';
      rr(ctx, -7, 3, 5, 8, 2);
      ctx.fill();
      ctx.strokeStyle = '#9fd8ff';
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI;
        ctx.beginPath();
        ctx.moveTo(8 - Math.cos(a) * 4.5, Math.sin(a) * 4.5);
        ctx.lineTo(8 + Math.cos(a) * 4.5, -Math.sin(a) * 4.5);
        ctx.stroke();
      }
      break;
    }
    case 'rocket': {
      ctx.fillStyle = '#e5484d';
      ctx.beginPath();
      ctx.moveTo(-4, 2);
      ctx.lineTo(-9, 8);
      ctx.lineTo(-4, 6);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(4, 2);
      ctx.lineTo(9, 8);
      ctx.lineTo(4, 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e8edf5';
      rr(ctx, -4, -9, 8, 15, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e5484d';
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(4, -7);
      ctx.lineTo(-4, -7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.moveTo(-2.5, 6);
      ctx.lineTo(2.5, 6);
      ctx.lineTo(0, 12);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'px41': {
      ctx.fillStyle = '#e879f9';
      rr(ctx, -6, -5, 12, 13, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#c026d3';
      rr(ctx, -4, 2, 8, 6, 3);
      ctx.fill();
      ctx.fillStyle = P.steelDark;
      ctx.fillRect(-3, -9, 6, 4);
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-3, -2);
      ctx.lineTo(-3, 4);
      ctx.stroke();
      break;
    }
    case 'shark': {
      ctx.fillStyle = '#7d8794';
      rr(ctx, -5, -8, 9, 13, 4);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-5, -6);
      ctx.lineTo(-10, -10);
      ctx.lineTo(-8, -3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#6ee7b7';
      ctx.beginPath();
      ctx.moveTo(4, -4);
      ctx.lineTo(12, 0);
      ctx.lineTo(4, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#23262c';
      ctx.beginPath();
      ctx.arc(5, -1.5, 1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(5 + i * 2.2, 1.6);
        ctx.lineTo(6.1 + i * 2.2, 3.4);
        ctx.lineTo(7.2 + i * 2.2, 1.6);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'magnet': {
      ctx.strokeStyle = '#e5484d';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, -1, 7, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = '#e5484d';
      ctx.fillRect(-9.5, -1, 5, 8);
      ctx.fillRect(4.5, -1, 5, 8);
      ctx.fillStyle = '#e8edf5';
      ctx.fillRect(-9.5, 7, 5, 4);
      ctx.fillRect(4.5, 7, 5, 4);
      break;
    }
    default: {
      ctx.fillStyle = P.steel;
      rr(ctx, -8, -6, 16, 12, 3);
      ctx.fill();
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

/* ---------- floor, zones, decor ---------- */

function drawFloor(ctx: CanvasRenderingContext2D, sim: Sim): void {
  const L = sim.layout;
  // Walls.
  ctx.fillStyle = P.wall;
  ctx.fillRect(0, 0, L.w, L.h);
  // Floor slab.
  ctx.fillStyle = P.floor;
  ctx.fillRect(L.floor.x, L.floor.y, L.floor.w, L.floor.h);
  // Wall inner highlight.
  ctx.strokeStyle = P.wallTop;
  ctx.lineWidth = 2;
  ctx.strokeRect(L.floor.x - 1, L.floor.y - 1, L.floor.w + 2, L.floor.h + 2);

  // Painted giant Gru emblem.
  const em = L.preset === 'landscape' ? { x: 480, y: 195 } : { x: 320, y: 255 };
  ctx.save();
  ctx.globalAlpha = 0.07;
  ctx.strokeStyle = '#dfe6ef';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(em.x, em.y, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = `800 64px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#dfe6ef';
  ctx.fillText('G', em.x, em.y + 4);
  ctx.restore();

  // Dock plaza.
  const z = L.dock.zone;
  ctx.fillStyle = P.dockZone;
  rr(ctx, z.x, z.y, z.w, z.h, 10);
  ctx.fill();
  ctx.strokeStyle = P.dockLine;
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 5]);
  rr(ctx, z.x + 3, z.y + 3, z.w - 6, z.h - 6, 8);
  ctx.stroke();
  ctx.setLineDash([]);
  text(ctx, 'MINION BREAK ROOM', z.x + z.w / 2, z.y + z.h - 12, 9, 'rgba(232,237,245,0.4)', 700);

  // Floor drains.
  const drains: [number, number][] =
    L.preset === 'landscape'
      ? [
          [770, 180],
          [180, 250],
        ]
      : [
          [540, 560],
          [120, 320],
        ];
  for (const [dx, dy] of drains) {
    ctx.fillStyle = 'rgba(20,25,35,0.35)';
    rr(ctx, dx - 9, dy - 6, 18, 12, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,237,245,0.25)';
    ctx.lineWidth = 1.4;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(dx + i * 5, dy - 4);
      ctx.lineTo(dx + i * 5, dy + 4);
      ctx.stroke();
    }
  }

  // Warning sign by the press.
  const sign = L.preset === 'landscape' ? { x: 856, y: 398 } : { x: 536, y: 578 };
  ctx.fillStyle = P.caution;
  rr(ctx, sign.x - 13, sign.y - 10, 26, 20, 4);
  ctx.fill();
  ctx.strokeStyle = P.cautionDark;
  ctx.lineWidth = 2;
  rr(ctx, sign.x - 13, sign.y - 10, 26, 20, 4);
  ctx.stroke();
  text(ctx, '!', sign.x, sign.y + 1, 15, P.cautionDark, 800);

  // Painted walk lane from the break room toward the benches.
  const lane: Vec[] =
    L.preset === 'landscape'
      ? [
          { x: 170, y: 476 },
          { x: 320, y: 396 },
        ]
      : [
          { x: 150, y: 700 },
          { x: 225, y: 548 },
        ];
  drawLane(ctx, lane[0]!, lane[1]!);

  // Wall pipes down the side walls.
  ctx.fillStyle = P.steelDark;
  const pipeY0 = L.monitorH + 10;
  const pipeY1 = L.floor.y + L.floor.h - 14;
  ctx.fillRect(5, pipeY0, 6, pipeY1 - pipeY0);
  ctx.fillRect(L.w - 11, pipeY0, 6, pipeY1 - pipeY0);
  ctx.fillStyle = P.steel;
  for (let y = pipeY0 + 30; y < pipeY1 - 20; y += 90) {
    ctx.fillRect(3.5, y, 9, 5);
    ctx.fillRect(L.w - 12.5, y, 9, 5);
  }

  // Pallet load in the quiet corner (flat floor art, minions walk over).
  const pallet = L.preset === 'landscape' ? { x: 768, y: 222 } : { x: 498, y: 542 };
  ctx.save();
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = P.crateDark;
  rr(ctx, pallet.x, pallet.y, 44, 32, 3);
  ctx.fill();
  ctx.fillStyle = P.crate;
  rr(ctx, pallet.x + 3, pallet.y + 3, 18, 14, 2);
  ctx.fill();
  rr(ctx, pallet.x + 23, pallet.y + 3, 18, 14, 2);
  ctx.fill();
  ctx.fillStyle = P.crateLight;
  rr(ctx, pallet.x + 12, pallet.y + 19, 20, 10, 2);
  ctx.fill();
  ctx.strokeStyle = P.crateDark;
  ctx.lineWidth = 1.4;
  rr(ctx, pallet.x + 12, pallet.y + 19, 20, 10, 2);
  ctx.stroke();
  ctx.fillStyle = P.steelDark;
  ctx.beginPath();
  ctx.arc(pallet.x + 54, pallet.y + 26, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = P.steel;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(pallet.x + 54, pallet.y + 26, 9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(pallet.x + 46, pallet.y + 23);
  ctx.lineTo(pallet.x + 62, pallet.y + 23);
  ctx.moveTo(pallet.x + 46, pallet.y + 29);
  ctx.lineTo(pallet.x + 62, pallet.y + 29);
  ctx.stroke();
  ctx.restore();
}

function drawLane(ctx: CanvasRenderingContext2D, a: Vec, b: Vec): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.strokeStyle = '#dfe6ef';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x - ux * 12, b.y - uy * 12);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(b.x, b.y);
  ctx.lineTo(b.x - ux * 12 - uy * 6, b.y - uy * 12 + ux * 6);
  ctx.lineTo(b.x - ux * 12 + uy * 6, b.y - uy * 12 - ux * 6);
  ctx.closePath();
  ctx.fillStyle = '#dfe6ef';
  ctx.fill();
  ctx.restore();
}

function drawDockProps(ctx: CanvasRenderingContext2D, sim: Sim): void {
  const L = sim.layout;
  const z = L.dock.zone;
  // Coffee cup.
  const cx = z.x + z.w - 22;
  const cy = z.y + z.h - 30;
  ctx.fillStyle = '#e8edf5';
  rr(ctx, cx - 5, cy - 6, 10, 12, 2);
  ctx.fill();
  ctx.strokeStyle = '#9aa5b5';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx + 7, cy, 3.4, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  ctx.fillStyle = '#6b4a2b';
  ellipse(ctx, cx, cy - 5, 4.4, 1.8);
  ctx.fill();
  // Clipboard.
  const bx = z.x + 18;
  const by = z.y + z.h - 32;
  ctx.fillStyle = P.crate;
  rr(ctx, bx - 7, by - 9, 14, 18, 2);
  ctx.fill();
  ctx.fillStyle = '#e8edf5';
  ctx.fillRect(bx - 5, by - 6, 10, 13);
  ctx.fillStyle = P.steelDark;
  ctx.fillRect(bx - 3, by - 10, 6, 3);
  ctx.strokeStyle = '#9aa5b5';
  ctx.lineWidth = 1;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(bx - 3.5, by - 3 + i * 3.4);
    ctx.lineTo(bx + 3.5, by - 3 + i * 3.4);
    ctx.stroke();
  }
}

/* ---------- conveyor belt + press ---------- */

function drawBelt(ctx: CanvasRenderingContext2D, sim: Sim): void {
  const b = sim.layout.belt;
  const band = b.band;
  // Band.
  ctx.fillStyle = P.belt;
  ctx.fillRect(band.x, band.y, band.w, band.h);
  // Caution edges.
  ctx.save();
  ctx.beginPath();
  ctx.rect(band.x, band.y - 5, band.w, 5);
  ctx.rect(band.x, band.y + band.h, band.w, 5);
  ctx.clip();
  const off = (sim.beltT * b.speed) % 16;
  for (let x = band.x - 16; x < band.x + band.w + 16; x += 16) {
    ctx.fillStyle = P.caution;
    ctx.beginPath();
    ctx.moveTo(x + off, band.y - 5);
    ctx.lineTo(x + off + 8, band.y - 5);
    ctx.lineTo(x + off, band.y + band.h + 5);
    ctx.lineTo(x + off - 8, band.y + band.h + 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = P.cautionDark;
    ctx.beginPath();
    ctx.moveTo(x + off + 8, band.y - 5);
    ctx.lineTo(x + off + 16, band.y - 5);
    ctx.lineTo(x + off + 8, band.y + band.h + 5);
    ctx.lineTo(x, band.y + band.h + 5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Moving chevrons.
  ctx.save();
  ctx.beginPath();
  ctx.rect(band.x, band.y, band.w, band.h);
  ctx.clip();
  ctx.strokeStyle = P.beltChevron;
  ctx.lineWidth = 4;
  const cOff = (sim.beltT * b.speed) % 44;
  for (let x = band.x - 44; x < band.x + band.w + 44; x += 44) {
    ctx.beginPath();
    ctx.moveTo(x + cOff, band.y + 8);
    ctx.lineTo(x + cOff + 14, band.y + band.h / 2);
    ctx.lineTo(x + cOff, band.y + band.h - 8);
    ctx.stroke();
  }
  ctx.restore();
  // Rails.
  ctx.fillStyle = P.rail;
  ctx.fillRect(band.x, band.y - 3, band.w, 3);
  ctx.fillRect(band.x, band.y + band.h, band.w, 3);
}

function drawPress(ctx: CanvasRenderingContext2D, sim: Sim, t: number): void {
  const b = sim.layout.belt;
  const pr = b.press;
  const pressed = sim.minions.find((m) => m.phase === 'pressed');
  // Housing.
  ctx.fillStyle = P.press;
  rr(ctx, pr.x, pr.y, pr.w, pr.h, 6);
  ctx.fill();
  ctx.strokeStyle = '#2c323d';
  ctx.lineWidth = 2;
  rr(ctx, pr.x, pr.y, pr.w, pr.h, 6);
  ctx.stroke();
  // Caution stripe band on the housing.
  ctx.save();
  ctx.beginPath();
  ctx.rect(pr.x + 4, pr.y + pr.h - 16, pr.w - 8, 10);
  ctx.clip();
  for (let x = pr.x; x < pr.x + pr.w + 12; x += 12) {
    ctx.fillStyle = P.caution;
    ctx.beginPath();
    ctx.moveTo(x, pr.y + pr.h - 16);
    ctx.lineTo(x + 6, pr.y + pr.h - 16);
    ctx.lineTo(x, pr.y + pr.h - 6);
    ctx.lineTo(x - 6, pr.y + pr.h - 6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Mouth (dark slot on the west face).
  ctx.fillStyle = '#14181f';
  ctx.fillRect(pr.x - 2, pr.y + 14, 10, pr.h - 34);
  // Slamming slab.
  let slab = pr.y - 14 + Math.sin(t * 1.6) * 3;
  if (pressed !== undefined) {
    const k = 1 - Math.max(0, Math.min(1, pressed.pressT / 0.55));
    slab = pr.y - 26 + k * 30;
  }
  ctx.fillStyle = P.steelDark;
  rr(ctx, pr.x - 6, slab, pr.w + 2, 16, 3);
  ctx.fill();
  ctx.strokeStyle = '#2c323d';
  ctx.lineWidth = 1.6;
  rr(ctx, pr.x - 6, slab, pr.w + 2, 16, 3);
  ctx.stroke();
  // Piston.
  ctx.fillStyle = P.steel;
  ctx.fillRect(pr.x + pr.w / 2 - 5, slab - 14, 10, 16);
}

/* ---------- stations ---------- */

function drawBox(ctx: CanvasRenderingContext2D, sim: Sim, box: BoxSpot): void {
  const s = 52;
  const x = box.x - s / 2;
  const y = box.y - s / 2;
  // Crate.
  ctx.fillStyle = P.crate;
  rr(ctx, x, y, s, s, 5);
  ctx.fill();
  ctx.strokeStyle = P.crateDark;
  ctx.lineWidth = 2;
  rr(ctx, x, y, s, s, 5);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x + 4, y + s / 3);
  ctx.lineTo(x + s - 4, y + s / 3);
  ctx.moveTo(x + 4, y + (2 * s) / 3);
  ctx.lineTo(x + s - 4, y + (2 * s) / 3);
  ctx.stroke();
  // Colored lid strip on the facing edge.
  ctx.fillStyle = PART_COLORS[box.partId];
  if (box.fx !== 0) {
    ctx.fillRect(box.fx > 0 ? x + s - 6 : x, y + 4, 6, s - 8);
  } else {
    ctx.fillRect(x + 4, y, s - 8, 6);
  }
  // Icon + label (label lives inside the crate so it never lands on the belt).
  drawPartIcon(ctx, box.partId, box.x, box.y - 5, 26);
  text(ctx, PART_NAMES[box.partId]!, box.x, box.y + 17, 8.5, 'rgba(20,25,35,0.75)', 700);
  // Queue slot dots.
  ctx.fillStyle = 'rgba(232,237,245,0.14)';
  for (const sl of box.slots) {
    ellipse(ctx, sl.x, sl.y, 4, 4);
    ctx.fill();
  }
  void sim;
}

function drawBench(ctx: CanvasRenderingContext2D, sim: Sim, bench: Bench): void {
  const x = bench.x - bench.w / 2;
  const y = bench.y - bench.h / 2;
  // Shadow.
  ctx.fillStyle = P.shadow;
  ellipse(ctx, bench.x + 3, bench.y + bench.h / 2 + 3, bench.w / 2, 7);
  ctx.fill();
  // Table.
  ctx.fillStyle = P.bench;
  rr(ctx, x, y, bench.w, bench.h, 6);
  ctx.fill();
  ctx.strokeStyle = P.benchDark;
  ctx.lineWidth = 2;
  rr(ctx, x, y, bench.w, bench.h, 6);
  ctx.stroke();
  ctx.fillStyle = P.benchTop;
  rr(ctx, x + 4, y + 4, bench.w - 8, bench.h - 12, 4);
  ctx.fill();
  // Blueprint sheet.
  ctx.fillStyle = '#dfe9f5';
  ctx.save();
  ctx.translate(bench.x - 14, bench.y - 2);
  ctx.rotate(-0.08);
  ctx.fillRect(-11, -8, 22, 16);
  ctx.strokeStyle = '#8fa8c8';
  ctx.lineWidth = 1;
  ctx.strokeRect(-11, -8, 22, 16);
  ctx.beginPath();
  ctx.moveTo(-7, -3);
  ctx.lineTo(7, -3);
  ctx.moveTo(-7, 1);
  ctx.lineTo(4, 1);
  ctx.stroke();
  ctx.restore();
  // Vise clamps.
  ctx.fillStyle = P.steelDark;
  ctx.fillRect(x + 6, y + bench.h - 10, 10, 6);
  ctx.fillRect(x + bench.w - 16, y + bench.h - 10, 10, 6);

  const st = sim.benches.find((b) => b.id === bench.id);
  if (st === undefined) return;

  // Buffered parts waiting on the table edge.
  for (let i = 0; i < st.buffer.length; i++) {
    const e = st.buffer[i]!;
    drawPartIcon(ctx, e.part, x + 10 + i * 13, y - 9, 12);
  }

  // Assembly progress bar.
  if (st.assembling !== null) {
    const frac = Math.min(1, st.assembling.t / st.assembling.dur);
    ctx.fillStyle = 'rgba(15,20,30,0.7)';
    rr(ctx, bench.x - 22, y - 20, 44, 6, 3);
    ctx.fill();
    ctx.fillStyle = P.caution;
    rr(ctx, bench.x - 21, y - 19, 42 * frac, 4, 2);
    ctx.fill();
  }

  // Finished gadget: glowing, pulsing, ready to send.
  if (st.gadget !== null) {
    const pulse = 1 + Math.sin(sim.time * 4) * 0.06;
    ctx.save();
    ctx.translate(bench.x, bench.y - 6);
    ctx.scale(pulse, pulse);
    ctx.shadowColor = '#ffd76a';
    ctx.shadowBlur = 16;
    drawGadgetGlyph(ctx, st.gadget.recipe.id, 0, 0, 30);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 0.5 + Math.sin(sim.time * 4) * 0.25;
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 2;
    ellipse(ctx, bench.x, bench.y + bench.h / 2 + 4, bench.w / 2 + 4, 6);
    ctx.stroke();
    ctx.restore();
  }
}

/** Dropped parts on the floor, glowing so nobody misses them. */
function drawItems(ctx: CanvasRenderingContext2D, sim: Sim, t: number): void {
  for (const it of sim.items) {
    ctx.save();
    ctx.globalAlpha = 0.45 + Math.sin(t * 5 + it.id) * 0.2;
    ctx.strokeStyle = P.caution;
    ctx.lineWidth = 2;
    ellipse(ctx, it.x, it.y + 4, 14, 6);
    ctx.stroke();
    ctx.restore();
    drawPartIcon(ctx, it.part, it.x, it.y, 18);
  }
}

/** Finished gadgets gliding toward the compactor. */
function drawBeltItems(ctx: CanvasRenderingContext2D, sim: Sim, t: number): void {
  for (const it of sim.beltItems) {
    const bob = Math.sin(t * 6 + it.id) * 1.2;
    ctx.fillStyle = P.shadow;
    ellipse(ctx, it.x + 2, it.y + 8, 12, 4);
    ctx.fill();
    ctx.save();
    ctx.shadowColor = '#ffd76a';
    ctx.shadowBlur = 10;
    drawGadgetGlyph(ctx, it.recipe.id, it.x, it.y - 4 + bob, 24);
    ctx.restore();
  }
}

/* ---------- monitor wall ---------- */

function drawMonitorWall(ctx: CanvasRenderingContext2D, sim: Sim, t: number): void {
  const L = sim.layout;
  const mh = L.monitorH;
  ctx.fillStyle = P.monitor;
  ctx.fillRect(0, 0, L.w, mh);
  ctx.fillStyle = P.monitorEdge;
  ctx.fillRect(0, mh - 4, L.w, 4);

  if (L.preset === 'landscape') {
    drawScreen(ctx, 40, 12, 240, 50, () => {
      text(ctx, 'SCORE', 160, 24, 9, P.textDim, 700);
      text(ctx, `${sim.score}`, 160, 40, 18, P.caution, 800);
      text(
        ctx,
        sim.streak > 0 ? `streak ×${Math.min(3, 1 + sim.streak * 0.1).toFixed(1)}` : 'no streak yet',
        250,
        52,
        8,
        P.textDim,
        600,
        'right',
      );
    });
    drawScreen(ctx, 360, 10, 240, 54, () => drawGru(ctx, 480, 37, 1, t, sim));
    drawScreen(ctx, 660, 12, 140, 50, () => {
      text(ctx, "GRU'S PATIENCE", 730, 24, 8.5, P.textDim, 700);
      for (let i = 0; i < 3; i++) drawHeart(ctx, 700 + i * 30, 42, 8, i < sim.hearts);
    });
  } else {
    drawScreen(ctx, 24, 14, 150, 56, () => {
      text(ctx, 'SCORE', 99, 24, 9, P.textDim, 700);
      text(ctx, `${sim.score}`, 99, 40, 15, P.caution, 800);
      for (let i = 0; i < 3; i++) drawHeart(ctx, 81 + i * 18, 58, 5.5, i < sim.hearts);
    });
    drawScreen(ctx, 190, 12, 290, 60, () => drawGru(ctx, 300, 42, 1.05, t, sim));
  }

  // Security cameras with blinking LEDs.
  const cams = L.preset === 'landscape' ? [330, 630, 930] : [170, 500];
  for (let i = 0; i < cams.length; i++) {
    const cx = cams[i]!;
    ctx.fillStyle = P.steelDark;
    rr(ctx, cx - 7, 4, 14, 8, 3);
    ctx.fill();
    ctx.fillStyle = '#14181f';
    ellipse(ctx, cx, 13, 5, 4);
    ctx.fill();
    ctx.fillStyle = Math.sin(t * 2.2 + i * 2) > 0 ? P.danger : '#5a2224';
    ellipse(ctx, cx + 3, 10, 1.6, 1.6);
    ctx.fill();
  }
}

function drawScreen(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  inner: () => void,
): void {
  if (w <= 0 || h <= 0) return;
  ctx.fillStyle = P.screen;
  rr(ctx, x, y, w, h, 5);
  ctx.fill();
  ctx.strokeStyle = P.screenGlow;
  ctx.lineWidth = 2;
  rr(ctx, x, y, w, h, 5);
  ctx.stroke();
  // Scanline sheen.
  ctx.save();
  ctx.globalAlpha = 0.06;
  ctx.fillStyle = '#9fc3ff';
  for (let sy = y + 3; sy < y + h - 2; sy += 4) ctx.fillRect(x + 2, sy, w - 4, 1.4);
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  inner();
  ctx.restore();
}

function drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, lit: boolean): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, r * 0.7);
  ctx.bezierCurveTo(-r * 1.3, -r * 0.3, -r * 0.5, -r, 0, -r * 0.35);
  ctx.bezierCurveTo(r * 0.5, -r, r * 1.3, -r * 0.3, 0, r * 0.7);
  ctx.closePath();
  ctx.fillStyle = lit ? P.danger : '#3a4150';
  ctx.fill();
  if (lit) {
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

/** Gru on the big screen: bald head, long pointed nose, mood brows. */
function drawGru(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  t: number,
  sim: Sim,
): void {
  const flash = sim.gruFlashT > 0;
  const angry = flash || sim.hearts <= 1;
  const warn = !angry && sim.hearts === 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  const bob = Math.sin(t * 1.3) * 1.2;
  // Mood tint over the whole screen.
  if (angry) {
    ctx.fillStyle = 'rgba(229,72,77,0.12)';
    ctx.fillRect(-70, -45, 140, 90);
  } else if (warn) {
    ctx.fillStyle = 'rgba(245,165,36,0.08)';
    ctx.fillRect(-70, -45, 140, 90);
  }
  // Steam puffs when furious.
  if (angry) {
    ctx.fillStyle = `rgba(232,237,245,${0.35 + Math.sin(t * 7) * 0.2})`;
    ellipse(ctx, -26, -16 + bob, 4.5, 3.5);
    ctx.fill();
    ellipse(ctx, 26, -16 + bob, 4.5, 3.5);
    ctx.fill();
  }
  // Shoulders / coat.
  ctx.fillStyle = '#3a4356';
  ctx.beginPath();
  ctx.moveTo(-34, 30);
  ctx.quadraticCurveTo(0, 12 + bob, 34, 30);
  ctx.lineTo(34, 34);
  ctx.lineTo(-34, 34);
  ctx.closePath();
  ctx.fill();
  // Head.
  ctx.fillStyle = '#e8b888';
  ellipse(ctx, 0, -2 + bob, 17, 20);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,80,50,0.5)';
  ctx.lineWidth = 1.2;
  ellipse(ctx, 0, -2 + bob, 17, 20);
  ctx.stroke();
  // Eyes.
  ctx.fillStyle = '#fff';
  ellipse(ctx, -6, -8 + bob, 3.6, 4.2);
  ctx.fill();
  ellipse(ctx, 6, -8 + bob, 3.6, 4.2);
  ctx.fill();
  ctx.fillStyle = '#23262c';
  ellipse(ctx, -6, -7 + bob, 1.7, 2.1);
  ctx.fill();
  ellipse(ctx, 6, -7 + bob, 1.7, 2.1);
  ctx.fill();
  // Brows (mood).
  ctx.strokeStyle = '#4a3826';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  if (angry) {
    ctx.moveTo(-10, -11.5 + bob);
    ctx.lineTo(-2.5, -17 + bob);
    ctx.moveTo(10, -11.5 + bob);
    ctx.lineTo(2.5, -17 + bob);
  } else if (warn) {
    ctx.moveTo(-10, -14 + bob);
    ctx.lineTo(-2.5, -16.5 + bob);
    ctx.moveTo(10, -14 + bob);
    ctx.lineTo(2.5, -16.5 + bob);
  } else {
    ctx.moveTo(-10, -14 + bob);
    ctx.lineTo(-2.5, -13 + bob);
    ctx.moveTo(10, -14 + bob);
    ctx.lineTo(2.5, -13 + bob);
  }
  ctx.stroke();
  // The nose: long, pointed, downhill.
  ctx.fillStyle = '#dba773';
  ctx.beginPath();
  ctx.moveTo(-3, -4 + bob);
  ctx.quadraticCurveTo(0, 2 + bob, 0, 10 + bob);
  ctx.quadraticCurveTo(0, 2 + bob, 3, -4 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,80,50,0.55)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Mouth: flat, grumpy — or open, when it's really bad.
  ctx.beginPath();
  if (angry) {
    ctx.fillStyle = '#5b3a2e';
    ellipse(ctx, 0, 15.5 + bob, 4.5, 3.6);
    ctx.fill();
  } else {
    const spread = warn ? 7 : 5;
    ctx.moveTo(-spread, 15 + bob);
    ctx.quadraticCurveTo(0, (warn ? 12.4 : 13.4) + bob, spread, 15 + bob);
    ctx.stroke();
  }
  ctx.restore();
}

/* ---------- minions ---------- */

function drawMinion(ctx: CanvasRenderingContext2D, sim: Sim, m: Minion, t: number): void {
  const d = m.def;
  ctx.save();
  ctx.translate(m.x, m.y);

  // Shadow.
  if (m.phase !== 'pressed') {
    ctx.fillStyle = P.shadow;
    ellipse(ctx, 0, 7 * d.scale, 15 * d.scale, 6 * d.scale);
    ctx.fill();
  }

  // Selection ring.
  if (m.selected) {
    ctx.strokeStyle = P.plumbob;
    ctx.globalAlpha = 0.5 + Math.sin(t * 5) * 0.25;
    ctx.lineWidth = 2.4;
    ellipse(ctx, 0, 8 * d.scale, 18 * d.scale, 7.5 * d.scale);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  ctx.save();
  ctx.rotate(m.facing + Math.PI / 2);
  if (m.phase === 'stuck') ctx.rotate(Math.sin(t * 18) * 0.06);

  // Phase transforms.
  let sx = 1;
  let sy = 1;
  let bobY = 0;
  if (m.phase === 'walk') {
    bobY = Math.abs(Math.sin(m.walkT * 11)) * 1.6;
    sy = 1 + Math.sin(m.walkT * 22) * 0.03;
    sx = 1 - Math.sin(m.walkT * 22) * 0.02;
  } else if (m.phase === 'sit') {
    bobY = Math.sin(t * 1.6 + m.seed) * 0.8;
    sy = 0.94;
    sx = 1.04;
  } else if (m.phase === 'stand') {
    bobY = Math.sin(t * 2 + m.seed) * 0.7;
  } else if (m.phase === 'pressed') {
    const k = 1 - Math.max(0, Math.min(1, m.pressT / 0.55));
    sx = 1 + k * 0.35;
    sy = 1 - k * 0.55;
  } else if (m.phase === 'reinstate') {
    const k = 1 - Math.max(0, Math.min(1, m.pressT / 0.45));
    const pop = k < 1 ? 0.25 + 0.75 * (1 - Math.pow(1 - k, 3)) : 1;
    sx = pop;
    sy = pop;
  }
  ctx.translate(0, -bobY);
  if (m.lungeT > 0) {
    ctx.translate(0, -Math.sin(((0.35 - m.lungeT) / 0.35) * Math.PI) * 4);
  }
  ctx.scale(d.scale * sx, d.scale * sy);

  const walking = m.phase === 'walk';
  const swing = walking ? Math.sin(m.walkT * 11) : 0;

  // Boots.
  ctx.fillStyle = P.boot;
  rr(ctx, -8.5, 13 + swing * 2.5, 6.5, 8, 2.5);
  ctx.fill();
  rr(ctx, 2, 13 - swing * 2.5, 6.5, 8, 2.5);
  ctx.fill();

  // Body pill.
  ctx.fillStyle = P.minion;
  rr(ctx, -13, -19, 26, 37, 12);
  ctx.fill();
  ctx.strokeStyle = P.minionLine;
  ctx.lineWidth = 1.8;
  rr(ctx, -13, -19, 26, 37, 12);
  ctx.stroke();
  // Shade on the trailing side.
  ctx.save();
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = P.minionShade;
  ctx.beginPath();
  ctx.moveTo(6, -18);
  ctx.quadraticCurveTo(13.4, -8, 12.6, 6);
  ctx.quadraticCurveTo(12, 14, 6, 17.4);
  ctx.lineTo(9, 17.4);
  ctx.quadraticCurveTo(13, 10, 13, 0);
  ctx.quadraticCurveTo(13, -12, 9, -18.4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Overalls: bib + straps + buttons + G emblem.
  ctx.fillStyle = P.denim;
  ctx.beginPath();
  ctx.moveTo(-13, 4);
  ctx.lineTo(13, 4);
  ctx.lineTo(13, 10);
  ctx.quadraticCurveTo(13, 18, 6, 18);
  ctx.lineTo(-6, 18);
  ctx.quadraticCurveTo(-13, 18, -13, 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-9.5, -7, 3.4, 12);
  ctx.fillRect(6.1, -7, 3.4, 12);
  ctx.fillStyle = P.minion;
  ellipse(ctx, -7.8, -6, 1.5, 1.5);
  ctx.fill();
  ellipse(ctx, 7.8, -6, 1.5, 1.5);
  ctx.fill();
  ctx.fillStyle = '#e8edf5';
  ellipse(ctx, 0, 10, 4.8, 4.8);
  ctx.fill();
  text(ctx, 'G', 0, 10.6, 7, P.denimDark, 800);

  // Goggles.
  const stunned = m.phase === 'stunned';
  ctx.save();
  if (stunned) ctx.rotate(0.22);
  ctx.fillStyle = P.steel;
  rr(ctx, -14.5, -15.5, 29, 10, 4.5);
  ctx.fill();
  ctx.strokeStyle = P.steelDark;
  ctx.lineWidth = 1.4;
  rr(ctx, -14.5, -15.5, 29, 10, 4.5);
  ctx.stroke();
  // Side straps.
  ctx.fillStyle = P.steelDark;
  ctx.fillRect(-16.5, -12.5, 3, 4.5);
  ctx.fillRect(13.5, -12.5, 3, 4.5);
  const lensXs = d.eyes === 1 ? [0] : [-6.4, 6.4];
  for (let i = 0; i < lensXs.length; i++) {
    const lx = lensXs[i]!;
    ctx.fillStyle = P.goggleGlass;
    ellipse(ctx, lx, -10.5, 5.2, 5.2);
    ctx.fill();
    ctx.strokeStyle = P.steelDark;
    ctx.lineWidth = 1.5;
    ellipse(ctx, lx, -10.5, 5.2, 5.2);
    ctx.stroke();
    if (stunned) {
      // Dizzy spiral.
      ctx.strokeStyle = '#23262c';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 4; a += 0.3) {
        const rr2 = 0.5 + a * 0.85;
        const px = lx + Math.cos(a + t * 3) * rr2 * 0.55;
        const py = -10.5 + Math.sin(a + t * 3) * rr2 * 0.55;
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    } else {
      const pupilCol =
        d.pupils !== undefined ? d.pupils[i === 0 ? 0 : 1]! : '#23262c';
      ctx.fillStyle = pupilCol;
      ellipse(ctx, lx, -11.4, 1.9, 2.2);
      ctx.fill();
      // Glint.
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(lx - 1.6, -12.4, 2.4, Math.PI * 0.9, Math.PI * 1.5);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Hair.
  ctx.fillStyle = '#2b2b2b';
  ctx.strokeStyle = '#2b2b2b';
  ctx.lineWidth = 1.6;
  switch (d.hair) {
    case 'combed': {
      ctx.beginPath();
      ctx.moveTo(-5, -19);
      ctx.quadraticCurveTo(-2, -27, 7, -25.5);
      ctx.quadraticCurveTo(2, -24, 1, -19.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = P.steel;
      ctx.fillRect(3.4, -25.6, 4.4, 2.2);
      break;
    }
    case 'side': {
      ctx.beginPath();
      ctx.moveTo(-9, -18.5);
      ctx.quadraticCurveTo(-4, -24.5, 6, -23);
      ctx.quadraticCurveTo(11, -22, 12.4, -17.6);
      ctx.quadraticCurveTo(6, -20.5, -2, -19);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'tuft': {
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 2.4, -19);
        ctx.quadraticCurveTo(i * 3.2, -23.5, i * 4.4, -24.5);
        ctx.stroke();
      }
      // Bald shine.
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(-6, -16.5, 4.4, Math.PI * 1.05, Math.PI * 1.5);
      ctx.stroke();
      break;
    }
    case 'buzz': {
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#4a4a4a';
      ctx.beginPath();
      ctx.arc(0, -14, 11.5, Math.PI * 1.15, Math.PI * 1.85);
      ctx.lineTo(0, -19);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      break;
    }
  }

  // Soot after an accident.
  if (m.sootT > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, m.sootT / 2) * 0.4;
    ctx.fillStyle = '#1c1f25';
    ellipse(ctx, -5, -2, 6, 4);
    ctx.fill();
    ellipse(ctx, 6, 8, 5, 3.4);
    ctx.fill();
    ctx.restore();
  }

  // Gloves.
  ctx.fillStyle = P.glove;
  const gy =
    m.phase === 'sit'
      ? 8
      : m.phase === 'stand'
        ? 6
        : m.phase === 'stuck'
          ? Math.sin(t * 14) * 5
          : swing * 4;
  if (m.carryingPart !== null || m.carryingGadget !== null || m.phase === 'pickGadget') {
    ellipse(ctx, -7, -17, 4.2, 4.2);
    ctx.fill();
    ellipse(ctx, 7, -17, 4.2, 4.2);
    ctx.fill();
  } else {
    ellipse(ctx, -15, gy, 4.2, 4.2);
    ctx.fill();
    ellipse(ctx, 15, -gy, 4.2, 4.2);
    ctx.fill();
  }

  // Carried part / gadget.
  if (m.carryingPart !== null) {
    drawPartIcon(ctx, m.carryingPart, 0, -22, 15);
  } else if (m.carryingGadget !== null) {
    drawGadgetGlyph(ctx, m.carryingGadget.recipe.id, 0, -24, 16);
  }

  ctx.restore(); // rotation/scale

  // Stun stars.
  if (stunnedPhase(m)) {
    ctx.fillStyle = P.caution;
    for (let i = 0; i < 3; i++) {
      const a = t * 4 + (i * Math.PI * 2) / 3;
      const px = Math.cos(a) * 12;
      const py = -26 * d.scale + Math.sin(a) * 4;
      star(ctx, px, py, 3.2);
    }
  }

  // Scuffle stars mid-lunge.
  if (m.lungeT > 0) {
    ctx.fillStyle = P.caution;
    for (let i = 0; i < 3; i++) {
      const a = t * 9 + (i * Math.PI * 2) / 3;
      star(ctx, Math.cos(a) * 14, -30 * d.scale + Math.sin(a) * 5, 2.6);
    }
  }

  // Name.
  if (!m.selected) {
    outlinedText(ctx, d.name, 0, -30 * d.scale, 9, P.text, 'rgba(15,20,30,0.75)', 700);
  }
  if (m.phase === 'stuck') {
    outlinedText(ctx, '!', 0, -40 * d.scale, 15, P.danger, 'rgba(15,20,30,0.8)', 800);
  }

  // Babble bubble.
  if (m.babbleT > 0) {
    const bx = m.selected ? 26 : 0;
    const by = -40 * d.scale;
    ctx.fillStyle = 'rgba(250,252,255,0.95)';
    const w = Math.max(34, m.babbleText.length * 5.4 + 12);
    rr(ctx, bx - w / 2, by - 9, w, 16, 7);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(bx - 4, by + 6);
    ctx.lineTo(bx + 2, by + 6);
    ctx.lineTo(bx - 3, by + 11);
    ctx.closePath();
    ctx.fill();
    text(ctx, m.babbleText, bx, by - 0.5, 8.5, '#23262c', 700);
  }

  // Plumbob — the Sims nod.
  if (m.selected) {
    const py = -40 * d.scale + Math.sin(t * 3.2) * 3;
    ctx.save();
    ctx.shadowColor = P.plumbob;
    ctx.shadowBlur = 10;
    ctx.fillStyle = P.plumbob;
    ctx.beginPath();
    ctx.moveTo(0, py - 8);
    ctx.lineTo(5.5, py);
    ctx.lineTo(0, py + 8);
    ctx.lineTo(-5.5, py);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.moveTo(0, py - 6);
    ctx.lineTo(3, py - 1);
    ctx.lineTo(0, py + 1);
    ctx.lineTo(-3, py - 1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

function stunnedPhase(m: Minion): boolean {
  return m.phase === 'stunned';
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const rr2 = i % 2 === 0 ? r : r * 0.45;
    const px = x + Math.cos(a) * rr2;
    const py = y + Math.sin(a) * rr2;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

/* ---------- effects ---------- */

function drawEffects(ctx: CanvasRenderingContext2D, sim: Sim): void {
  for (const p of sim.poofs) {
    const k = p.t / p.life;
    ctx.save();
    ctx.globalAlpha = (1 - k) * 0.8;
    ctx.fillStyle = P.poof;
    const r = p.r * (0.4 + k * 1.3);
    ellipse(ctx, p.x, p.y, r, r * 0.7);
    ctx.fill();
    ctx.globalAlpha = (1 - k) * 0.5;
    ellipse(ctx, p.x - r * 0.6, p.y - r * 0.3, r * 0.5, r * 0.4);
    ctx.fill();
    ellipse(ctx, p.x + r * 0.6, p.y - r * 0.2, r * 0.45, r * 0.38);
    ctx.fill();
    ctx.restore();
  }
  for (const s of sim.sparks) {
    const k = s.t / s.life;
    ctx.save();
    ctx.globalAlpha = 1 - k;
    ctx.fillStyle = s.color;
    ctx.fillRect(s.x - 1.4, s.y - 1.4, 2.8, 2.8);
    ctx.restore();
  }
  for (const f of sim.floaters) {
    const k = f.t / f.life;
    ctx.save();
    ctx.globalAlpha = 1 - k * k;
    outlinedText(ctx, f.text, f.x, f.y - k * 26, 12, f.color, 'rgba(15,20,30,0.8)', 800);
    ctx.restore();
  }
}