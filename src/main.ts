// Minion Shift — bootstrap, fixed-step loop, pointer routing, debug hooks.

import { buildLayout, pickPreset, pointInRect } from './factory';
import { commandWalk, createMinions, isSelectable, nearestIdle, pushToast, updateMinion } from './minions';
import { findPath } from './path';
import { drawFrame, drawToasts } from './render';
import type { Layout, Minion, Sim, View } from './types';
import './style.css';

const app = document.querySelector<HTMLElement>('#app');
if (app === null) throw new Error('Missing #app in index.html');

const canvas = document.createElement('canvas');
canvas.id = 'game';
app.appendChild(canvas);
const ctx0 = canvas.getContext('2d');
if (ctx0 === null) throw new Error('Canvas 2D unavailable');
// TS7 does not carry const narrowing into closures (the rAF body below).
const ctx: CanvasRenderingContext2D = ctx0;

const view: View = { scale: 1, offsetX: 0, offsetY: 0, cssW: 1, cssH: 1, dpr: 1 };

function makeSim(layout: Layout): Sim {
  return {
    phase: 'play',
    time: 0,
    layout,
    minions: createMinions(layout),
    selected: null,
    toasts: [],
    nextToastId: 1,
    beltT: 0,
    floaters: [],
    poofs: [],
    sparks: [],
  };
}

const initialPreset = pickPreset(window.innerWidth, window.innerHeight);
const sim: Sim = makeSim(buildLayout(initialPreset));

function resize(): void {
  const cssW = Math.max(1, canvas.clientWidth);
  const cssH = Math.max(1, canvas.clientHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  view.cssW = cssW;
  view.cssH = cssH;
  view.dpr = dpr;
  const preset = pickPreset(cssW, cssH);
  if (preset !== sim.layout.preset) {
    const layout = buildLayout(preset);
    sim.layout = layout;
    // Re-tool the factory: every minion snaps back to the break room.
    for (let i = 0; i < sim.minions.length; i++) {
      const m = sim.minions[i]!;
      const spot = layout.dock.spots[i % layout.dock.spots.length]!;
      m.x = spot.x;
      m.y = spot.y;
      m.anchor = { ...spot };
      m.homeSpot = { ...spot };
      m.phase = 'idle';
      m.path = [];
      m.command = null;
      m.selected = false;
      m.boxId = null;
    }
    for (const b of layout.boxes) {
      b.reservedBy = null;
      b.queue = [];
    }
    sim.selected = null;
    pushToast(sim, 'Factory re-tooled for the new shift angle!');
  }
  view.scale = Math.min(cssW / sim.layout.w, cssH / sim.layout.h);
  view.offsetX = (cssW - sim.layout.w * view.scale) / 2;
  view.offsetY = (cssH - sim.layout.h * view.scale) / 2;
}

const ro = new ResizeObserver(() => resize());
ro.observe(canvas);
window.addEventListener('resize', resize);
resize();

/* ---------- simulation step ---------- */

function updateSim(dt: number): void {
  sim.time += dt;
  sim.beltT += dt;
  for (const m of sim.minions) updateMinion(sim, m, dt);

  // Soft separation: milling minions must not stack into one blob.
  const ms = sim.minions;
  for (let i = 0; i < ms.length; i++) {
    for (let j = i + 1; j < ms.length; j++) {
      const a = ms[i]!;
      const b = ms[j]!;
      if (
        a.phase === 'pressed' ||
        a.phase === 'reinstate' ||
        b.phase === 'pressed' ||
        b.phase === 'reinstate'
      )
        continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const minDist = 26;
      if (d > 0.001 && d < minDist) {
        const push = ((minDist - d) / 2) * 0.6;
        const ux = dx / d;
        const uy = dy / d;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
      }
    }
  }

  // Deselect if the selected minion became unselectable (pressed/stunned…).
  if (sim.selected !== null) {
    const m = sim.minions.find((mm) => mm.def.id === sim.selected);
    if (m === undefined || !isSelectable(m)) sim.selected = null;
  }

  for (let i = sim.poofs.length - 1; i >= 0; i--) {
    const p = sim.poofs[i]!;
    p.t += dt;
    if (p.t >= p.life) sim.poofs.splice(i, 1);
  }
  for (let i = sim.sparks.length - 1; i >= 0; i--) {
    const s = sim.sparks[i]!;
    s.t += dt;
    s.vy += 320 * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (s.t >= s.life) sim.sparks.splice(i, 1);
  }
  for (let i = sim.floaters.length - 1; i >= 0; i--) {
    const f = sim.floaters[i]!;
    f.t += dt;
    if (f.t >= f.life) sim.floaters.splice(i, 1);
  }
  for (let i = sim.toasts.length - 1; i >= 0; i--) {
    const toast = sim.toasts[i]!;
    toast.t += dt;
    if (toast.t >= toast.life) sim.toasts.splice(i, 1);
  }
}

/* ---------- input ---------- */

function toWorld(clientX: number, clientY: number): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (clientX - rect.left - view.offsetX) / view.scale,
    y: (clientY - rect.top - view.offsetY) / view.scale,
  };
}

function selectedMinion(): Minion | null {
  if (sim.selected === null) return null;
  return sim.minions.find((m) => m.def.id === sim.selected) ?? null;
}

function select(m: Minion | null): void {
  for (const mm of sim.minions) mm.selected = false;
  sim.selected = null;
  if (m !== null) {
    m.selected = true;
    sim.selected = m.def.id;
  }
}

interface Hit {
  kind: 'minion' | 'box' | 'bench' | 'hatch' | 'floor';
  minion?: Minion;
  boxId?: number;
  benchId?: number;
}

function hitTest(x: number, y: number): Hit {
  // Minions first (they stand above everything).
  let best: Minion | null = null;
  let bestD = 22 * 22;
  for (const m of sim.minions) {
    const d = (m.x - x) ** 2 + (m.y - y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = m;
    }
  }
  if (best !== null) return { kind: 'minion', minion: best };
  for (const b of sim.layout.boxes) {
    if (pointInRect(x, y, { x: b.x - 30, y: b.y - 30, w: 60, h: 60 })) return { kind: 'box', boxId: b.id };
  }
  for (const bench of sim.layout.benches) {
    if (
      pointInRect(x, y, {
        x: bench.x - bench.w / 2 - 8,
        y: bench.y - bench.h / 2 - 8,
        w: bench.w + 16,
        h: bench.h + 16,
      })
    )
      return { kind: 'bench', benchId: bench.id };
  }
  if (pointInRect(x, y, { x: sim.layout.hatch.rect.x - 8, y: sim.layout.hatch.rect.y - 8, w: sim.layout.hatch.rect.w + 16, h: sim.layout.hatch.rect.h + 24 }))
    return { kind: 'hatch' };
  return { kind: 'floor' };
}

/** Send a minion to a point; auto-dispatch the nearest idle minion when none is selected. */
function dispatch(x: number, y: number, describe: string): void {
  const sel = selectedMinion();
  if (sel !== null) {
    if (!commandWalk(sim, sel, { x, y }, { kind: 'wander', to: { x, y } })) {
      pushToast(sim, `${sel.def.name} can't reach the ${describe} right now.`);
    }
    return;
  }
  const idle = nearestIdle(sim, x, y);
  if (idle === null) {
    pushToast(sim, 'Every minion is mid-job — tap one, then tap a target.');
    return;
  }
  commandWalk(sim, idle, { x, y }, { kind: 'wander', to: { x, y } });
}

function handleTap(x: number, y: number): void {
  const hit = hitTest(x, y);
  switch (hit.kind) {
    case 'minion': {
      const m = hit.minion!;
      if (!isSelectable(m)) return; // stunned/pressed: ignore taps
      if (m.selected) select(null);
      else select(m);
      return;
    }
    case 'box': {
      const box = sim.layout.boxes.find((b) => b.id === hit.boxId)!;
      const slot = box.slots[0]!;
      dispatch(slot.x, slot.y, `${box.partId} crate`);
      return;
    }
    case 'bench': {
      const bench = sim.layout.benches.find((b) => b.id === hit.benchId)!;
      dispatch(bench.x, bench.y + bench.h / 2 + 24, 'bench');
      return;
    }
    case 'hatch': {
      dispatch(sim.layout.hatch.stand.x, sim.layout.hatch.stand.y, 'boss window');
      return;
    }
    case 'floor': {
      // Floor tap with a selection = move there (how you rescue a minion
      // loitering on the belt); with no selection it just deselects.
      const sel = selectedMinion();
      if (sel !== null) {
        commandWalk(sim, sel, { x, y }, { kind: 'wander', to: { x, y } });
      } else {
        select(null);
      }
      return;
    }
  }
}

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  const p = toWorld(e.clientX, e.clientY);
  handleTap(p.x, p.y);
});

canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  const p = toWorld(e.clientX, e.clientY);
  canvas.style.cursor = hitTest(p.x, p.y).kind === 'floor' ? 'default' : 'pointer';
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') select(null);
});

/* ---------- loop ---------- */

let last = performance.now();
let acc = 0;
const STEP = 1 / 60;

function frame(now: number): void {
  requestAnimationFrame(frame);
  try {
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.05) dt = 0.05;
    acc += dt;
    let steps = 0;
    while (acc >= STEP && steps < 5) {
      updateSim(STEP);
      acc -= STEP;
      steps++;
    }
    if (steps === 5) acc = 0;
    drawFrame(ctx, sim, view, view.cssW, view.cssH);
    drawToasts(ctx, sim, view, view.cssW, view.cssH);
  } catch (err) {
    (window as unknown as { lastFrameError?: string }).lastFrameError =
      err instanceof Error ? err.stack : String(err);
  }
}
requestAnimationFrame(frame);

/* ---------- debug hooks for headless probes ---------- */

(window as unknown as Record<string, unknown>).minionGame = {
  get sim(): Sim {
    return sim;
  },
  tapWorld(x: number, y: number): void {
    handleTap(x, y);
  },
  path(x1: number, y1: number, x2: number, y2: number): unknown {
    return findPath(sim.layout, { x: x1, y: y1 }, { x: x2, y: y2 });
  },
  stats(): unknown {
    return {
      time: sim.time,
      preset: sim.layout.preset,
      lastFrameError: (window as unknown as { lastFrameError?: string }).lastFrameError ?? null,
      minions: sim.minions.map((m) => ({
        name: m.def.name,
        phase: m.phase,
        x: Math.round(m.x),
        y: Math.round(m.y),
        selected: m.selected,
      })),
    };
  },
};