// The order loop: spawning, patience, dispatch, bench assembly, serving, drops.

import {
  ASSEMBLE_TIME,
  BUNDLE_MAX,
  CATCH_BASE,
  CATCH_PUSH,
  ORDER_LEAVE_TIME,
  PATIENCE_BASE,
  PUSH_RADIUS,
  RAMP,
  RECIPES,
  SPAWN_INTERVAL,
} from './constants';
import { findPath, nearestFree } from './path';
import { beltDropPoint } from './factory';
import { sfx } from './audio';
import { pushToast, startRest } from './minions';
import type { BeltItem, DropItem, Minion, Order, PartId, Sim, Vec } from './types';

/** How many of `part` an order still needs (not buffered at a bench, not in flight). */
export function partsRemaining(sim: Sim, order: Order, part: PartId): number {
  if (order.state !== 'active') return 0;
  const needed = order.recipe.parts.filter((p) => p === part).length;
  let buffered = 0;
  for (const b of sim.benches) {
    for (const e of b.buffer) if (e.orderId === order.id && e.part === part) buffered++;
  }
  let inFlight = 0;
  for (const m of sim.minions) {
    const carrying = m.carryOrderId === order.id && m.carryingPart === part;
    const heading =
      m.command !== null &&
      m.command.kind === 'fetch' &&
      m.command.orderId === order.id &&
      m.command.partId === part &&
      (m.phase === 'walk' || m.phase === 'grab');
    if (carrying || heading) inFlight++;
  }
  return Math.max(0, needed - buffered - inFlight);
}

/** The hungriest active order that still needs `part`. */
export function orderNeedingPart(sim: Sim, part: PartId): Order | null {
  let best: Order | null = null;
  for (const o of sim.orders) {
    if (o.state !== 'active') continue;
    if (partsRemaining(sim, o, part) <= 0) continue;
    if (best === null || o.patience < best.patience) best = o;
  }
  return best;
}

/** Difficulty: minutes survived plus a nudge per delivered gadget. */
export function difficulty(sim: Sim): number {
  return sim.time / 60 + sim.deliveries * 0.15;
}

export function maxOrders(sim: Sim): number {
  return Math.min(RAMP.ordersMax, 2 + Math.floor(difficulty(sim) / RAMP.ordersPer2Min));
}

export function spawnInterval(sim: Sim): number {
  return Math.max(RAMP.spawnMin, SPAWN_INTERVAL - RAMP.spawnPerMin * difficulty(sim));
}

export function patienceFor(sim: Sim): number {
  return Math.max(RAMP.patienceMin, PATIENCE_BASE - RAMP.patiencePerMin * difficulty(sim));
}

export function recipeTier(sim: Sim): 1 | 2 | 3 {
  return sim.deliveries >= 12 ? 3 : sim.deliveries >= 6 ? 2 : 1;
}

export function spawnOrder(sim: Sim): void {
  const active = sim.orders.filter((o) => o.state === 'active' || o.state === 'assembled').length;
  if (active >= maxOrders(sim)) return;
  const tier = recipeTier(sim);
  const pool = RECIPES.filter((r) => r.tier === tier);
  const recipe = pool[Math.floor(Math.random() * pool.length)] ?? RECIPES[0]!;
  const patience = patienceFor(sim);
  sim.orders.push({
    id: sim.nextOrderId++,
    recipe,
    patience,
    patienceMax: patience,
    state: 'active',
    leavingT: 0,
    // Round-robin: every new order takes the next bench (A, B, A, …), so the
    // two tables work in parallel and an order's parts never split.
    benchId: assignBench(sim),
  });
  sfx.order();
}

/** Next bench in the A/B rotation. */
function assignBench(sim: Sim): number {
  const n = Math.max(1, sim.benches.length);
  const b = sim.nextBench % n;
  sim.nextBench = (b + 1) % n;
  return b;
}

export function updateOrders(sim: Sim, dt: number): void {
  for (const o of sim.orders) {
    if (o.state === 'active' || o.state === 'assembled') {
      o.patience -= dt;
      if (o.patience <= 0) expireOrder(sim, o);
    } else {
      o.leavingT += dt;
    }
  }
  sim.orders = sim.orders.filter(
    (o) => !((o.state === 'done' || o.state === 'expired') && o.leavingT >= ORDER_LEAVE_TIME),
  );

  sim.spawnT -= dt;
  if (sim.spawnT <= 0) {
    spawnOrder(sim);
    sim.spawnT = spawnInterval(sim);
  }

  const tier = recipeTier(sim);
  if (tier !== sim.lastTier) {
    sim.lastTier = tier;
    pushToast(
      sim,
      tier === 2
        ? 'Shift up: three-part orders roll in.'
        : 'Shift up: four-part rush orders. No pressure.',
    );
  }
}

export function expireOrder(sim: Sim, o: Order): void {
  o.state = 'expired';
  o.leavingT = 0;
  sim.streak = 0;
  for (const b of sim.benches) {
    if (b.assembling !== null && b.assembling.orderId === o.id) {
      b.assembling = null;
      sim.poofs.push({ x: benchX(sim, b.id), y: benchY(sim, b.id), t: 0, life: 0.5, r: 22 });
    }
    if (b.gadget !== null && b.gadget.orderId === o.id) {
      b.gadget = null;
      b.claimer = null;
      sim.poofs.push({ x: benchX(sim, b.id), y: benchY(sim, b.id), t: 0, life: 0.5, r: 22 });
    }
  }
  for (const m of sim.minions) {
    if (m.carryingGadget !== null && m.carryingGadget.orderId === o.id) {
      m.carryingGadget = null;
      startRest(sim, m);
      sim.poofs.push({ x: m.x, y: m.y, t: 0, life: 0.5, r: 18 });
    }
  }
  // Benches freed by this expiry can assemble their buffered leftovers.
  tryAssemble(sim);
  sim.hearts -= 1;
  sim.gruFlashT = 1.2;
  sfx.expire();
  sfx.grumble();
  if (sim.hearts <= 0) {
    sim.hearts = 0;
    sim.phase = 'over';
  }
  pushToast(sim, `Order expired: ${o.recipe.name}. Gru is not amused.`);
}

export function benchX(sim: Sim, id: number): number {
  return sim.layout.benches.find((b) => b.id === id)?.x ?? 0;
}
export function benchY(sim: Sim, id: number): number {
  return sim.layout.benches.find((b) => b.id === id)?.y ?? 0;
}
export function benchFront(sim: Sim, benchId: number): Vec | null {
  const b = sim.layout.benches.find((bb) => bb.id === benchId);
  if (b === undefined) return null;
  return { x: b.x, y: b.y + b.h / 2 + 24 };
}

/* ---------- dispatch ---------- */

function freeSlot(sim: Sim, boxId: number, m: Minion): Vec | null {
  const box = sim.layout.boxes.find((b) => b.id === boxId);
  if (box === undefined) return null;
  for (const slot of box.slots) {
    const taken = sim.minions.some(
      (o) => o !== m && o.command?.kind === 'fetch' && o.command.boxId === boxId && Math.hypot(o.x - slot.x, o.y - slot.y) < 24,
    );
    if (!taken) return slot;
  }
  return box.slots[0] ?? null;
}

/** Tap a crate: send `m` to fetch its part for the hungriest order that needs it. */
export function dispatchFetch(sim: Sim, m: Minion, boxId: number): boolean {
  const box = sim.layout.boxes.find((b) => b.id === boxId);
  if (box === undefined) return false;
  const order = orderNeedingPart(sim, box.partId);
  if (order === null) {
    pushToast(sim, `No open order needs a ${box.partId} right now.`);
    return false;
  }
  // Reserve the bench for this order up front: every part rides to the same table.
  if (order.benchId === null) order.benchId = pickBench(sim, m);
  const slot = freeSlot(sim, boxId, m);
  if (slot === null) return false;
  const path = findPath(sim.layout, { x: m.x, y: m.y }, slot);
  if (path === null) {
    pushToast(sim, 'The crate is blocked right now.');
    return false;
  }
  m.path = path;
  m.phase = 'walk';
  m.command = { kind: 'fetch', boxId, partId: box.partId, to: slot, orderId: order.id };
  m.carryingPart = null;
  m.carryOrderId = null;
  m.benchId = null;
  m.retryT = 0;
  return true;
}

/** Tap a bench with a finished gadget: send `m` to fetch it and carry it to the belt. */
export function dispatchToBelt(sim: Sim, m: Minion, benchId: number): boolean {
  const b = sim.benches.find((bb) => bb.id === benchId);
  if (b === undefined) return false;
  const gadget = b.gadget;
  if (gadget === null) return false;
  if (b.claimer !== null) {
    pushToast(sim, 'Someone is already fetching that gadget.');
    return false;
  }
  if (m.carryingPart !== null || m.carryingGadget !== null) {
    pushToast(sim, `${m.def.name}'s hands are full.`);
    return false;
  }
  const order = sim.orders.find((o) => o.id === gadget.orderId && o.state === 'assembled');
  if (order === undefined) {
    b.gadget = null;
    b.claimer = null;
    return false;
  }
  const front = benchFront(sim, benchId);
  if (front === null) return false;
  const path = findPath(sim.layout, { x: m.x, y: m.y }, front);
  if (path === null) {
    pushToast(sim, `${m.def.name} can't reach that bench from here.`);
    return false;
  }
  // The gadget only enters hands at the bench (finishPickGadget), never mid-air.
  b.claimer = m.def.id;
  m.path = path;
  m.phase = 'walk';
  m.command = { kind: 'toBelt', benchId };
  m.carryingGadget = null;
  m.carryOrderId = null;
  m.benchId = benchId;
  return true;
}

/** At the bench front: lift the gadget, then carry it to the belt drop point. */
export function finishPickGadget(sim: Sim, m: Minion): void {
  const b = sim.benches.find((bb) => bb.id === m.benchId);
  const gadget = b?.gadget ?? null;
  if (b !== undefined) b.claimer = null;
  if (b === undefined || gadget === null) {
    // Expired or vanished while walking over.
    startRest(sim, m);
    return;
  }
  const order = sim.orders.find((o) => o.id === gadget.orderId && o.state === 'assembled');
  if (order === undefined) {
    b.gadget = null;
    startRest(sim, m);
    return;
  }
  const drop = beltDropPoint(sim.layout, m.benchId ?? 0);
  const path = findPath(sim.layout, { x: m.x, y: m.y }, drop);
  if (path === null) {
    b.gadget = gadget; // put it back rather than lose it
    startRest(sim, m);
    return;
  }
  b.gadget = null;
  m.carryingGadget = { orderId: order.id, recipe: gadget.recipe };
  m.path = path;
  m.phase = 'toBelt';
  m.command = { kind: 'toBelt', benchId: m.benchId ?? 0 };
  // The bench is free again: buffered leftovers for another order proceed.
  tryAssemble(sim);
}

/** Tap a dropped item: send `m` to pick it up. */
export function dispatchPickup(sim: Sim, m: Minion, itemId: number): boolean {
  const item = sim.items.find((i) => i.id === itemId);
  if (item === undefined) return false;
  const path = findPath(sim.layout, { x: m.x, y: m.y }, item);
  if (path === null) return false;
  m.path = path;
  m.phase = 'walk';
  m.command = { kind: 'toItem', itemId };
  m.carryingPart = null;
  m.carryOrderId = item.orderId;
  m.benchId = null;
  m.retryT = 0;
  return true;
}

/* ---------- benches ---------- */

/** Nearest bench that can take a part right now, preferring the one already
 *  buffering parts for this minion's order (one order, one bench). */
export function pickBench(sim: Sim, m: Minion): number | null {
  if (m.carryOrderId !== null) {
    const order = sim.orders.find((o) => o.id === m.carryOrderId);
    if (order !== undefined && order.benchId !== null) {
      const b = sim.benches.find((bb) => bb.id === order.benchId);
      // A bench may still be shipping a gadget while it buffers the next
      // order's parts; only full benches are refused.
      if (b !== undefined && b.buffer.length < BUNDLE_MAX) return b.id;
    }
  }
  let best: number | null = null;
  let bestD = Infinity;
  let bestMatch = -1;
  for (const b of sim.benches) {
    if (b.buffer.length >= BUNDLE_MAX) continue;
    const front = benchFront(sim, b.id);
    if (front === null) continue;
    const match =
      m.carryOrderId !== null && b.buffer.some((e) => e.orderId === m.carryOrderId) ? 1 : 0;
    const d = (m.x - front.x) ** 2 + (m.y - front.y) ** 2;
    if (match > bestMatch || (match === bestMatch && d < bestD)) {
      bestMatch = match;
      bestD = d;
      best = b.id;
    }
  }
  return best;
}

export function updateBenches(sim: Sim, dt: number): void {
  // Sweep parts tagged to orders that no longer exist (expired mid-carry).
  if (Math.random() < dt * 0.5) {
    for (const b of sim.benches) {
      const alive = b.buffer.filter((e) =>
        sim.orders.some((o) => o.id === e.orderId && o.state === 'active'),
      );
      if (alive.length !== b.buffer.length) {
        b.buffer = alive;
        sim.poofs.push({ x: benchX(sim, b.id), y: benchY(sim, b.id), t: 0, life: 0.4, r: 14 });
      }
    }
  }
  for (const b of sim.benches) {
    if (b.assembling === null) continue;
    b.assembling.t += dt;
    if (Math.random() < dt * 14) {
      const a = Math.random() * Math.PI * 2;
      sim.sparks.push({
        x: benchX(sim, b.id) + Math.cos(a) * 10,
        y: benchY(sim, b.id) - 8 + Math.sin(a) * 6,
        vx: Math.cos(a) * 40,
        vy: Math.sin(a) * 40 - 30,
        t: 0,
        life: 0.35,
        color: Math.random() < 0.5 ? '#ffd76a' : '#9fd8ff',
      });
    }
    if (b.assembling.t >= b.assembling.dur) onAssembleDone(sim, b.id);
  }
}

export function tryAssemble(sim: Sim): void {
  for (const b of sim.benches) {
    if (b.assembling !== null || b.gadget !== null) continue;
    for (const o of sim.orders) {
      if (o.state !== 'active') continue;
      const need = new Map<PartId, number>();
      for (const p of o.recipe.parts) need.set(p, (need.get(p) ?? 0) + 1);
      const have = new Map<PartId, number>();
      for (const e of b.buffer) {
        if (e.orderId !== o.id) continue;
        have.set(e.part, (have.get(e.part) ?? 0) + 1);
      }
      let ok = true;
      for (const [part, n] of need) {
        if ((have.get(part) ?? 0) < n) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      b.buffer = b.buffer.filter((e) => e.orderId !== o.id);
      b.assembling = { orderId: o.id, t: 0, dur: ASSEMBLE_TIME };
      break;
    }
  }
}

export function onAssembleDone(sim: Sim, bId: number): void {
  const b = sim.benches.find((bb) => bb.id === bId);
  if (b === undefined) return;
  const asm = b.assembling;
  if (asm === null) return;
  const order = sim.orders.find((o) => o.id === asm.orderId);
  b.assembling = null;
  if (order === undefined || order.state !== 'active') {
    sim.poofs.push({ x: benchX(sim, bId), y: benchY(sim, bId), t: 0, life: 0.5, r: 20 });
    return;
  }
  b.gadget = { orderId: order.id, recipe: order.recipe };
  order.state = 'assembled';
  const x = benchX(sim, bId);
  const y = benchY(sim, bId);
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * Math.PI * 2;
    sim.sparks.push({
      x,
      y: y - 6,
      vx: Math.cos(a) * 60,
      vy: Math.sin(a) * 60 - 40,
      t: 0,
      life: 0.5 + Math.random() * 0.3,
      color: i % 2 === 0 ? '#ffd76a' : '#9fd8ff',
    });
  }
  sim.poofs.push({ x, y: y - 4, t: 0, life: 0.4, r: 16 });
  sfx.clank();
}

/** Part handed over at the bench: buffer it, bounce it, or feed assembly. */
export function onOfferDone(sim: Sim, m: Minion): void {
  const part = m.carryingPart;
  const bench = sim.benches.find((b) => b.id === m.benchId);
  m.carryingPart = null;
  const orderId = m.carryOrderId;
  m.carryOrderId = null;
  m.benchId = null;
  startRest(sim, m);
  if (part === null || bench === undefined) return;
  const orderGone = orderId !== null && !sim.orders.some((o) => o.id === orderId && o.state === 'active');
  if (bench.buffer.length >= BUNDLE_MAX || orderId === null || orderGone) {
    const box = sim.layout.boxes.find((b) => b.partId === part);
    if (box !== undefined) sim.poofs.push({ x: box.x, y: box.y, t: 0, life: 0.4, r: 14 });
    return;
  }
  bench.buffer.push({ part, orderId: orderId ?? -1 });
  tryAssemble(sim);
}

/** The placing minion puts the gadget on the belt; it rides to the compactor. */
export function placeGadgetOnBelt(sim: Sim, m: Minion): void {
  const g = m.carryingGadget;
  m.carryingGadget = null;
  m.benchId = null;
  if (g === null) {
    startRest(sim, m);
    return;
  }
  const order = sim.orders.find((o) => o.id === g.orderId);
  if (order === undefined || order.state !== 'assembled') {
    sim.poofs.push({ x: m.x, y: m.y, t: 0, life: 0.5, r: 18 });
    pushToast(sim, `That ${g.recipe.name} expired on the bench. Scrapped.`);
    startRest(sim, m);
    return;
  }
  order.state = 'riding';
  sim.beltItems.push({
    id: sim.nextBeltItemId++,
    orderId: order.id,
    recipe: g.recipe,
    // Land ahead of the placer so a stuck minion never rides under its cargo.
    x: Math.min(m.x + 26, sim.layout.belt.band.x + sim.layout.belt.band.w - 20),
    y: m.y,
    speedFrac: Math.max(0, Math.min(1, order.patience / order.patienceMax)),
  });
  sim.poofs.push({ x: m.x, y: m.y + 6, t: 0, life: 0.35, r: 12 });
  sfx.place();

  // Reaching onto a live conveyor sometimes bites: 10%, or 50% with a crowd
  // nearby who could "push him in".
  const crowd = sim.minions.some(
    (o) => o !== m && (o.x - m.x) ** 2 + (o.y - m.y) ** 2 < PUSH_RADIUS * PUSH_RADIUS,
  );
  const caught = sim.forceCatch || Math.random() < (crowd ? CATCH_PUSH : CATCH_BASE);
  sim.forceCatch = false;
  if (caught) {
    m.phase = 'stuck';
    m.path = [];
    m.command = null;
    m.cryT = 0;
    m.babbleT = 1.4;
    m.babbleText = 'Help!';
    sfx.cry();
    pushToast(sim, `${m.def.name} got caught by the conveyor — pull him out!`);
  } else {
    startRest(sim, m);
  }
}

/** Belt riders: drift to the compactor, where they ship and score. */
export function updateBeltItems(sim: Sim, dt: number): void {
  const belt = sim.layout.belt;
  for (let i = sim.beltItems.length - 1; i >= 0; i--) {
    const item = sim.beltItems[i]!;
    item.x += belt.dx * belt.speed * dt;
    item.y += belt.dy * belt.speed * dt;
    if (item.x < belt.pressMouth - 8) continue;
    sim.beltItems.splice(i, 1);
    shipItem(sim, item);
  }
}

function shipItem(sim: Sim, item: BeltItem): void {
  const order = sim.orders.find((o) => o.id === item.orderId);
  const press = sim.layout.belt.press;
  const fx = press.x - 6;
  const fy = sim.layout.belt.band.y + sim.layout.belt.band.h / 2 - 26;
  sim.poofs.push({ x: fx, y: fy, t: 0, life: 0.4, r: 16 });
  sfx.serve();
  if (order === undefined || order.state !== 'riding') return;
  order.state = 'done';
  order.leavingT = 0;
  sim.streak += 1;
  sim.deliveries += 1;
  if (sim.deliveries % 5 === 0 && sim.hearts < 3) {
    sim.hearts += 1;
    sfx.heart();
    pushToast(sim, 'Gru forgives one order. Patience heart restored.');
  }
  const mult = Math.min(3, 1 + sim.streak * 0.1);
  const speedBonus = Math.round(item.speedFrac * 50);
  const points = Math.round((100 + speedBonus) * mult);
  sim.score += points;
  sim.floaters.push({ x: fx, y: fy, text: `+${points}`, t: 0, life: 1.1, color: '#ffd76a' });
}

/** A swept minion loses its cargo: parts hit the floor, gadgets are rejected. */
export function loseCargo(sim: Sim, m: Minion): void {
  if (m.carryingPart !== null) {
    const band = sim.layout.belt.band;
    const spot =
      nearestFree(sim.layout, m.x, band.y - 26) ?? nearestFree(sim.layout, m.x, band.y + band.h + 26);
    if (spot !== null) {
      const item: DropItem = {
        id: sim.nextItemId++,
        part: m.carryingPart,
        orderId: m.carryOrderId,
        x: spot.x,
        y: spot.y,
      };
      sim.items.push(item);
      sim.poofs.push({ x: spot.x, y: spot.y, t: 0, life: 0.4, r: 12 });
    }
    m.carryingPart = null;
    m.carryOrderId = null;
  }
  if (m.carryingGadget !== null) {
    const g = m.carryingGadget;
    m.carryingGadget = null;
    const order = sim.orders.find((o) => o.id === g.orderId);
    if (order !== undefined && order.state === 'assembled') order.state = 'active';
    sfx.whoosh();
    pushToast(sim, `The ${g.recipe.name} went into the press. Order back on the board.`);
    sim.poofs.push({ x: m.x, y: m.y, t: 0, life: 0.5, r: 18 });
  }
}