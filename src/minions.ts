// Minion agents: phases, commands, movement, home-and-sit idle, break-room brawls.

import {
  BABBLES,
  BLOW_INTERVAL,
  BRAWL_GRACE,
  CARRY_SPEED,
  GRAB_TIME,
  KO_CHANCE,
  MINION_DEFS,
  OFFER_TIME,
  PICKUP_TIME,
  PICK_GADGET_TIME,
  PLACE_TIME,
  REST_TIME,
  WALK_SPEED,
} from './constants';
import { beltDropPoint, nearestWalkable, onBelt } from './factory';
import { findPath } from './path';
import {
  benchFront,
  finishPickGadget,
  loseCargo,
  onOfferDone,
  pickBench,
  placeGadgetOnBelt,
} from './orders';
import { sfx } from './audio';
import type { Command, Layout, Minion, Sim, Vec } from './types';

export function createMinions(layout: Layout): Minion[] {
  return layout.dock.spots.map((spot, i) => ({
    def: MINION_DEFS[i % MINION_DEFS.length]!,
    x: spot.x,
    y: spot.y,
    facing: -Math.PI / 2,
    phase: 'sit',
    walkT: 0,
    path: [],
    speed: WALK_SPEED,
    command: null,
    boxId: null,
    carryingPart: null,
    carryingGadget: null,
    carryOrderId: null,
    benchId: null,
    retryT: 0,
    lungeT: 0,
    cryT: 0,
    restT: 0,
    phaseT: 0,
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
  return m.phase !== 'sit';
}

export function isSelectable(m: Minion): boolean {
  return (
    m.phase === 'sit' ||
    m.phase === 'stand' ||
    m.phase === 'walk' ||
    m.phase === 'grab' ||
    m.phase === 'carry' ||
    m.phase === 'offer' ||
    m.phase === 'toBelt' ||
    m.phase === 'pickGadget' ||
    m.phase === 'placing' ||
    m.phase === 'stuck' ||
    m.phase === 'pickup'
  );
}

/** Send a minion walking somewhere with no job attached. */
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

/** Nearest free minion (sitting or standing) to a point, for auto-dispatch. */
export function nearestIdle(sim: Sim, x: number, y: number): Minion | null {
  let best: Minion | null = null;
  let bestD = Infinity;
  for (const m of sim.minions) {
    if (m.phase !== 'sit' && m.phase !== 'stand') continue;
    const d = (m.x - x) ** 2 + (m.y - y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = m;
    }
  }
  return best;
}

/** Job done: stand in place for a beat (crowding the tables), then walk home. */
export function startRest(sim: Sim, m: Minion): void {
  m.phase = 'stand';
  m.restT = REST_TIME;
  m.path = [];
  m.command = null;
  m.benchId = null;
}

/** Send a minion back to its break-room spot; sit once there. */
export function goHome(sim: Sim, m: Minion): void {
  if (m.phase === 'sit') return;
  if (m.phase === 'walk' && m.command?.kind === 'home') return;
  const path = findPath(sim.layout, { x: m.x, y: m.y }, m.homeSpot);
  if (path === null) {
    m.phase = 'sit';
    m.path = [];
    m.command = null;
    return;
  }
  m.phase = 'walk';
  m.command = { kind: 'home', to: { ...m.homeSpot } };
  m.path = path;
}

function sitDown(m: Minion): void {
  m.phase = 'sit';
  m.path = [];
  m.command = null;
  m.benchId = null;
  m.retryT = 0;
}

/** Point a carrying minion at the nearest bench that can take its part. */
function headToBench(sim: Sim, m: Minion, delay: number): void {
  m.phase = 'carry';
  m.path = [];
  m.benchId = null;
  m.retryT = delay;
}

function tryHeadToBench(sim: Sim, m: Minion): boolean {
  const bid = pickBench(sim, m);
  if (bid === null) return false;
  const front = benchFront(sim, bid);
  if (front === null) return false;
  const path = findPath(sim.layout, { x: m.x, y: m.y }, front);
  if (path === null) return false;
  m.benchId = bid;
  m.path = path;
  return true;
}

function finishGrab(sim: Sim, m: Minion): void {
  const cmd = m.command;
  const box =
    cmd !== null && cmd.boxId !== undefined
      ? sim.layout.boxes.find((b) => b.id === cmd.boxId)
      : undefined;
  if (cmd === null || box === undefined) {
    goHome(sim, m);
    return;
  }
  const order = sim.orders.find((o) => o.id === cmd.orderId && o.state === 'active');
  m.carryingPart = box.partId;
  m.carryOrderId = order?.id ?? null;
  m.path = [];
  sfx.grab();
  headToBench(sim, m, 0);
  if (!tryHeadToBench(sim, m)) m.retryT = 0.5;
}

function finishPickup(sim: Sim, m: Minion): void {
  const cmd = m.command;
  const item =
    cmd !== null && cmd.itemId !== undefined
      ? sim.items.find((i) => i.id === cmd.itemId)
      : undefined;
  m.command = null;
  if (item === undefined) {
    goHome(sim, m);
    return;
  }
  sim.items = sim.items.filter((i) => i.id !== item.id);
  m.carryingPart = item.part;
  m.carryOrderId = item.orderId;
  headToBench(sim, m, 0.2);
}

export function updateMinion(sim: Sim, m: Minion, dt: number): void {
  const layout = sim.layout;
  m.babbleT = Math.max(0, m.babbleT - dt);
  m.sootT = Math.max(0, m.sootT - dt);
  m.lungeT = Math.max(0, m.lungeT - dt);

  // Belt drift applies whenever the minion's center is on the band and it is
  // not already in a press/dock animation. Walkers fight it; sitters are home.
  const drifting =
    m.phase !== 'pressed' &&
    m.phase !== 'reinstate' &&
    m.phase !== 'stunned' &&
    m.phase !== 'swept' &&
    m.phase !== 'sit';
  if (drifting && onBelt(layout, m.x, m.y)) {
    m.x += layout.belt.dx * layout.belt.speed * dt;
    m.y += layout.belt.dy * layout.belt.speed * dt;
    if (
      layout.belt.horizontal &&
      m.x >= layout.belt.pressMouth - 10 &&
      (m.phase === 'walk' || m.phase === 'carry' || m.phase === 'toBelt' || m.phase === 'stuck')
    ) {
      startPressed(sim, m);
      return;
    }
  }

  switch (m.phase) {
    case 'sit': {
      m.babbleCd -= dt;
      if (m.babbleCd <= 0 && m.babbleT <= 0) {
        m.babbleT = 1.5;
        m.babbleText = BABBLES[Math.floor(Math.random() * BABBLES.length)] ?? 'Bi-do!';
        m.babbleCd = 6 + Math.random() * 9;
        sfx.babble(m.def.scale);
      }
      break;
    }
    case 'walk': {
      const arrived = followPath(m, dt, m.speed);
      if (!arrived) break;
      m.walkT = 0;
      const cmd = m.command;
      if (cmd === null) {
        sitDown(m);
        break;
      }
      switch (cmd.kind) {
        case 'wander':
        case 'home':
          // Break-room behaviour must not leak onto the conveyor: if this
          // arrival point is on the belt, head home instead of sitting.
          if (onBelt(layout, m.x, m.y)) goHome(sim, m);
          else sitDown(m);
          break;
        case 'toBelt':
          // Walk to the bench first; the gadget enters hands at the bench.
          m.phase = 'pickGadget';
          m.phaseT = PICK_GADGET_TIME;
          {
            const bench = sim.layout.benches.find((b) => b.id === cmd.benchId);
            if (bench !== undefined) m.facing = Math.atan2(bench.y - m.y, bench.x - m.x);
          }
          break;
        case 'fetch': {
          const box = sim.layout.boxes.find((b) => b.id === cmd.boxId);
          m.phase = 'grab';
          m.phaseT = GRAB_TIME;
          if (box !== undefined) m.facing = Math.atan2(box.y - m.y, box.x - m.x);
          break;
        }
        case 'toBench':
          m.phase = 'offer';
          m.phaseT = OFFER_TIME;
          break;
        case 'toItem':
          m.phase = 'pickup';
          m.phaseT = PICKUP_TIME;
          break;
        default:
          sitDown(m);
          break;
      }
      break;
    }
    case 'grab': {
      m.phaseT -= dt;
      if (m.phaseT <= 0) finishGrab(sim, m);
      break;
    }
    case 'carry': {
      if (m.path.length > 0) {
        followPath(m, dt, CARRY_SPEED);
        if (m.path.length === 0 && m.benchId !== null) {
          m.phase = 'offer';
          m.phaseT = OFFER_TIME;
        }
      } else if (m.benchId !== null) {
        m.phase = 'offer';
        m.phaseT = OFFER_TIME;
      } else {
        m.retryT -= dt;
        if (m.retryT <= 0) {
          if (!tryHeadToBench(sim, m)) m.retryT = 0.6;
        }
      }
      break;
    }
    case 'offer': {
      m.phaseT -= dt;
      if (m.phaseT <= 0) onOfferDone(sim, m);
      break;
    }
    case 'toBelt': {
      const arrived = followPath(m, dt, CARRY_SPEED);
      if (arrived) {
        m.phase = 'placing';
        m.phaseT = PLACE_TIME;
        const drop = beltDropPoint(layout, m.benchId ?? 0);
        m.facing = Math.atan2(drop.y - m.y, drop.x - m.x);
      }
      break;
    }
    case 'pickGadget': {
      m.phaseT -= dt;
      if (m.phaseT <= 0) finishPickGadget(sim, m);
      break;
    }
    case 'stand': {
      m.restT -= dt;
      if (m.restT <= 0) goHome(sim, m);
      break;
    }
    case 'placing': {
      m.phaseT -= dt;
      if (m.phaseT <= 0) placeGadgetOnBelt(sim, m);
      break;
    }
    case 'pickup': {
      m.phaseT -= dt;
      if (m.phaseT <= 0) finishPickup(sim, m);
      break;
    }
    case 'stuck': {
      // Crying for help while the belt carries him toward the compactor.
      m.cryT -= dt;
      if (m.cryT <= 0) {
        m.cryT = 2.5;
        m.babbleT = 1.4;
        m.babbleText = 'Help!';
        sfx.cry();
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
        m.x = m.homeSpot.x;
        m.y = m.homeSpot.y;
        m.command = null;
        m.resume = null;
        sitDown(m);
      }
      break;
    }
    default:
      break;
  }
}

/** Break-room brawl: four sitters → grace → comic blows → knockout chance. */
export function updateSitting(sim: Sim, dt: number): void {
  const sitters = sim.minions.filter((m) => m.phase === 'sit');
  if (sitters.length < sim.minions.length) {
    sim.brawlT = 0;
    sim.blowT = 0;
    sim.blowCount = 0;
    return;
  }
  sim.brawlT += dt;
  if (sim.brawlT < BRAWL_GRACE) return;
  sim.blowT += dt;
  if (sim.blowT < BLOW_INTERVAL) return;
  sim.blowT = 0;
  sim.blowCount += 1;
  const i = Math.floor(Math.random() * sitters.length);
  let j = Math.floor(Math.random() * sitters.length);
  if (i === j) j = (j + 1) % sitters.length;
  const a = sitters[i]!;
  const b = sitters[j]!;
  a.lungeT = 0.35;
  b.lungeT = 0.35;
  a.facing = Math.atan2(b.y - a.y, b.x - a.x);
  b.facing = Math.atan2(a.y - b.y, a.x - b.x);
  sfx.thud();
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2 - 14;
  for (let k = 0; k < 5; k++) {
    const ang = Math.random() * Math.PI * 2;
    sim.sparks.push({
      x: mx,
      y: my,
      vx: Math.cos(ang) * 50,
      vy: Math.sin(ang) * 50 - 20,
      t: 0,
      life: 0.4,
      color: '#ffd76a',
    });
  }
  if (sim.blowCount >= 3 && Math.random() < KO_CHANCE) {
    const ko = sitters[Math.floor(Math.random() * sitters.length)]!;
    ko.phase = 'stunned';
    ko.stunT = 2.0;
    ko.sootT = 7;
    ko.path = [];
    ko.command = null;
    sfx.clang();
    sfx.squeak();
    pushToast(sim, `${ko.def.name} knocked himself out in a break-room scuffle.`);
  }
}

function startPressed(sim: Sim, m: Minion): void {
  loseCargo(sim, m);
  m.phase = 'pressed';
  m.pressT = 0.55;
  m.path = [];
  m.command = null;
  m.benchId = null;
  sfx.whoosh();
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
  sfx.clang();
  sfx.squeak();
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

let toastSeq = 1;
export function pushToast(sim: Sim, text: string): void {
  sim.toasts.push({ id: sim.nextToastId++, text, t: 0, life: 3.6 });
  if (sim.toasts.length > 3) sim.toasts.shift();
  void toastSeq;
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