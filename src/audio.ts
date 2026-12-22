// All-synth WebAudio: every cue is oscillators and noise through one master chain.
// No samples, no files — the factory is built from waveforms.

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;

export function initAudio(): void {
  if (ctx !== null) {
    if (ctx.state === 'suspended') void ctx.resume();
    return;
  }
  try {
    const AC: typeof AudioContext = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    // Belt hum: a low saw through a dark filter, always present.
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 52;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 180;
    const g = ctx.createGain();
    g.gain.value = 0.02;
    osc.connect(lp).connect(g).connect(master);
    osc.start();
  } catch {
    ctx = null;
    master = null;
  }
}

export function setMuted(m: boolean): void {
  muted = m;
  if (master !== null && ctx !== null) {
    master.gain.setTargetAtTime(m ? 0 : 0.5, ctx.currentTime, 0.02);
  }
}

export function isMuted(): boolean {
  return muted;
}

function ready(): AudioContext | null {
  if (ctx === null || master === null) return null;
  if (ctx.state !== 'running') return null;
  return ctx;
}

function blip(
  freq: number,
  dur: number,
  type: OscillatorType,
  gain: number,
  delay = 0,
  slideTo?: number,
): void {
  const c = ready();
  if (c === null || master === null) return;
  const t0 = c.currentTime + delay;
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(dur: number, gain: number, filterFreq: number, delay = 0, q = 1): void {
  const c = ready();
  if (c === null || master === null) return;
  const t0 = c.currentTime + delay;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = filterFreq;
  bp.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(bp).connect(g).connect(master);
  src.start(t0);
}

export const sfx = {
  uiClick(): void {
    blip(620, 0.06, 'square', 0.1);
  },
  select(): void {
    blip(880, 0.07, 'triangle', 0.12);
    blip(1174, 0.08, 'triangle', 0.09, 0.05);
  },
  order(): void {
    blip(784, 0.09, 'triangle', 0.13);
    blip(1046, 0.12, 'triangle', 0.11, 0.08);
  },
  grab(): void {
    noise(0.07, 0.18, 900);
    blip(170, 0.09, 'sine', 0.18);
  },
  place(): void {
    noise(0.06, 0.14, 500, 0, 2);
    blip(140, 0.1, 'sine', 0.14);
  },
  ratchet(): void {
    blip(230 + Math.random() * 60, 0.03, 'square', 0.06);
  },
  clank(): void {
    noise(0.16, 0.28, 520, 0, 2);
    blip(130, 0.22, 'sine', 0.22);
    blip(392, 0.1, 'square', 0.07, 0.02);
  },
  serve(): void {
    blip(1568, 0.09, 'triangle', 0.16);
    blip(2093, 0.12, 'triangle', 0.14, 0.07);
    blip(2637, 0.2, 'sine', 0.1, 0.14);
  },
  expire(): void {
    blip(120, 0.35, 'sawtooth', 0.18, 0, 65);
    noise(0.22, 0.12, 320, 0.05);
  },
  grumble(): void {
    blip(95, 0.3, 'sawtooth', 0.13, 0.1, 72);
  },
  whoosh(): void {
    noise(0.3, 0.16, 900, 0, 0.8);
  },
  clang(): void {
    noise(0.24, 0.32, 360, 0, 3);
    blip(320, 0.28, 'square', 0.1, 0, 170);
    blip(96, 0.4, 'sine', 0.18, 0.02);
  },
  squeak(): void {
    blip(1150, 0.12, 'sine', 0.1, 0.1, 1900);
  },
  cry(): void {
    blip(660, 0.18, 'square', 0.06, 0, 330);
    blip(520, 0.22, 'square', 0.05, 0.16, 260);
  },
  thud(): void {
    blip(90, 0.12, 'sine', 0.2);
    noise(0.08, 0.15, 300, 0, 1.5);
  },
  heart(): void {
    blip(1046, 0.12, 'sine', 0.13);
    blip(1568, 0.2, 'sine', 0.11, 0.09);
  },
  babble(pitch: number): void {
    const base = 320 * pitch;
    for (let i = 0; i < 3; i++) {
      blip(base * (0.8 + Math.random() * 0.7), 0.06, 'square', 0.06, i * 0.09);
    }
  },
  gameover(): void {
    blip(620, 0.7, 'sine', 0.18, 0, 170);
    blip(220, 0.8, 'sawtooth', 0.1, 0.35, 104);
    blip(164, 0.9, 'sawtooth', 0.09, 0.75, 82);
  },
};