// Grid A* (8-directional, no corner cutting) + string-pulled smoothing + wander picks.

import { MILL_RADIUS, MILL_SAFE_BIAS } from './constants';
import { cellCenter, isBlocked, isWalkablePoint, onBelt, worldToCell } from './factory';
import type { Layout, Vec } from './types';

interface Node {
  c: number;
  r: number;
  g: number;
  f: number;
  parent: Node | null;
}

const DIRS: [number, number, number][] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

function heuristic(c: number, r: number, gc: number, gr: number): number {
  const dx = Math.abs(c - gc);
  const dy = Math.abs(r - gr);
  return (dx + dy) + (Math.SQRT2 - 2) * Math.min(dx, dy);
}

/** Diagonal allowed only if both orthogonal neighbours are open (no corner cutting). */
function stepAllowed(layout: Layout, from: { c: number; r: number }, dc: number, dr: number): boolean {
  const nc = from.c + dc;
  const nr = from.r + dr;
  if (isBlocked(layout.grid, nc, nr)) return false;
  if (dc !== 0 && dr !== 0) {
    if (isBlocked(layout.grid, from.c + dc, from.r)) return false;
    if (isBlocked(layout.grid, from.c, from.r + dr)) return false;
  }
  return true;
}

export function findPath(layout: Layout, from: Vec, to: Vec): Vec[] | null {
  const grid = layout.grid;
  const start = worldToCell(grid, from.x, from.y);
  const goal = worldToCell(grid, to.x, to.y);
  if (isBlocked(grid, goal.c, goal.r)) return null;
  if (start.c === goal.c && start.r === goal.r) return [to];

  const open: Node[] = [];
  const closed = new Uint8Array(grid.cols * grid.rows);
  const bestG = new Float32Array(grid.cols * grid.rows).fill(Infinity);
  const startNode: Node = { c: start.c, r: start.r, g: 0, f: heuristic(start.c, start.r, goal.c, goal.r), parent: null };
  open.push(startNode);
  bestG[start.r * grid.cols + start.c] = 0;

  let found: Node | null = null;
  while (open.length > 0) {
    // Linear min-extraction: the grid is small (≤ ~1.5k cells) and paths run on taps.
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i]!.f < open[bi]!.f) bi = i;
    const cur = open.splice(bi, 1)[0]!;
    const idx = cur.r * grid.cols + cur.c;
    if (closed[idx]) continue;
    closed[idx] = 1;
    if (cur.c === goal.c && cur.r === goal.r) {
      found = cur;
      break;
    }
    for (const [dc, dr, cost] of DIRS) {
      if (!stepAllowed(layout, cur, dc, dr)) continue;
      const nc = cur.c + dc;
      const nr = cur.r + dr;
      const nIdx = nr * grid.cols + nc;
      if (closed[nIdx]) continue;
      const g = cur.g + cost;
      if (g >= bestG[nIdx]!) continue;
      bestG[nIdx] = g;
      open.push({ c: nc, r: nr, g, f: g + heuristic(nc, nr, goal.c, goal.r), parent: cur });
    }
  }

  if (found === null) return null;
  const cells: Vec[] = [];
  let n: Node | null = found;
  while (n !== null) {
    cells.push(cellCenter(grid, n.c, n.r));
    n = n.parent;
  }
  cells.reverse();
  cells[cells.length - 1] = { ...to };
  return smooth(layout, [from, ...cells.slice(1, -1), { ...to }]);
}

function lineClear(layout: Layout, a: Vec, b: Vec): boolean {
  const dist = Math.hypot(b.x - a.x, b.y - a.y);
  const steps = Math.max(1, Math.ceil(dist / 6));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    if (!isWalkablePoint(layout, x, y)) return false;
  }
  return true;
}

/** String-pulling: drop waypoints we can walk straight past. */
function smooth(layout: Layout, pts: Vec[]): Vec[] {
  if (pts.length <= 2) return pts;
  const out: Vec[] = [pts[0]!];
  let i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    for (; j > i + 1; j--) {
      if (lineClear(layout, pts[i]!, pts[j]!)) break;
    }
    out.push(pts[j]!);
    i = j;
  }
  return out;
}

/** Random walkable point near `from`; with prob `bias`, off the belt. */
export function wanderTarget(layout: Layout, from: Vec, rnd: () => number, bias = MILL_SAFE_BIAS): Vec | null {
  for (let attempt = 0; attempt < 14; attempt++) {
    const ang = rnd() * Math.PI * 2;
    const rad = 24 + rnd() * (MILL_RADIUS - 24);
    const x = from.x + Math.cos(ang) * rad;
    const y = from.y + Math.sin(ang) * rad;
    if (!isWalkablePoint(layout, x, y)) continue;
    const safe = !onBelt(layout, x, y, 6);
    if (attempt < 10 && safe !== (rnd() < bias)) continue;
    return { x, y };
  }
  return null;
}

/** Nearest walkable point to (x,y), searching outward in rings. */
export function nearestFree(layout: Layout, x: number, y: number): Vec | null {
  const grid = layout.grid;
  const { c: c0, r: r0 } = worldToCell(grid, x, y);
  if (!isBlocked(grid, c0, r0)) return { x, y };
  for (let rad = 1; rad <= 20; rad++) {
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
        if (!isBlocked(grid, c0 + dc, r0 + dr)) return cellCenter(grid, c0 + dc, r0 + dr);
      }
    }
  }
  return null;
}