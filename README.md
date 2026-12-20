# Minion Shift

Day 19 of [Advent of AI Slop](https://advent-of-slop.quesma.com) — the door's task was
"Your own Sims": a Sims-like simulation of an exotic place, with the original's green diamonds and
its pool-ladder hazard. This entry answers with Gru's factory: **Despicable Me minions on an
assembly line**, in the shape of those cooking games. Orders arrive on a monitor wall with patience
rings; you tap a minion (the green plumbob marks your pick — the Sims nod), tap a crate, and it
fetches the part the hungriest order needs; benches assemble Gru-verse gadgets (Shrink Ray, Freeze
Ray, Model Rocket, PX-41, Sharkrocket…); you send the finished gadget to the boss window before the
ring empties. The hazard the door asks for: **the conveyor eats loiterers** — stand still on the
belt and it drags you into the press, with a Sims-death-log toast ("met with a suspicious conveyor
accident"). Endless: three expired orders and Gru fires the crew.

## How it plays

- **Tap a minion** → plumbob. **Tap a crate / bench / gadget / dropped part** → that minion does
  the job; with nobody selected, the nearest idle minion goes. A successful command spends the
  pick.
- **Tap a ready order card** (or the glowing gadget) → deliver it to the boss window.
- Score = (100 + speed bonus) × streak multiplier. Every fifth on-time delivery restores one of
  Gru's three patience hearts; each expired order costs one. Zero hearts ends the shift.
- The belt drifts anything standing on it; idle minions brace for 1.5 s, then scramble or get
  carried. Swept minions drop their cargo as floor pickups and re-inflate at the break room,
  soot-marked and dizzy.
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
- Tokens for this session as of the final push: 118,551 in / 262,934 out / 0 reasoning /
  30,996,162 cache-read.
- Single-canvas TypeScript (vite + tsc, no runtime deps): fixed-substep sim, grid A* with
  string-pulled smoothing, all vector canvas art, all-WebAudio synth SFX (including per-minion
  babble), DOM order cards over the canvas. Landscape and portrait worlds re-tool live on
  orientation change.
- Balance is probe-driven: headless Chromium scripted players (idle / greedy / good) at 8× sim
  speed set the difficulty curve — idle dies ~100 s, greedy ~204 s / 11 gadgets, good ~196 s / 10.
  The probes also caught real bugs (sticky selection, dispatch-time part claims, orphaned buffer
  tags, idle milling walking into the press).
- `public/preview.png` is a 1200×630 screenshot of a staged live shift (gadget glowing on the
  bench, ready card waiting, plumbob on a selected minion), not a generated bitmap.

## Commands

```sh
pnpm install
pnpm dev      # http://localhost:5173/
pnpm build    # typecheck and build to dist/
```