// Minion agents: phases, commands, movement, milling, belt drift and press accidents.

import {
  BABBLES,
  CARRY_SPEED,
  MINION_DEFS,
  WALK_SPEED,
} from './constants';
import { nearestWalkable, onBelt } from './factory';
import { findPath, wanderTarget } from './path';
import type { Command, Layout, Minion, Sim, Vec } from './types';

export function createMinions(layout: Layout): Minion[] {
  return layout.dock.spots.map((spot, i) => ({
    def: MINION_DEFS[i % MINION_DEFS.length]!,
    x: spot.x,
    y: spot.y,
    facing: -Math.PI / 2,
    phase: 'idle',
    walkT: 0,
    path: [],
    speed: WALK_SPEED,
    command: null,
    boxId: null,
    carryingPart: null,
    carryingGadget: null,
    phaseT: 0,
    millT: 1 + Math.random() * 3,
    anchor: { ...spot },
    homeSpot: { ...spot },
    babbleT: 0,
    babbleText: '',
    babbleCd: 3 + Math.random() * 8,
    stunT: 0,
    sootT: 0,
    selected: false,
    resume: null,
    pressT: 0,
    seed: Math.random() * 1000,
  }));
}

export function isBusy(m: Minion): boolean {
  return m.phase !== 'idle';
}

export function isSelectable(m: Minion): boolean {
  return (
    m.phase === 'idle' ||
    m.phase === 'walk' ||
    m.phase === 'grab' ||
    m.phase === 'carry' ||
    m.phase === 'offer' ||
    m.phase === 'deliverWalk' ||
    m.phase === 'deliver' ||
    m.phase === 'pickup'
  );
}

/** Send a minion walking somewhere (R1 command surface; extended in round 2). */
export function commandWalk(sim: Sim, m: Minion, to: Vec, command: Command): boolean {
  if (!isSelectable(m)) return false;
  const target = nearestWalkable(sim.layout, to.x, to.y);
  if (target === null) return false;
  const path = findPath(sim.layout, { x: m.x, y: m.y }, target);
  if (path === null || path.length === 0) return false;
  m.path = path;
  m.command = command;
  m.phase = 'walk';
  m.phaseT = 0;
  return true;
}

/** Nearest idle (milling) minion to a point, for auto-dispatch. */
export function nearestIdle(sim: Sim, x: number, y: number): Minion | null {
  let best: Minion | null = null;
  let bestD = Infinity;
  for (const m of sim.minions) {
    if (m.phase !== 'idle') continue;
    const d = (m.x - x) ** 2 + (m.y - y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = m;
    }
  }
  return best;
}

export function updateMinion(sim: Sim, m: Minion, dt: number): void {
  const layout = sim.layout;
  m.babbleT = Math.max(0, m.babbleT - dt);
  m.sootT = Math.max(0, m.sootT - dt);

  // Belt drift applies whenever the minion's center is on the band and it is
  // not already in a press/dock animation. Standing still on the belt = swept.
  const drifting =
    m.phase !== 'pressed' && m.phase !== 'reinstate' && m.phase !== 'stunned' && m.phase !== 'swept';
  if (drifting && onBelt(layout, m.x, m.y)) {
    m.x += layout.belt.dx * layout.belt.speed * dt;
    m.y += layout.belt.dy * layout.belt.speed * dt;
    if (
      layout.belt.horizontal &&
      m.x >= layout.belt.pressMouth - 10 &&
      (m.phase === 'idle' || m.phase === 'walk')
    ) {
      startPressed(sim, m);
      return;
    }
  }

  switch (m.phase) {
    case 'idle': {
      m.millT -= dt;
      m.babbleCd -= dt;
      if (m.babbleCd <= 0 && m.babbleT <= 0) {
        m.babbleT = 1.5;
        m.babbleText = BABBLES[Math.floor(Math.random() * BABBLES.length)] ?? 'Bi-do!';
        m.babbleCd = 6 + Math.random() * 9;
      }
      if (m.millT <= 0) {
        const target = wanderTarget(layout, m.anchor, Math.random);
        if (target !== null) {
          const path = findPath(layout, { x: m.x, y: m.y }, target);
          if (path !== null && path.length > 0) {
            m.path = path;
            m.command = { kind: 'wander', to: target };
            m.phase = 'walk';
          }
        }
        m.millT = 3.5 + Math.random() * 4.5;
      }
      break;
    }
    case 'walk': {
      const arrived = followPath(m, dt, m.speed);
      if (arrived) {
        m.walkT = 0;
        if (m.command !== null && m.command.kind === 'wander') {
          m.anchor = { x: m.x, y: m.y };
        } else if (m.command !== null) {
          // R1: station commands end in a mill around the arrival point.
          m.anchor = { x: m.x, y: m.y };
        }
        m.command = null;
        m.phase = 'idle';
        m.millT = 1.5 + Math.random() * 2.5;
      }
      break;
    }
    case 'pressed': {
      m.pressT -= dt;
      m.x = layout.belt.pressMouth - 16;
      m.y = layout.belt.band.y + layout.belt.band.h / 2;
      if (m.pressT <= 0) startReinstate(sim, m);
      break;
    }
    case 'reinstate': {
      m.pressT -= dt;
      if (m.pressT <= 0) {
        m.phase = 'stunned';
        m.stunT = 2.0;
      }
      break;
    }
    case 'stunned': {
      m.stunT -= dt;
      if (m.stunT <= 0) {
        m.phase = 'idle';
        m.anchor = { ...m.homeSpot };
        m.x = m.homeSpot.x;
        m.y = m.homeSpot.y;
        m.command = null;
        m.resume = null;
        m.millT = 1 + Math.random() * 2;
      }
      break;
    }
    default:
      break;
  }
}

function startPressed(sim: Sim, m: Minion): void {
  m.phase = 'pressed';
  m.pressT = 0.55;
  m.path = [];
  // Carry drops happen in round 2 (orders); R1: nothing to drop yet.
  if (m.selected) {
    m.selected = false;
    sim.selected = null;
  }
}

function startReinstate(sim: Sim, m: Minion): void {
  m.x = m.homeSpot.x;
  m.y = m.homeSpot.y;
  m.facing = -Math.PI / 2;
  m.phase = 'reinstate';
  m.pressT = 0.45;
  m.sootT = 7;
  sim.poofs.push({ x: m.homeSpot.x, y: m.homeSpot.y, t: 0, life: 0.5, r: 20 });
  // The Sims death-log joke, transposed to a conveyor.
  const line =
    [
      '{name} met with a suspicious conveyor accident.',
      '{name} was thrown from the conveyor, allegedly.',
      '{name} discovered the press. The press discovered {name}.',
      'OSHA filing: {name}, conveyor-related incident (comic).',
    ][Math.floor(Math.random() * 4)] ?? '{name} met with a suspicious conveyor accident.';
  pushToast(sim, line.replaceAll('{name}', m.def.name));
}

let toastId = 1;
export function pushToast(sim: Sim, text: string): void {
  sim.toasts.push({ id: sim.nextToastId++, text, t: 0, life: 3.6 });
  if (sim.toasts.length > 3) sim.toasts.shift();
  void toastId;
}

/** Walk along the path; returns true on arrival at the final waypoint. */
function followPath(m: Minion, dt: number, speed: number): boolean {
  let guard = 0;
  while (m.path.length > 0 && guard++ < 64) {
    const wp = m.path[0]!;
    const dx = wp.x - m.x;
    const dy = wp.y - m.y;
    const d = Math.hypot(dx, dy);
    if (d < 7) {
      m.x = wp.x;
      m.y = wp.y;
      m.path.shift();
      continue;
    }
    const ux = dx / d;
    const uy = dy / d;
    const step = Math.min(speed * dt, d);
    m.x += ux * step;
    m.y += uy * step;
    m.facing = Math.atan2(uy, ux);
    m.walkT += dt * (speed / WALK_SPEED);
    return false;
  }
  return m.path.length === 0;
}

export function carrySpeed(): number {
  return CARRY_SPEED;
}