// DOM order cards: patience ring, part states, ready glow, tap-to-send.

import { nearestIdle, pushToast } from './minions';
import { dispatchToBelt } from './orders';
import { gadgetIconDataURL, iconDataURL } from './render';
import { isMuted } from './audio';
import type { Order, Sim } from './types';

const RING_C = 2 * Math.PI * 15.5;

interface CardRef {
  el: HTMLElement;
  ring: SVGCircleElement;
  parts: HTMLImageElement[];
  hint: HTMLElement;
  leaving: boolean;
}

let simRef: Sim | null = null;
let container: HTMLElement | null = null;
let overlay: HTMLElement | null = null;
let overlayPanel: HTMLElement | null = null;
let pauseBtn: HTMLButtonElement | null = null;
let muteBtn: HTMLButtonElement | null = null;
let tut: HTMLElement | null = null;
const cards = new Map<number, CardRef>();

export interface UIHandlers {
  onPauseToggle: () => void;
  onRestart: () => void;
  onMuteToggle: () => void;
  onTutorialDone: () => void;
}

export function initUI(sim: Sim, handlers: UIHandlers): void {
  simRef = sim;
  if (container === null) {
    container = document.createElement('div');
    container.id = 'orders';
    document.body.appendChild(container);
  } else {
    container.innerHTML = '';
  }
  cards.clear();
  if (overlay === null) {
    overlay = document.createElement('div');
    overlay.id = 'overlay';
    overlayPanel = document.createElement('div');
    overlayPanel.className = 'panel';
    overlayPanel.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      if (target.dataset.action === 'restart') handlers.onRestart();
      if (target.dataset.action === 'resume') handlers.onPauseToggle();
    });
    overlay.appendChild(overlayPanel);
    document.body.appendChild(overlay);
  }
  if (pauseBtn === null) {
    pauseBtn = document.createElement('button');
    pauseBtn.id = 'pauseBtn';
    pauseBtn.type = 'button';
    document.body.appendChild(pauseBtn);
    pauseBtn.addEventListener('click', () => handlers.onPauseToggle());
  }
  if (muteBtn === null) {
    muteBtn = document.createElement('button');
    muteBtn.id = 'muteBtn';
    muteBtn.type = 'button';
    document.body.appendChild(muteBtn);
    muteBtn.addEventListener('click', () => handlers.onMuteToggle());
  }
  if (tut === null) {
    tut = document.createElement('div');
    tut.id = 'tut';
    const panel = document.createElement('div');
    panel.className = 'panel';
    panel.innerHTML = `
      <h1>MINION SHIFT</h1>
      <p class="sub">Gru's factory needs minions. You need a plan.</p>
      <ul>
        <li><b>Tap a minion</b> — the green plumbob marks your pick.</li>
        <li><b>Tap a crate</b> — it fetches the part the hungriest order needs. With nobody selected, the nearest idle minion goes.</li>
        <li><b>Tap the glowing gadget</b> (or its card) to send a minion carrying it down the conveyor — the compactor ships it.</li>
        <li><b>The belt eats loiterers.</b> Keep the crew moving — or go and fetch them.</li>
      </ul>
      <button type="button" data-action="tut">CLOCK IN</button>`;
    panel.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      if (target.dataset.action === 'tut') handlers.onTutorialDone();
    });
    tut.appendChild(panel);
    document.body.appendChild(tut);
  }
}

export function setTutorialVisible(v: boolean): void {
  if (tut !== null) tut.style.display = v ? 'flex' : 'none';
}

export function setMuteLabel(): void {
  if (muteBtn !== null) muteBtn.textContent = isMuted() ? 'SOUND: OFF' : 'SOUND: ON';
}

function createCard(o: Order): CardRef {
  const el = document.createElement('div');
  el.className = 'card';
  el.innerHTML = `
    <svg class="ring" viewBox="0 0 36 36" aria-hidden="true">
      <circle class="ring-bg" cx="18" cy="18" r="15.5"></circle>
      <circle class="ring-fg" cx="18" cy="18" r="15.5"></circle>
    </svg>
    <img class="gadget" alt="" src="${gadgetIconDataURL(o.recipe.id, 30)}" />
    <div class="gname"></div>
    <div class="parts"></div>
    <div class="hint">TAP: send a minion</div>`;
  const gname = el.querySelector<HTMLElement>('.gname');
  if (gname !== null) gname.textContent = o.recipe.name;
  const partsBox = el.querySelector<HTMLElement>('.parts');
  const parts: HTMLImageElement[] = [];
  if (partsBox !== null) {
    for (const p of o.recipe.parts) {
      const img = document.createElement('img');
      img.src = iconDataURL(p, 20);
      img.alt = p;
      img.className = 'p-need';
      partsBox.appendChild(img);
      parts.push(img);
    }
  }
  const ring = el.querySelector<SVGCircleElement>('.ring-fg');
  const hint = el.querySelector<HTMLElement>('.hint')!;
  if (ring === null) throw new Error('card ring missing');
  el.addEventListener('click', () => {
    const sim = simRef;
    if (sim === null) return;
    const order = sim.orders.find((oo) => oo.id === o.id);
    if (order === undefined || order.state !== 'assembled') return;
    const bench = sim.benches.find((b) => b.gadget !== null && b.gadget.orderId === order.id);
    if (bench === undefined) return;
    const layoutBench = sim.layout.benches.find((b) => b.id === bench.id);
    const idle = nearestIdle(sim, layoutBench?.x ?? 0, layoutBench?.y ?? 0);
    if (idle === null) {
      pushToast(sim, 'Nobody is free to send it.');
      return;
    }
    dispatchToBelt(sim, idle, bench.id);
  });
  container?.appendChild(el);
  return { el, ring, parts, hint, leaving: false };
}

export function updateUI(sim: Sim): void {
  if (container === null) return;
  const seen = new Set<number>();
  const list = [...sim.orders].sort((a, b) => {
    const la = a.state === 'done' || a.state === 'expired' ? 1 : 0;
    const lb = b.state === 'done' || b.state === 'expired' ? 1 : 0;
    if (la !== lb) return la - lb;
    return a.patience - b.patience;
  });
  for (const o of list) {
    seen.add(o.id);
    let card = cards.get(o.id);
    if (card === undefined) {
      card = createCard(o);
      cards.set(o.id, card);
    }

    const frac = Math.max(0, Math.min(1, o.patience / o.patienceMax));
    const riding = o.state === 'riding';
    card.ring.style.strokeDasharray = `${RING_C}`;
    card.ring.style.strokeDashoffset = riding ? '0' : `${RING_C * (1 - frac)}`;
    card.ring.style.stroke = riding
      ? '#9aa5b5'
      : frac > 0.5
        ? '#46a758'
        : frac > 0.25
          ? '#f5a524'
          : '#e5484d';

    // Part states: buffered → done, in flight → flight, else needed.
    const buffered = new Map<string, number>();
    const inFlight = new Map<string, number>();
    for (const b of sim.benches) {
      for (const e of b.buffer) {
        if (e.orderId !== o.id) continue;
        buffered.set(e.part, (buffered.get(e.part) ?? 0) + 1);
      }
    }
    for (const m of sim.minions) {
      if (m.carryOrderId !== o.id || m.carryingPart === null) continue;
      inFlight.set(m.carryingPart, (inFlight.get(m.carryingPart) ?? 0) + 1);
    }
    for (let i = 0; i < card.parts.length; i++) {
      const img = card.parts[i]!;
      const part = o.recipe.parts[i]!;
      const buf = buffered.get(part) ?? 0;
      const flight = inFlight.get(part) ?? 0;
      let cls = 'p-need';
      if (buf > 0) {
        buffered.set(part, buf - 1);
        cls = 'p-done';
      } else if (flight > 0) {
        inFlight.set(part, flight - 1);
        cls = 'p-flight';
      }
      if (!img.classList.contains(cls)) img.className = cls;
    }

    const ready = o.state === 'assembled';
    card.el.classList.toggle('ready', ready);
    card.el.classList.toggle('riding', riding);
    const leaving = o.state === 'done' || o.state === 'expired';
    if (leaving && !card.leaving) {
      card.leaving = true;
      card.el.classList.add('leaving');
    }
    card.hint.style.display = ready || riding ? 'block' : 'none';
    card.hint.textContent = riding ? 'ON THE BELT' : 'TAP: send to belt';
  }
  for (const [id, card] of cards) {
    if (!seen.has(id)) {
      card.el.remove();
      cards.delete(id);
    }
  }

  updatePhaseChrome(sim);
}

let overlayKey = '';

function updatePhaseChrome(sim: Sim): void {
  if (overlay === null || overlayPanel === null || pauseBtn === null) return;
  if (sim.phase === 'over') {
    const mins = Math.floor(sim.time / 60);
    const secs = Math.floor(sim.time % 60);
    const key = `over:${sim.score}:${sim.best}:${sim.deliveries}:${mins}:${secs}`;
    if (key !== overlayKey) {
      overlayKey = key;
      overlayPanel.innerHTML = `
        <h1>GRU HAS FIRED THE CREW</h1>
        <p class="sub">Three expired orders. The conveyor wins this shift.</p>
        <div class="stats">
          <div><span>${sim.score}</span>score</div>
          <div><span>${sim.best}</span>best</div>
          <div><span>${sim.deliveries}</span>gadgets</div>
          <div><span>${mins}:${String(secs).padStart(2, '0')}</span>shift</div>
        </div>
        <button type="button" data-action="restart">CLOCK BACK IN</button>`;
    }
    pauseBtn.style.display = 'none';
    overlay.style.display = 'flex';
  } else if (sim.phase === 'paused') {
    const key = 'paused';
    if (key !== overlayKey) {
      overlayKey = key;
      overlayPanel.innerHTML = `
        <h1>SHIFT PAUSED</h1>
        <p class="sub">The belt waits for no minion.</p>
        <button type="button" data-action="resume">RESUME</button>`;
    }
    pauseBtn.style.display = 'block';
    pauseBtn.textContent = 'RESUME';
    overlay.style.display = 'flex';
  } else {
    if (overlayKey !== 'play') {
      overlayKey = 'play';
      overlayPanel.innerHTML = '';
    }
    pauseBtn.style.display = 'block';
    pauseBtn.textContent = 'PAUSE';
    overlay.style.display = 'none';
  }
}