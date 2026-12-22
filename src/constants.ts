// Palette, world presets, minion + part definitions, tunables.

import type { MinionDef, PartId, Recipe, Vec } from './types';

export const WORLD = {
  landscape: { w: 960, h: 600 },
  portrait: { w: 640, h: 960 },
  /** Viewport aspect >= this → landscape world. */
  switchAspect: 1.15,
} as const;

export const CELL = 20;
export const MINION_RADIUS = 13;
export const WALK_SPEED = 122;
export const CARRY_SPEED = 104;
export const GRAB_TIME = 0.6;
export const OFFER_TIME = 0.45;
export const DELIVER_TIME = 0.55;
export const STUN_TIME = 2.0;
export const PRESS_TIME = 0.55;
export const REINSTATE_TIME = 0.45;
export const BUNDLE_MAX = 6;
export const ASSEMBLE_TIME = 3.0;
export const PICKUP_TIME = 0.4;
export const PLACE_TIME = 0.4;
export const PICK_GADGET_TIME = 0.35;
/** How long a minion stands in place after a job before walking home. */
export const REST_TIME = 1.5;
export const ORDER_LEAVE_TIME = 0.9;
/** R2 baselines; the endless ramp (round 3) scales these. */
export const SPAWN_INTERVAL = 11;
export const PATIENCE_BASE = 48;
/** Break-room brawl: all four sitting → grace → blows → knockout chance. */
export const BRAWL_GRACE = 4;
export const BLOW_INTERVAL = 1.1;
export const KO_CHANCE = 0.5;
/** Belt catch roll when placing a gadget: base, and pushed-in crowd chance. */
export const CATCH_BASE = 0.1;
export const CATCH_PUSH = 0.5;
export const PUSH_RADIUS = 45;
export const MAX_ORDERS = 3;
/** Difficulty ramp: D = minutes survived + deliveries * 0.15. */
export const RAMP = {
  spawnPerMin: 0.7,
  spawnMin: 5,
  patiencePerMin: 2.2,
  patienceMin: 22,
  ordersPer2Min: 2,
  ordersMax: 4,
  beltPerMin: 0.06,
  beltMaxMult: 1.5,
} as const;
export const BEST_KEY = 'minion-shift-best';

export const PALETTE = {
  pageBg: '#171b24',
  floor: '#57627a',
  floorAlt: '#5e6a83',
  wall: '#39414f',
  wallTop: '#4a5464',
  monitor: '#232936',
  monitorEdge: '#1a1f29',
  screen: '#101521',
  screenGlow: '#2c3a55',
  belt: '#333944',
  beltChevron: '#5b6472',
  rail: '#8b95a5',
  caution: '#f2c230',
  cautionDark: '#2b2f38',
  press: '#454d5c',
  dockZone: '#67748d',
  dockLine: '#7c89a3',
  crate: '#7a6a52',
  crateLight: '#8f7d61',
  crateDark: '#5d503d',
  bench: '#77828f',
  benchTop: '#98a3b0',
  benchDark: '#59626e',
  steel: '#b9c2cc',
  steelDark: '#7d8794',
  minion: '#f6c90e',
  minionShade: '#d9a708',
  minionLine: '#7a5e00',
  denim: '#3b5b92',
  denimDark: '#2e4873',
  glove: '#23262c',
  boot: '#1c1f25',
  goggleGlass: '#eef4fa',
  plumbob: '#3ddc5a',
  glass: '#cfe8ff',
  text: '#e8edf5',
  textDim: '#9aa5b5',
  danger: '#e5484d',
  warn: '#f5a524',
  ok: '#46a758',
  shadow: 'rgba(10,14,22,0.28)',
  poof: '#dfe6ef',
} as const;

export const PART_COLORS: Record<PartId, string> = {
  lens: '#7fd1ff',
  coil: '#ffb347',
  battery: '#9be564',
  tank: '#c79bf7',
  nozzle: '#ff8fa3',
  fin: '#6ee7b7',
  vial: '#e879f9',
  gear: '#a8b2c0',
};

export const PART_NAMES: Record<PartId, string> = {
  lens: 'Lens',
  coil: 'Coil',
  battery: 'Battery',
  tank: 'Tank',
  nozzle: 'Nozzle',
  fin: 'Fin',
  vial: 'Vial',
  gear: 'Gear',
};

export const MINION_DEFS: MinionDef[] = [
  { id: 'kevin', name: 'Kevin', scale: 1.12, eyes: 2, hair: 'combed' },
  { id: 'stuart', name: 'Stuart', scale: 1.0, eyes: 1, hair: 'side' },
  { id: 'bob', name: 'Bob', scale: 0.86, eyes: 2, pupils: ['#6b4a2b', '#3f9e4d'], hair: 'tuft' },
  { id: 'dave', name: 'Dave', scale: 1.06, eyes: 2, hair: 'buzz' },
];

export const RECIPES: Recipe[] = [
  // Tier 1 — Gru's early junk, two parts each.
  { id: 'laser', name: 'Laser Pointer', tier: 1, parts: ['lens', 'battery'] },
  { id: 'taser', name: 'Taser', tier: 1, parts: ['coil', 'battery'] },
  { id: 'sprayer', name: 'Sprayer', tier: 1, parts: ['tank', 'nozzle'] },
  // Tier 2 — the classics, three parts.
  { id: 'shrink', name: 'Shrink Ray', tier: 2, parts: ['lens', 'coil', 'battery'] },
  { id: 'freeze', name: 'Freeze Ray', tier: 2, parts: ['tank', 'coil', 'nozzle'] },
  { id: 'rocket', name: 'Model Rocket', tier: 2, parts: ['tank', 'fin', 'battery'] },
  { id: 'px41', name: 'PX-41', tier: 2, parts: ['vial', 'nozzle', 'battery'] },
  // Tier 3 — rush orders, four parts.
  { id: 'shark', name: 'Sharkrocket', tier: 3, parts: ['gear', 'tank', 'fin', 'nozzle'] },
  { id: 'magnet', name: 'Mega Magnet', tier: 3, parts: ['coil', 'gear', 'battery', 'lens'] },
];

export const BABBLES = [
  'Ba-na-na!',
  'Poopaye!',
  'Bi-do!',
  'Tank yu!',
  'Bello!',
  'Kanika!',
  'Gelato!',
  'Po-tay-to!',
  'Affectionado!',
  'Me want banana!',
];

export const ACCIDENT_TOASTS = [
  '{name} met with a suspicious conveyor accident.',
  '{name} was thrown from the conveyor, allegedly.',
  '{name} discovered the press. The press discovered {name}.',
  'OSHA filing: {name}, conveyor-related incident (comic).',
];

export function dockSpots(preset: 'landscape' | 'portrait'): Vec[] {
  if (preset === 'landscape') {
    return [
      { x: 70, y: 545 },
      { x: 125, y: 562 },
      { x: 180, y: 545 },
      { x: 120, y: 508 },
    ];
  }
  return [
    { x: 70, y: 880 },
    { x: 128, y: 900 },
    { x: 186, y: 880 },
    { x: 122, y: 832 },
  ];
}