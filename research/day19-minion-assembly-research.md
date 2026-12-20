# Day 19 — "Your own Sims" → Minion assembly line: research

Date: 2026-12-19. Door task: *"Create a Sims-like simulation of a school, a café or some exotic
place. The original Sims had green diamonds and a certain hazard involving swimming pool ladders.
What will yours have?"*

User's reinterpretation: **Despicable Me minions on an assembly line, Overcooked-style** — orders
from the boss with timers, minions fetch specific parts from specific boxes, fast enough. 2D
top-down. Research below; plan in `day19-plan.md`.

## Sources

1. **Game Design Deep Dive: Building truly cooperative play in Overcooked** — iThrive Games (2023)
   https://ithrivegames.org/blog/ — premise: deliver orders as fast as you can or upset customers;
   constant communication under chaos is the fun engine.
2. **Overcooked review** — PC Gamer (2016)
   https://www.pcgamer.com/games/adventure/overcooked-review/ — quick role-swap communication is
   what conquers hard stages.
3. **Overcooked 2 tips / "Does the Order Matter?" efficiency guides** (2019, 2026) — orders have
   patience meters; expired orders drop and cost you; tips scale with delivery speed; **serving in
   displayed order boosts the tip multiplier**; watch the near-expiry orders first.
4. **ACM: Fostering Social Interaction Through Game Design (case study of the Overcooked lineage)**
   https://dl.acm.org/doi/full/10.1145/3815598.3815674 — mechanics-as-conversation; friction is
   intentional.
5. **Minions** — Despicable Me Wiki / Illumination Wiki / Heroes Wiki (snippets)
   https://despicableme.fandom.com/wiki/Minions , https://hero.fandom.com/wiki/Minions — yellow
   pill bodies; **metal goggles sized to eye count**; blue denim overalls with Gru's emblem; black
   gloves, small black boots.
6. **Minion heights / faces** — Blokees + Halloweencostumes blogs (2025–26)
   Tall ≈ Kevin (~3.5 ft), medium ≈ Stuart (~3 ft, one centered eye, side-swept hair), short ≈ Bob
   (two eyes, heterochromia brown/green, tiny balding tuft, teddy bear). Post-DM2: aligned teeth;
   hairstyles vary (combed, spiked, buzz cut, balding).
7. **Minion lore changes** — Cracked (2024)
   https://www.cracked.com/article_42998_an-original-despicable-me-screenwriter-couldnt-believe-that-universal-changed-their-minions-lore.html
   — early draft: minions are *manufactured in Gru's lab* (Nefario's blueprints); Universal changed
   it. Factory-in-the-lab aesthetic is canon-adjacent.
8. **Drowning / pool ladders** — Sims Wiki + Sims 2 strategy guide (GameFAQs)
   https://sims.fandom.com/wiki/Drowning — the ladder is the only way out of a pool; **remove the
   ladder while a Sim swims and they tread water until they die**; deaths are logged as "suspicious
   pool ladder accidents". The green diamond = the plumbob over the active Sim.
9. **TV Tropes: Despicable Me** — https://tvtropes.org/pmwiki/pmwiki.php/WesternAnimation/DespicableMe2010
   — Gru's lab look: clean vector-ish machinery, blue/grey palette, big monitors.

(Fandom/Blokees pages are JS-heavy; details above came from search snippets, cross-checked across
three wikis. Enough for sprite canon — verify final designs against reference frames during build.)

## What Overcooked actually does (the loop we're borrowing)

- **Order tickets** spawn on a timer, each with a **patience meter**; expiry = lost customer + lost
  points. The visible queue is the player's to-do list.
- **Stations are spatially separated** (prep / cook / plate / serve / wash) so every dish costs
  walking. Friction *is* the game.
- **Scoring**: stars by dishes served inside the level's time limit; tips scale with speed; OC2
  adds an in-order tip multiplier. Failure is comic, never punishing (burnt dish ≠ game over).
- **Level hazards** (rivers, fires, teleports, conveyors) split the map and force rerouting —
  obstacles are puzzle pieces, not punishments.
- **Chaotic-but-fair**: every mistake is recoverable by re-doing a step; the fun is triage.

## Transposing to minion-direction (our twist)

In Overcooked the *player* is the cook. Here the **minions are the cooks and the player is the
director** — closest analogues: **Lemmings** (assign destinations to obedient-but-dumb agents) +
**Sims** (indirect command of autonomous agents) + Overcooked's order pressure. Design consequences:

- Minions are agents with a command interface (tap-select → tap-target), grid pathfinding (A*),
  and per-minion jobs (fetch part → deliver to bench → bench assembles → deliver to boss window).
- **Bumbling is a feature, not a bug**: canon minions are distractible, food-motivated and
  clumsy. Tunable "clumsiness" (wrong-box grabs, dropped parts, distraction pauses, collisions)
  creates the Overcooked chaos organically — the player's job is triage and re-issue.
- **Sims nods required by the door**: (a) a **plumbob** — green diamond hovering over the selected
  minion; (b) a **hazard answering "what will yours have?"** — candidates researched below;
  (c) optionally tiny moodlets (minions hum/dance when idle, groan when their part gets stolen).
- **Hazard candidates** (all comic, none lethal — Minions must respawn/keep working):
  - **Goo vat/pit** mid-floor: fall in → splash → a colleague must fish them out (rescue
    sub-objective; splits the map like an OC obstacle).
  - **Conveyor drag**: idle minion on a belt rides into the packaging press (comic squash →
    re-inflates at the charging dock).
  - **Pool + ladder** (literal Sims joke): small pool in a corner; minion falls in, panic rises,
    player raises the ladder in time or they get fished out by a crane hook anyway.
  - **Banana peels**: slip-and-slide chaos zones (minions love bananas — canon).
- **Boss**: Gru (desk/booth corner, or monitor wall) — angry animation on expired orders; voice =
  synth grumble (all-audio-synth house rule; minion babble "bi-do/poopaye"-style gibberish +
  laughs are synthesizable too).
- **Items**: Gru's gadgets (freeze ray, shrink ray, fart gun…) built from 2–4 parts each — part
  silhouettes must read at ~40px on a phone.

## House constraints (from AGENTS.md + template)

- Repo `advent-of-slop-19-<slug>`, Pages-from-Actions, rewrite index.html meta + keep badge script,
  relative paths, no server, no runtime deps, `pnpm build` (node 26 at ~/.local/node-x64) green
  before every push; preview.png 1200×630; README sources + how-it-was-made + tokens.
- Single canvas + DOM toolbar/dialogs; portrait AND landscape from the start; touch-first input.
- Fixed-substep sim, try/catch around rAF body (stash on window), audio wakes on first gesture,
  adaptive quality if needed. Day 18's file layout (state/render/ui/audio/waves split) is the base.
- Headless verification: playwright chromium at ~/.cache/ms-playwright (executablePath pinned),
  deterministic in-page probes for agent paths/timers.