# Lanterndeep — The Sunken Labyrinth

[![make.fun competition](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/nexrodestro/lanterndeep-maze/rank.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/nexrodestro/lanterndeep-maze/reward.svg)](https://make.fun/c/best-maze-game-20261212-1200)

Entered in the make.fun [best maze game competition](https://make.fun/c/best-maze-game-20261212-1200).

A complete original maze game for the desktop browser. Twelve drowned
mazes across four biomes (Tideglass Grotto, the Emberworks, Verdant Ruin,
Starvault Deep), plus a daily descent and an endless mode. Every maze is
procedurally generated from a seed — recursive backtracker, randomized
Prim, randomized Kruskal and Wilson loop-erased generation rotate by level,
with braided dead ends so loops and escape routes exist.

## Screenshots

Real renders of the game at 1280×480, staged deterministically with
`?shot=title|mid|late|win&seed=7`: title and modes, a mid-run in the
Emberworks with the brass key held and the locked gate ahead, a late run
in Starvault Deep with the gate open and the portal in frame, and the
portal-reached win screen with stars and run stats.

## How to play

Open `game/index.html` in a browser (static files, fully offline, no
network requests).

- **WASD / arrow keys** walk the corridors; **click any corridor** and the
  keeper pathfinds there (breadth-first search).
- Find the **brass key** hidden in a dead end, open the **locked gate**,
  and reach the glowing **EXIT portal** — it is charted with a star on
  your map from the start, because the way out is worth finding.
- **Sun-shards** hide in dead ends and raise your score; **tide-vent
  traps** and patrolling **wisp sentries** cost you time.
- Your **chart fills in as you explore**; the run is **timed and counted**
  (timer, move counter, par time, explored percentage, score).
- Three difficulties (Wanderer / Keeper / Abyssal) change lantern radius,
  sentry speed, penalties and score multiplier. Best times and campaign
  progress persist in `localStorage`. Sound is synthesized live with
  WebAudio — no audio files. `P` pause, `H` help, `M` mute, `R` restart.

## Source layout

- `game/src/maze.js` — seeded generators (4 algorithms), braiding, BFS solver
- `game/src/world.js` — exit/key/gate/shard/trap/sentry placement with
  reachability proofs (key always reachable before the gate; the gate
  always truly blocks), plus the bot solver used in playtesting
- `game/src/render.js` — canvas renderer: raised stone walls, lantern
  light, fog of war, minimap chart, HUD, title/win/pause/help screens
- `game/src/main.js` — state machine, movement, scoring, persistence,
  deterministic screenshot staging (`?shot=title|mid|late|win&seed=7`)
- `game/src/config.js` — biomes, 12 campaign levels, difficulties, scoring
- `game/src/audio.js` — WebAudio synth (ambient pad, pentatonic pickups)
- `game/src/input.js` — keyboard + mouse/touch with letterbox mapping
- `game/src/random.js` — deterministic seeded RNG (mulberry32 + FNV hash)
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the
  output directory and writes `dossier.json` deterministically

## Verification

A bot harness builds 300 seeded worlds across all 12 levels and proves
every one completable (key reachable with the gate blocked, gate truly
blocks, bot reaches the exit): 300/300, gate blocks 300/300, median
solution 75 moves, median full bot run 87 moves. Screenshots are real
renders of the game's own code at 1280×480, each under 256 KiB. The
hand-in is deterministic: `MAKEFUN_OUTPUT_DIR=out1 node main.ts` and the
same into `out2` produce byte-identical output (`diff -r` clean),
dossier included.
