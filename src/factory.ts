// Factory floor layout: stations, belt, dock, grid — for landscape and portrait worlds.

import { CELL, MINION_RADIUS, WORLD, dockSpots } from './constants';
import type { BoxSpot, Bench, Layout, PartId, Rect, Vec } from './types';

const PART_ORDER: PartId[] = [
  'lens',
  'coil',
  'battery',
  'tank',
  'nozzle',
  'fin',
  'vial',
  'gear',
];

const BOX = 52;
const SLOT_GAP = 44;

function boxAt(
  id: number,
  partId: PartId,
  x: number,
  y: number,
  fx: number,
  fy: number,
  slots?: Vec[],
): BoxSpot {
  const def: Vec[] =
    slots ??
    (() => {
      const out: Vec[] = [];
      for (let i = 0; i < 3; i++) {
        out.push({ x: x + fx * (BOX / 2 + SLOT_GAP + i * 30), y: y + fy * (BOX / 2 + SLOT_GAP + i * 30) });
      }
      return out;
    })();
  return { id, partId, x, y, fx, fy, slots: def, reservedBy: null, queue: [] };
}

/** Queue slots for wall-hugging boxes that face along a wall: a row beside the crate. */
function rowSlots(x: number, y: number): Vec[] {
  return [
    { x, y },
    { x: x - 34, y },
    { x: x + 34, y },
  ];
}

function buildLandscape(): Layout {
  const w = WORLD.landscape.w;
  const h = WORLD.landscape.h;
  const wallInset = 14;
  const monitorH = 74;
  const floor: Rect = { x: wallInset, y: monitorH, w: w - wallInset * 2, h: h - monitorH - wallInset };

  const boxes: BoxSpot[] = [
    boxAt(0, PART_ORDER[0]!, 52, 150, 1, 0),
    boxAt(1, PART_ORDER[1]!, 52, 270, 1, 0),
    boxAt(2, PART_ORDER[2]!, 52, 390, 1, 0),
    boxAt(3, PART_ORDER[3]!, 908, 150, -1, 0),
    boxAt(4, PART_ORDER[4]!, 908, 270, -1, 0),
    boxAt(5, PART_ORDER[5]!, 908, 390, -1, 0),
    boxAt(6, PART_ORDER[6]!, 340, 524, 0, -1, rowSlots(340, 570)),
    boxAt(7, PART_ORDER[7]!, 620, 524, 0, -1, rowSlots(620, 570)),
  ];

  const benches: Bench[] = [
    { id: 0, x: 350, y: 330, w: 88, h: 56 },
    { id: 1, x: 610, y: 330, w: 88, h: 56 },
  ];

  const belt = {
    band: { x: wallInset, y: 440, w: 820 - wallInset, h: 48 },
    dx: 1,
    dy: 0,
    speed: 40,
    press: { x: 820, y: 426, w: 84, h: 76 },
    pressMouth: 826,
    horizontal: true,
  };

  const dock = {
    zone: { x: 30, y: 420, w: 214, h: 162 },
    spots: dockSpots('landscape'),
  };

  const obstacles: Rect[] = [
    { x: 0, y: 0, w: w, h: monitorH }, // monitor wall
    ...boxes.map((b) => ({ x: b.x - BOX / 2, y: b.y - BOX / 2, w: BOX, h: BOX })),
    ...benches.map((b) => ({ x: b.x - b.w / 2, y: b.y - b.h / 2, w: b.w, h: b.h })),
    belt.press,
  ];

  const grid = makeGrid(w, h, floor, obstacles);
  return {
    w,
    h,
    preset: 'landscape',
    wallInset,
    monitorH,
    floor,
    boxes,
    benches,
    belt,
    dock,
    obstacles,
    grid,
  };
}

function buildPortrait(): Layout {
  const w = WORLD.portrait.w;
  const h = WORLD.portrait.h;
  const wallInset = 14;
  const monitorH = 84;
  const floor: Rect = { x: wallInset, y: monitorH, w: w - wallInset * 2, h: h - monitorH - wallInset };

  const boxes: BoxSpot[] = [
    boxAt(0, PART_ORDER[0]!, 52, 160, 1, 0),
    boxAt(1, PART_ORDER[1]!, 52, 280, 1, 0),
    boxAt(2, PART_ORDER[2]!, 52, 400, 1, 0),
    boxAt(3, PART_ORDER[3]!, 588, 160, -1, 0),
    boxAt(4, PART_ORDER[4]!, 588, 280, -1, 0),
    boxAt(5, PART_ORDER[5]!, 588, 400, -1, 0),
    boxAt(6, PART_ORDER[6]!, 320, 880, 0, -1, rowSlots(320, 932)),
    boxAt(7, PART_ORDER[7]!, 460, 880, 0, -1, rowSlots(460, 932)),
  ];

  const benches: Bench[] = [
    { id: 0, x: 240, y: 470, w: 84, h: 52 },
    { id: 1, x: 400, y: 470, w: 84, h: 52 },
  ];

  const belt = {
    band: { x: wallInset, y: 620, w: 500 - wallInset, h: 48 },
    dx: 1,
    dy: 0,
    speed: 40,
    press: { x: 500, y: 606, w: 78, h: 76 },
    pressMouth: 506,
    horizontal: true,
  };

  const dock = {
    zone: { x: 30, y: 600, w: 214, h: 340 },
    spots: dockSpots('portrait'),
  };

  const obstacles: Rect[] = [
    { x: 0, y: 0, w: w, h: monitorH },
    ...boxes.map((b) => ({ x: b.x - BOX / 2, y: b.y - BOX / 2, w: BOX, h: BOX })),
    ...benches.map((b) => ({ x: b.x - b.w / 2, y: b.y - b.h / 2, w: b.w, h: b.h })),
    belt.press,
  ];

  const grid = makeGrid(w, h, floor, obstacles);
  return {
    w,
    h,
    preset: 'portrait',
    wallInset,
    monitorH,
    floor,
    boxes,
    benches,
    belt,
    dock,
    obstacles,
    grid,
  };
}

function makeGrid(w: number, h: number, floor: Rect, obstacles: Rect[]) {
  const cols = Math.ceil(w / CELL);
  const rows = Math.ceil(h / CELL);
  const blocked = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * CELL + CELL / 2;
      const y = r * CELL + CELL / 2;
      let b = 1;
      if (
        x >= floor.x &&
        x <= floor.x + floor.w &&
        y >= floor.y &&
        y <= floor.y + floor.h
      ) {
        b = 0;
        for (const o of obstacles) {
          const ex = { x: o.x - MINION_RADIUS, y: o.y - MINION_RADIUS, w: o.w + MINION_RADIUS * 2, h: o.h + MINION_RADIUS * 2 };
          if (x >= ex.x && x <= ex.x + ex.w && y >= ex.y && y <= ex.y + ex.h) {
            b = 1;
            break;
          }
        }
      }
      blocked[r * cols + c] = b;
    }
  }
  return { cell: CELL, cols, rows, blocked };
}

export function buildLayout(preset: 'landscape' | 'portrait'): Layout {
  return preset === 'landscape' ? buildLandscape() : buildPortrait();
}

export function pickPreset(cssW: number, cssH: number): 'landscape' | 'portrait' {
  return cssW / Math.max(1, cssH) >= WORLD.switchAspect ? 'landscape' : 'portrait';
}

export function cellCenter(grid: Layout['grid'], c: number, r: number): Vec {
  return { x: c * grid.cell + grid.cell / 2, y: r * grid.cell + grid.cell / 2 };
}

export function worldToCell(grid: Layout['grid'], x: number, y: number): { c: number; r: number } {
  return {
    c: Math.max(0, Math.min(grid.cols - 1, Math.floor(x / grid.cell))),
    r: Math.max(0, Math.min(grid.rows - 1, Math.floor(y / grid.cell))),
  };
}

export function isBlocked(grid: Layout['grid'], c: number, r: number): boolean {
  if (c < 0 || r < 0 || c >= grid.cols || r >= grid.rows) return true;
  return grid.blocked[r * grid.cols + c] === 1;
}

export function isWalkablePoint(layout: Layout, x: number, y: number): boolean {
  const { c, r } = worldToCell(layout.grid, x, y);
  return !isBlocked(layout.grid, c, r);
}

export function nearestWalkable(layout: Layout, x: number, y: number, maxR = 12): Vec | null {
  const { c: c0, r: r0 } = worldToCell(layout.grid, x, y);
  if (!isBlocked(layout.grid, c0, r0)) return { x, y };
  for (let rad = 1; rad <= maxR; rad++) {
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
        const c = c0 + dc;
        const r = r0 + dr;
        if (!isBlocked(layout.grid, c, r)) return cellCenter(layout.grid, c, r);
      }
    }
  }
  return null;
}

export function pointInRect(x: number, y: number, r: Rect, pad = 0): boolean {
  return x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;
}

export function onBelt(layout: Layout, x: number, y: number, pad = 0): boolean {
  return pointInRect(x, y, layout.belt.band, pad);
}

/** Where a finished gadget from bench `benchId` gets placed onto the belt. */
export function beltDropPoint(layout: Layout, benchId: number): Vec {
  const bench = layout.benches.find((b) => b.id === benchId);
  const band = layout.belt.band;
  const x = bench === undefined ? band.x + band.w / 2 : Math.min(Math.max(bench.x, band.x + 24), band.x + band.w - 24);
  return { x, y: band.y + band.h / 2 };
}