# Lanterndeep — The Sunken Labyrinth

A seeded procedural maze game that runs fully offline as static files.
You are the lantern keeper descending a drowned labyrinth: find the brass
key hidden in a dead-end branch, open the locked gate that blocks the only
route onward, gather sun-shards, dodge tide-vents and patrolling wisp
sentries, and reach the glowing exit portal — marked by a star on your
chart from the very first step.

## How to play

- Open `game/index.html` in a browser (or serve the `game/` folder).
- Move with **WASD / arrow keys**, or **click a charted cell** to pathfind.
- **P** pauses, **R** restarts, **M** mutes. Buttons mirror every action.
- The lantern lights only nearby cells; the minimap chart fills in as you
  explore, and the exit star is always visible on it.
- Tide-vents and wisps flush you back to the entrance with a +10s penalty.

## Modes and levels

- **Campaign** — 12 levels across 4 biomes: Tideglass Grotto, Emberworks,
  Verdant Ruin, Starvault Deep. Boards grow from 11×11 to 31×31; finishing
  a level unlocks the next (kept in `localStorage`).
- **Daily Descent** — one shared maze seeded from the calendar date.
- **Endless** — ever-deeper, ever-larger labyrinths.
- **Three difficulties** trade lantern radius, wisp speed and count, trap
  density, and score multiplier.

## Maze generation

Four seeded algorithms rotate by level — recursive backtracker, randomized
Prim, randomized Kruskal, and Wilson loop-erased random walks — followed by
partial dead-end braiding. Braiding is guarded: any carve that would create
a bypass around the locked gate is vetoed, so the gate stays a true bridge
on the solution route and the key (placed in the deepest reachable dead
end before the gate) is always required and always reachable. All of this
is BFS-verified at build time.

Scoring rewards sun-shards, holding the key, and finishing under par;
the win screen awards up to three stars for moves and shards. Best times
per level persist in `localStorage`. Ambient drone and pickup chimes are
synthesized with WebAudio — there are no audio files and no network
requests anywhere in `game/`.

## Layout

- `game/index.html` — page shell and HUD
- `game/src/config.js` — biomes, difficulties, level specs
- `game/src/random.js` — seeded PRNG (mulberry32) and shuffles
- `game/src/maze.js` — maze graph, four generators, BFS, braiding
- `game/src/world.js` — key/gate/shard/trap/wisp placement + verification
- `game/src/render.js` — fog-of-war board, lantern light, minimap chart
- `game/src/audio.js` — WebAudio synth ambience and effects
- `game/src/input.js` — keyboard and click-to-pathfind input
- `game/src/main.js` — game loop, modes, scoring, persistence
- `main.ts` — stages `game/` + `screenshots/` to the output dir and writes
  `dossier.json` via the vendored kit helper

Screenshot staging is reproducible with query parameters, e.g.
`game/index.html?shot=mid&seed=7` (`title`, `mid`, `late`, `win`).
The four captures in `screenshots/` were staged exactly this way.

## Verification

- `node --check` passes on all 7 JavaScript modules in `game/src/`.
- A bot harness imports `maze.js`/`world.js` and checks 103 worlds
  (100 campaign seeds across all four algorithms and three difficulties,
  plus daily and endless specs): every world is completable with the key,
  sealed without it, and the key sits in a dead end. 0 failures.
- `main.ts` run twice into separate output dirs produces byte-identical
  trees (`diff -r` clean), including `dossier.json`.
- `game/` contains zero network references (no URLs, fetch, sockets).
