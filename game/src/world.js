// World assembly: place start, exit, brass key, locked gate, sun-shards,
// tide-vent traps and patrolling wisp sentries on a generated maze.
import {
  braidMaze, cellAt, deadEnds, distancesFrom, edgeKey, findPath,
  generateMaze, neighbours,
} from "./maze.js";
import { makeRng, pick, shuffle } from "./random.js";

function farthestCell(distances, exclude) {
  let best = -1, bestDist = -1;
  for (const [cell, dist] of distances) {
    if (!exclude.has(cell) && dist > bestDist) { best = cell; bestDist = dist; }
  }
  return best;
}

// Scatter items on roomy cells, keeping clear of reserved cells and of
// each other so pickups never stack on hazards.
function scatter(rng, candidates, count, taken) {
  const out = [];
  for (const cell of shuffle(rng, candidates)) {
    if (out.length >= count) break;
    if (taken.has(cell)) continue;
    taken.add(cell); out.push(cell);
  }
  return out;
}

// A wisp patrols the shortest route between two distant cells and back.
function makeWisp(maze, rng, taken) {
  const cells = [...distancesFrom(maze, 0).keys()].filter((c) => !taken.has(c));
  if (cells.length < 8) return null;
  const a = pick(rng, cells);
  const b = farthestCell(distancesFrom(maze, a), new Set([a]));
  const route = findPath(maze, a, b);
  if (!route || route.length < 5) return null;
  return { route, index: 0, direction: 1, cell: route[0] };
}

export function stepWisp(wisp) {
  wisp.index += wisp.direction;
  if (wisp.index >= wisp.route.length - 1) { wisp.index = wisp.route.length - 1; wisp.direction = -1; }
  if (wisp.index <= 0) { wisp.index = 0; wisp.direction = 1; }
  wisp.cell = wisp.route[wisp.index];
  return wisp.cell;
}

// Build one playable level. Invariants, all BFS-verified before return:
// the gate edge lies on the solution route and is a bridge (no bypass),
// and the key sits in a dead-end branch reachable without crossing it.
export function buildWorld(spec, difficulty) {
  const rng = makeRng(`${spec.seed}:${spec.algorithm}:${spec.width}x${spec.height}`);
  const maze = generateMaze(spec.width, spec.height, spec.algorithm, rng);
  const start = cellAt(maze, 0, spec.height - 1);
  const exit = farthestCell(distancesFrom(maze, start), new Set([start]));

  // Gate: an edge just past halfway along the perfect-maze solution.
  const solution = findPath(maze, start, exit);
  const gateAt = Math.max(1, Math.floor(solution.length * 0.55));
  const gate = { a: solution[gateAt - 1], b: solution[gateAt] };
  gate.edge = edgeKey(gate.a, gate.b);

  // Braid for loops, but veto any carve that would bypass the gate.
  braidMaze(maze, rng, spec.braid, () => findPath(maze, start, exit, gate.edge) === null);

  // Key: deepest dead end on the start side of the gate.
  const beforeGate = distancesFrom(maze, start, gate.edge);
  const keyCandidates = deadEnds(maze).filter(
    (c) => c !== start && beforeGate.has(c),
  );
  const key = keyCandidates.length
    ? keyCandidates.sort((a, b) => beforeGate.get(b) - beforeGate.get(a))[0]
    : farthestCell(beforeGate, new Set([start, gate.a]));

  const fullDist = distancesFrom(maze, start);
  const roomy = [...fullDist.keys()].filter(
    (c) => fullDist.get(c) >= 4 && c !== exit,
  );
  const taken = new Set([start, exit, key, gate.a, gate.b]);
  const shards = scatter(rng, roomy, spec.shards, taken);
  const trapCount = spec.traps + difficulty.trapBonus;
  const traps = new Set(scatter(rng, roomy, trapCount, taken));

  const wisps = [];
  const wispCount = spec.wisps + difficulty.wispBonus;
  for (let i = 0; i < wispCount; i++) {
    const wisp = makeWisp(maze, rng, taken);
    if (wisp) wisps.push(wisp);
  }

  const par = findPath(maze, start, key).length
    + findPath(maze, key, exit).length - 2;

  return {
    spec, maze, start, exit, key, gate, shards, traps, wisps, par,
    solution: findPath(maze, start, exit),
    neighboursOf: (cell) => neighbours(maze, cell),
  };
}

// Sanity contract used by tests: completable with key, sealed without it.
export function verifyWorld(world) {
  const { maze, start, exit, key, gate } = world;
  return Boolean(
    findPath(maze, start, key, gate.edge)
    && findPath(maze, key, exit)
    && findPath(maze, start, exit, gate.edge) === null
    && findPath(maze, start, exit),
  );
}
