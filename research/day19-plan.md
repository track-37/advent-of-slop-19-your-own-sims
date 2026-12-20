# Day 19 plan — Minion assembly line ("Your own Sims")

Repo: `advent-of-slop-19-your-own-sims` (matches door title, day-11 precedent; in-game title
proposed: **Minion Shift**). Door task: Sims-like sim of an exotic place; original Sims had green
diamonds + a pool-ladder hazard. "What will yours have?" → **a conveyor press that eats idle
minions** (see §7) + plumbob over the selected minion (§9).

## 1. Concept (one line)

Endless top-down factory: Gru's monitor wall issues gadget orders with patience timers; you tap a
minion, tap a part box, and it fetches the part, the bench assembles, and you must get the finished
gadget to the boss window before the ticket expires — while a conveyor belt sweeps anyone who stands
still on it into the press.

## 2. Confirmed decisions (from Q&A, 2026-12-19)

| Fork | Decision |
|---|---|
| Control | Tap minion → tap target (plumbob marks selection) |
| Cargo | Gru's gadgets, built from parts fetched at boxes |
| Structure | **Endless factory**, score chase, localStorage best |
| Crew | 4 named minions (Kevin, Stuart, Bob, Dave), **strictly obedient** — commands always executed correctly |
| Art | Flat cartoon vector, all drawn in code, no image assets |
| Boss | Gru on a monitor wall (Big-Brother cameras on the floor, his face on screens) |
| Hazard | Conveyor press — punishes standing still (my pick from your "punish standing still or ignore" answer; vetoable) |

Clumsiness is OUT (obedient crew) — chaos comes from order pressure, box/bench contention, routing
and the belt, not from minions misbehaving. Idle flavour (humming, looking around, tiny dances) is
visual only and never breaks a command.

## 3. Core loop

1. **Order cards** (max 2→4 active, queued overflow) appear on the boss wall: gadget icon + name,
   part icons (filled/empty), patience ring.
2. **Fetch leg**: tap minion → tap part box (valid boxes glow). Minion pathfinds (A*), grabs a part
   (~0.6 s), then **auto-carries it to the assembly bench** — one tap per part, phone-friendly.
3. **Assemble leg**: when all parts of an order are at a bench, the bench builds for ~3 s (sparks,
   ratchet synth); finished gadget waits on the bench (occupies its slot).
4. **Serve leg**: tap a free minion → tap the boss window; gadget delivered before the ring empties.
5. **Scoring**: base 100/gadget × streak multiplier (+0.1 per on-time delivery, cap ×3) + speed
   bonus (remaining patience % × 50). On-time delivery charges the boss meter; expiry spends a heart.
6. **Fail**: 3 hearts on the monitor wall; each expired order −1; 0 hearts → "GRU HAS FIRED THE
   CREW" game-over card (score, best, gadgets built, time survived) + restart.

QoL dispatch: tapping a part box with **no minion selected** auto-assigns the nearest idle minion
(one-tap play for thumbs; explicit directing remains for triage). Tapping a selected minion again /
empty floor deselects. Queued waypoints (tap box → tap box) chain up to 2 stops.

## 4. Factory floor (single screen, no scroll — day-18 FOCUS lesson)

Logical world 960×600, letterbox-fit to canvas; zones derived from `clientWidth/Height` (day-2/day-16
lessons), portrait and landscape both laid out from the start.

- **Top wall: monitor bank** — Gru's face (mood: calm → yellow → red), 3 hearts, score/streak,
  camera icons. The boss window (serve point) is a hatch at the wall's right end.
- **Left + right + bottom walls: 8 part boxes** (lens, coil, battery, tank, nozzle, fin, vial,
  gear) with big icons + counts. One minion occupies a box at a time; others queue in a visible ring
  (contention = the traffic engine; strictly-obedient minions still queue politely).
- **Centre: 2 assembly benches** (upgrade-free; slot contention matters).
- **Conveyor strip** crossing the floor between the boxes and benches (see §7).
- **Bottom-left corner: charging dock** — where idle minions stand and where swept minions re-inflate.
- Fixed decor: Gru's emblem painted on the floor, crates, caution stripes, "SAFETY FIRST" sign
  (irony), coffee cups. Everything code-drawn vector.

## 5. Minions (canon-accurate, from research doc §6)

| Name | Build | Eyes | Hair |
|---|---|---|---|
| Kevin | tall | 2 | combed up |
| Stuart | medium | 1 (centred) | side-swept |
| Bob | short | 2, heterochromia (brown/green) | balding tuft |
| Dave | medium-tall | 2 | buzz cut |

All: yellow pill body, metal goggles (strap + lens rings, glint highlight), denim overalls with
Gru's "G" emblem, black gloves + small boots. Top-down read: head dominates, goggles + hair mark
facing, gloves swing at the sides in the walk cycle, body bob + squash. Selected minion gets the
**green plumbob** bobbing above it (Sims nod #1). Names float tiny above idle minions; the selected
one's name highlights.

## 6. Gadgets & recipes (tunable in balance round)

Part boxes (8): lens, coil, battery, tank, nozzle, fin, vial, gear.
Gadgets (5, Gru-verse): **Shrink Ray** (lens+coil+battery), **Freeze Ray** (tank+coil+nozzle),
**Model Rocket** (tank+fin+battery), **PX-41** (vial+nozzle+battery), **Sharkrocket** (gear+tank+fin,
"rush order from a rival — don't ask"). Recipe difficulty ramps 2→3→4 parts by mixing in a
fourth part late-game (e.g. rocket + gear). Order card shows part icons only — no reading needed.

## 7. Hazard: the conveyor press (answers "what will yours have?")

- The belt runs across the floor at a slow constant speed (**slower than minion walk speed**):
  a moving minion can fight across; an idle/stunned one is swept.
- **Standing still on the belt = swept** → rides to the press end: comic stamp/squash, minion
  re-inflates at the dock soot-marked, 2 s stunned, toast: **"Bob met with a suspicious conveyor
  accident."** (Sims death-log joke — the door's pool-ladder hazard, transposed.) Obedience: the
  swept minion's last command auto-resumes after the stun if it still makes sense; else it returns
  to the dock.
- **Carrying something when swept**: drops the part/gadget on the nearest belt-free tile — it
  becomes a glowing pickup (tap minion → tap item). Recoverable, creates triage moments.
- Belt speed rises gently with difficulty tiers. Docks and queues are placed off the belt so only
  player-parked minions and mid-crossing stalls get caught.

## 8. Endless ramp

Continuous difficulty, tier banner ("SHIFT 2…") every ~60 s:
- order spawn interval 12 s → −8%/tier (floor 4.5 s);
- patience 45 s → −5%/tier (floor 18 s);
- part count 2 → 3 (tier 3) → 4 (tier 6); active orders 2 → 3 → 4;
- belt speed +6%/tier (cap ×1.5);
- hearts regen: every 5th on-time delivery refunds +1 heart (cap 3).
Target curve (probe-verified): idle player dies < 60 s; greedy player ~2–3 min; skilled play 5+ min.

## 9. UI / input

- HUD top: score, streak ×mult, hearts on the monitor wall (diegetic).
- Order cards: right edge column (portrait: bottom sheet row), each with gadget icon, part icons,
  patience ring; expiry crumples the card.
- Selected-minion chip: name + plumbob + "cancel" tap target.
- Valid-target glow while a minion is selected (boxes with wanted parts, ready bench, boss hatch,
  dropped items).
- Tutorial overlay (3 steps, dismissible, first run only, localStorage): tap a minion → tap the
  glowing box → deliver the gadget. Pause button; auto-pause on tab blur.
- Touch-first, generous hit radii (~28 px world), mouse works; no keyboard requirement.

## 10. Art direction

Flat cartoon vector: bold outlines, bright minion yellow (#F5C518-ish) + denim blue against a
cool grey/blue factory palette (Gru's lab, research §9), soft ellipse shadows, one light direction
(top-left), goggle glints, caution-stripe accents. No textures, no assets — all canvas paths.
Palette + geometry live in `constants.ts` so the polish round is a tuning pass, not a rewrite.

## 11. Audio (all-synth WebAudio, wake on first gesture — house rule)

Fetch click, grab thunk, bench ratchet + assembly clanks, serve cha-ching + Gru hum, expiry buzz +
monitor-wall grumble, belt hum (gain scales with nearby minions), sweep whoosh + press CLANG,
re-inflate squeak, minion babble blips ("bi-do", "poopaye"-style formant gibberish) on command ack
and random idles, game-over slide whistle + sad trombone-ish synth. Music: none or a minimal
factory-beat loop (decide in R4;babble carries the character).

## 12. Architecture (mirror day-18 layout; no runtime deps; TS strict)

```
src/
  types.ts      constants.ts   (world size, palette, recipes, tunables)
  factory.ts    (layout, zones, stations, belt, dock, decor)
  minions.ts    (agent model: commands, obedience, queueing, stun, babble timers)
  orders.ts     (order generation, patience, tiers/ramp, scoring, hearts)
  path.ts       (grid A* + box-occupancy queues)
  render.ts     (all vector drawing, plumbob, glows, walk cycles, effects)
  ui.ts         (HUD, order cards, tutorial, pause, game-over, toasts)
  audio.ts      (synth voices + one master chain)
  state.ts      (menu/playing/paused/over machine, localStorage best)
  main.ts       (rAF loop with try/catch → window.lastFrameError; input routing; resize)
  badge.ts      (template badge, kept)
```

- Fixed-substep sim (1/60 accumulator); render interpolates.
- Debug hooks for headless probes: `window.minionGame = { state, tap(x,y), spawnOrder(), setSpeed(),
  stats() }`.
- Build: `export PATH="$HOME/.local/node-x64/bin:$HOME/.local/bin:$PATH"`; `pnpm build` green before
  every push; CI Publish watcher per push.

## 13. Balance probes (headless, deterministic)

Scripted bots on the debug hooks: **idle** (hazard + expiry pacing), **greedy** (nearest idle minion,
lowest-patience part), **good** (finish near-complete orders first, fast serves). Measure deliveries/
expiries/time-to-game-over at t = 0–6 min; tune §8 constants until the target curve holds. Also
probe: pathfinding reaches every box from every dock, no deadlock with 4 minions + queues, swept
drop/recover cycle, rAF survives abuse (window.lastFrameError stays null).

## 14. Build rounds (each = commit `Day 19, round N: …` + push + CI green)

- **R0** — generate repo + Pages-from-Actions, clone, index.html meta/badge rewrite, placeholder page.
- **R1** — floor + layout render, 4 canon-accurate minions, walk cycles, tap-select → tap-move with
  A*, plumbob, letterbox + portrait/landscape.
- **R2** — orders, part boxes, fetch/carry/assemble/serve loop, order cards + patience rings,
  scoring + streak.
- **R3** — endless ramp, hearts + game over + best, conveyor hazard (sweep, drop, recover, toast),
  pause + auto-pause.
- **R4** — art polish pass, full audio set, tutorial overlay, hit-radius + layout tuning on phone
  viewports.
- **R5** — balance probes + tuning; **preview.png 1200×630 candidate → your approval → promote**;
  README (sources + how-it-was-made + tokens from opencode.db); final push; submit URLs.

## 15. Verification checklist (per round)

`pnpm build` green · headless screenshot landscape + portrait · tap-driven flow tested with real
`page.click` (day-16 lesson: programmatic clicks hide broken tap flows) · probe bots run a full
60 s sim · no console errors, `window.lastFrameError` null · preview URL smoke test after push.

## 16. Open items (answer anytime, defaults in bold)

1. Repo name: **`advent-of-slop-19-your-own-sims`** vs a content-descriptive slug (e.g. `-minion-shift`).
2. In-game title: **Minion Shift** vs "Minions at Work" vs something you name.
3. Gadget list (§6): **the 5 above** — swap anything?
4. Preview art: **page screenshot** vs generated artwork candidate (approval flow either way).
5. Hazard veto: conveyor press stays? (**yes** per your "punish standing still" steer) — removal is
   a one-constant change if you'd rather the door question go unanswered.