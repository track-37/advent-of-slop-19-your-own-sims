// Shared types for Minion Shift.

export interface Vec {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type PartId =
  | 'lens'
  | 'coil'
  | 'battery'
  | 'tank'
  | 'nozzle'
  | 'fin'
  | 'vial'
  | 'gear';

export type HairKind = 'combed' | 'side' | 'tuft' | 'buzz';

export interface MinionDef {
  id: string;
  name: string;
  /** Body height scale (Kevin tall … Bob short). */
  scale: number;
  eyes: 1 | 2;
  /** Bob's heterochromia: pupil colors left→right. */
  pupils?: [string, string];
  hair: HairKind;
}

export type MinionPhase =
  | 'sit' // sitting in the break room (the idle state)
  | 'walk' // following a path (home, wander-rescue or commanded)
  | 'grab' // at a box, taking a part
  | 'carry' // walking to a bench with a part
  | 'offer' // at a bench, handing parts over
  | 'toBelt' // carrying a finished gadget to its belt drop point
  | 'pickGadget' // at the bench, lifting the finished gadget
  | 'placing' // putting the gadget onto the belt
  | 'stand' // standing in place after a job, before walking home
  | 'stuck' // caught by the belt, crying for help, drifting to the press
  | 'pickup' // arriving at a dropped item
  | 'swept' // riding the belt into the press
  | 'pressed' // getting stamped (squash animation)
  | 'reinstate' // popping back at the dock
  | 'stunned'; // dizzy after a compactor or scuffle knockout

export type CommandKind = 'wander' | 'home' | 'fetch' | 'toBench' | 'toBelt' | 'toItem';

export interface Command {
  kind: CommandKind;
  /** Target box id for fetch. */
  boxId?: number;
  partId?: PartId;
  /** Target bench id for toBench. */
  benchId?: number;
  /** Target item id for toItem. */
  itemId?: number;
  /** Order this fetch is tagged for. */
  orderId?: number;
  /** Destination world point (wander). */
  to?: Vec;
}

export interface Minion {
  def: MinionDef;
  x: number;
  y: number;
  /** Facing angle in radians; -PI/2 is up. */
  facing: number;
  phase: MinionPhase;
  /** Walk animation clock, advances while moving. */
  walkT: number;
  /** Current path waypoints (world coords), consumed front to back. */
  path: Vec[];
  /** Speed multiplier source: carrying heavy gadget is slower. */
  speed: number;
  command: Command | null;
  /** Box this minion is queued/reserved for. */
  boxId: number | null;
  /** Item being carried, if any. */
  carryingPart: PartId | null;
  carryingGadget: { orderId: number; recipe: Recipe } | null;
  /** The order a carried part is tagged for (set when the fetch is dispatched). */
  carryOrderId: number | null;
  /** Bench this minion is heading to / offering at. */
  benchId: number | null;
  /** Retry timer while carrying with no bench available. */
  retryT: number;
  /** Comic lunge timer during break-room scuffles. */
  lungeT: number;
  /** Cry-for-help timer while stuck on the belt. */
  cryT: number;
  /** Stand-in-place timer after a job, before walking home. */
  restT: number;
  /** Grab/offer/deliver timers count down. */
  phaseT: number;
  homeSpot: Vec;
  /** Babble bubble. */
  babbleT: number;
  babbleText: string;
  babbleCd: number;
  /** Stun/soot after a press accident. */
  stunT: number;
  sootT: number;
  /** Selected by the player? */
  selected: boolean;
  /** Last command auto-resumed after stun (obedience). */
  resume: Command | null;
  /** Press animation state. */
  pressT: number;
  /** Small per-minion random seed offset for idle variety. */
  seed: number;
}

export interface BoxSpot {
  id: number;
  partId: PartId;
  x: number;
  y: number;
  /** Unit vector pointing away from the wall the box sits on. */
  fx: number;
  fy: number;
  /** Queue slots in front of the box (front first). */
  slots: Vec[];
  /** Minion currently grabbing/heading as queue front. */
  reservedBy: string | null;
  /** Queue behind the reservation, front first. */
  queue: string[];
}

export interface Recipe {
  id: string;
  name: string;
  tier: 1 | 2 | 3;
  parts: PartId[];
}

export type OrderState = 'active' | 'assembled' | 'riding' | 'done' | 'expired';

export interface Order {
  id: number;
  recipe: Recipe;
  patience: number;
  patienceMax: number;
  state: OrderState;
  /** Seconds the crumple/leaving animation has been running. */
  leavingT: number;
  /** The bench this order's parts are bound for (reserved at dispatch). */
  benchId: number | null;
}

export interface BenchPart {
  part: PartId;
  orderId: number;
}

export interface BenchState {
  id: number;
  buffer: BenchPart[];
  assembling: { orderId: number; t: number; dur: number } | null;
  gadget: { orderId: number; recipe: Recipe } | null;
  /** Minion fetching this bench's finished gadget, if any. */
  claimer: string | null;
}

export interface DropItem {
  id: number;
  part: PartId;
  orderId: number | null;
  x: number;
  y: number;
}

/** A finished gadget riding the conveyor toward the compactor. */
export interface BeltItem {
  id: number;
  orderId: number;
  recipe: Recipe;
  x: number;
  y: number;
  /** Patience fraction banked at assembly time (speed bonus). */
  speedFrac: number;
}

export interface Bench {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BeltLayout {
  /** Belt band rectangle. */
  band: Rect;
  /** Direction of travel (unit). */
  dx: number;
  dy: number;
  speed: number;
  /** Press housing rectangle (obstacle) at the belt's end. */
  press: Rect;
  /** X (or y) coordinate where the press mouth is — past this, sweep. */
  pressMouth: number;
  horizontal: boolean;
}

export interface DockLayout {
  /** Painted plaza rectangle minions mill around. */
  zone: Rect;
  spots: Vec[];
}

export interface Layout {
  w: number;
  h: number;
  preset: 'landscape' | 'portrait';
  wallInset: number;
  monitorH: number;
  /** Walkable floor rect. */
  floor: Rect;
  boxes: BoxSpot[];
  benches: Bench[];
  belt: BeltLayout;
  dock: DockLayout;
  obstacles: Rect[];
  grid: {
    cell: number;
    cols: number;
    rows: number;
    blocked: Uint8Array;
  };
}

export interface Toast {
  id: number;
  text: string;
  t: number;
  life: number;
}

export interface View {
  scale: number;
  offsetX: number;
  offsetY: number;
  cssW: number;
  cssH: number;
  dpr: number;
}

export interface Sim {
  phase: 'play' | 'paused' | 'over';
  time: number;
  layout: Layout;
  minions: Minion[];
  selected: string | null;
  toasts: Toast[];
  nextToastId: number;
  /** Belt animation clock. */
  beltT: number;
  /** Orders on the boss wall. */
  orders: Order[];
  /** Runtime state of each bench (geometry lives in layout). */
  benches: BenchState[];
  /** Dropped parts waiting to be picked up. */
  items: DropItem[];
  /** Finished gadgets riding the belt. */
  beltItems: BeltItem[];
  score: number;
  streak: number;
  deliveries: number;
  /** Gru's patience hearts; zero fires the crew. */
  hearts: number;
  /** Flash timer on the monitor wall after an expiry. */
  gruFlashT: number;
  /** Tier last announced with a shift banner. */
  lastTier: number;
  /** Best score this browser has ever seen. */
  best: number;
  /** Break-room brawl timers: grace, blow clock, blow count. */
  brawlT: number;
  blowT: number;
  blowCount: number;
  /** Probe hook: force the next gadget placement to catch its placer. */
  forceCatch: boolean;
  /** Round-robin pointer for assigning new orders to benches (A/B). */
  nextBench: number;
  spawnT: number;
  nextOrderId: number;
  nextItemId: number;
  nextBeltItemId: number;
  /** Effects: floating texts, poofs, sparks (R2+). */
  floaters: { x: number; y: number; text: string; t: number; life: number; color: string }[];
  poofs: { x: number; y: number; t: number; life: number; r: number }[];
  sparks: { x: number; y: number; vx: number; vy: number; t: number; life: number; color: string }[];
}