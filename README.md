# Minion Shift

Day 19 of [Advent of AI Slop](https://advent-of-slop.quesma.com) — the door's task was
"Your own Sims": a Sims-like simulation of an exotic place, with the original's green diamonds and
its pool-ladder hazard. This entry answers with Gru's factory: **Despicable Me minions on an
assembly line**, in the shape of those cooking games. Orders arrive on a monitor wall with patience
rings; you tap a minion (the green plumbob marks your pick — the Sims nod), tap a crate, and it
fetches the part the hungriest order needs; benches assemble Gru-verse gadgets (Shrink Ray, Freeze
Ray, Model Rocket, PX-41, Sharkrocket…); a minion carries the finished gadget down onto the
conveyor, and **the compactor at the belt's end ships it** — that's the payout. The hazard the door
asks for: **the conveyor bites back** — placing a gadget rolls a 10% catch (50% with a crowd
nearby who could "push him in"), the caught minion rides the belt crying "Help!" until you tap him
and tap the floor to pull him off, or the press gets him (Sims death-log toast: "met with a
suspicious conveyor accident"). Idle minions sit in the break room — and if all four sit at once
they start a brawl that can knock one out. Endless: three expired orders and Gru fires the crew.

## How it plays

- **Tap a minion** → plumbob. **Tap a crate / bench / gadget / dropped part** → that minion does
  the job; with nobody selected, the nearest sitting or standing minion goes. A successful command
  spends the pick. Each new order is round-robin assigned to bench A or B, and every part of that
  order rides to that one bench, so a recipe can never split across two tables. When a bench ships
  a gadget it immediately re-checks its buffer and assembles any leftover complete order.
- **Tap a ready order card** (or the glowing gadget) → a minion walks to the bench, lifts the
  gadget there, and carries it to the belt; the ring greys to "ON THE BELT" and the compactor
  ships it for score.
- Score = (100 + speed bonus) × streak multiplier. Every fifth shipped order restores one of Gru's
  three patience hearts; each expired order costs one. Zero hearts ends the shift.
- **The belt bites**: placing a gadget rolls a catch (10%, or 50% within 45 px of another minion).
  Stuck minions ignore auto-dispatch and only respond to you: tap him, tap the floor. Reach the
  press and he's compacted — dizzy, soot-marked, back to the break room.
- **Idle = home**: when a job ends the minion stands in place for 1.5 s (crowding the tables —
  which is what makes the catch rolls bite), then walks back to the break room and sits. Four
  sitters start a brawl (blows, impact stars, knockout chance) — keep the crew busy or lose one to
  a scuffle.
- Difficulty ramps with time and deliveries: faster orders, shorter patience, more concurrent
  tickets, bigger recipes (2 → 3 → 4 parts), faster belt.
- Pause (button or Esc), auto-pause on tab blur, mute toggle, first-run tutorial.

## Sources

Everything on the page is drawn or synthesized in code — no images, no samples, no network calls.
Design research (see `research/` for the full notes):

- Overcooked design analysis: *Game Design Deep Dive: Building truly cooperative play in
  Overcooked* (iThrive, 2023), PC Gamer's 2016 review, Overcooked 2 efficiency guides (patience
  meters, tip multipliers, spatial friction) — the order/ticket loop transposed to directed minions.
- Minion character canon: Despicable Me / Illumination / Heroes wikis (goggles sized to eye count,
  denim overalls with Gru's emblem, heights and hairstyles of Kevin/Stuart/Bob/Dave) —
  https://despicableme.fandom.com/wiki/Minions
- Minion lore: Cracked, "An Original Despicable Me Screenwriter Couldn't Believe…" (minions
  manufactured in Gru's lab) —
  https://www.cracked.com/article_42998_an-original-despicable-me-screenwriter-couldnt-believe-that-universal-changed-their-minions-lore.html
- The Sims hazards being answered: Sims Wiki drowning / pool-ladder deaths and the plumbob —
  https://sims.fandom.com/wiki/Drowning
- Gru's lab aesthetic: TV Tropes, Despicable Me — https://tvtropes.org/pmwiki/pmwiki.php/WesternAnimation/DespicableMe2010

## How it was made

- Model: Qwen4 35B A3B (Basalt NVFP4), running in OpenCode.
- Tokens for this session as of the final push: 12,282,270 in / 313,697 out / 44,717 reasoning / 49,792,920 cache-read.
- Single-canvas TypeScript (vite + tsc, no runtime deps): fixed-substep sim, grid A* with
  string-pulled smoothing, all vector canvas art, all-WebAudio synth (including per-minion babble,
  cry warbles and brawl thuds), DOM order cards over the canvas. Landscape and portrait worlds
  re-tool live on orientation change.
- Balance is probe-driven: headless Chromium scripted players (idle / greedy / good) at 8× sim
  speed set the difficulty curve. The probes also caught real bugs (sticky selection, dispatch-time
  part claims, orphaned buffer tags, sitting-on-the-belt leaks, cargo riding under its stuck
  placer).
- Post-ship rework (2026-12-22): the boss window was removed entirely after a playtest found the
  portrait delivery spot unreachable; the conveyor now both ships gadgets and hosts the catch /
  rescue / compaction hazard, and idle minions sit in the break room (with brawls) instead of
  milling.
- `public/preview.png` is a 1200×630 screenshot of a staged live shift (minion stuck mid-belt
  crying with his cargo ahead, ON THE BELT card, seated crew), not a generated bitmap.

## Commands

```sh
pnpm install
pnpm dev      # http://localhost:5173/
pnpm build    # typecheck and build to dist/
```