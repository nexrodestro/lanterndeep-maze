// World dressing on top of the raw maze: start/exit choice (farthest pair by
// BFS, so runs are long), a brass key + locked gate placed so the key is
// always reachable first, sun-shards hidden in dead ends, tide-vent traps on
// corridors and wisp sentries with patrol routes.
import { WALL, breadthFirstSearch, cellIndex, deadEndCells, generateMaze, openDirections, solveMaze } from './maze.js';

export function farthestCell(dist, cols) {
  let best = 0;
  for (let i = 1; i < dist.length; i++) if (dist[i] > dist[best]) best = i;
  return [best % cols, Math.floor(best / cols)];
}
export function buildWorld(level, seed) {
  const { walls, cols, rows, rng } = generateMaze({ ...level, seed });
  // Start at a corner-ish cell, exit at the BFS-farthest cell from it: the
  // solution is guaranteed long and the portal always feels earned.
  const start = [0, rows - 1];
  const fromStart = breadthFirstSearch(walls, cols, rows, start);
  // Exit: a long run, not the single most winding cell (backtracker mazes
  // would otherwise demand 300+ moves). Target distance scales with size;
  // among near-target cells prefer the one physically farthest from start.
  const targetDistance = Math.round((cols + rows) * 1.55);
  const exitCandidates = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const d = fromStart.dist[cellIndex(cols, x, y)];
    if (d >= targetDistance * 0.8) {
      exitCandidates.push({ cell: [x, y], score: Math.abs(d - targetDistance) - Math.hypot(x - start[0], y - start[1]) * 0.8 });
    }
  }
  exitCandidates.sort((a, b) => a.score - b.score);
  const exit = exitCandidates.length ? rng.pick(exitCandidates.slice(0, 6)).cell : farthestCell(fromStart.dist, cols);
  const solution = solveMaze(walls, cols, rows, start, exit);
  // Locked gate sits on the solution ~55% along; the key hides in a dead end
  // reachable WITHOUT crossing the gate (verified by BFS with gate blocked).
  // Gate must truly block: braiding creates loops, so pick a solution edge
  // that is a bridge (no alternate route to the exit when it is blocked),
  // preferring one ~55% along the route.
  let gateAt = Math.max(2, Math.floor(solution.length * 0.55));
  const bridgeCandidates = [];
  for (let i = 2; i < solution.length - 1; i++) {
    const edges = new Set([gateEdgeKey(solution[i - 1], solution[i]), gateEdgeKey(solution[i], solution[i - 1])]);
    if (solveMaze(walls, cols, rows, start, exit, edges).length === 0) {
      bridgeCandidates.push(i);
    }
  }
  if (bridgeCandidates.length) {
    gateAt = bridgeCandidates.reduce((best, i) =>
      Math.abs(i - solution.length * 0.55) < Math.abs(best - solution.length * 0.55) ? i : best, bridgeCandidates[0]);
  }
  const gate = { from: solution[gateAt - 1], to: solution[gateAt], open: false };
  // Rare fully-braided mazes have no bridge edge: seal one wall on each
  // alternate route (only walls whose removal keeps every cell reachable
  // through the gate) until the gate genuinely blocks.
  for (let guard = 0; guard < 24; guard++) {
    const blocked = new Set([gateEdgeKey(gate.from, gate.to), gateEdgeKey(gate.to, gate.from)]);
    const alternate = solveMaze(walls, cols, rows, start, exit, blocked);
    if (!alternate.length) break;
    let sealed = false;
    for (let i = 1; i < alternate.length && !sealed; i++) {
      const [ax, ay] = alternate[i - 1], [bx, by] = alternate[i];
      const dir = openDirections(walls, cols, rows, ax, ay).find((d) => d.dx === bx - ax && d.dy === by - ay);
      walls[cellIndex(cols, ax, ay)] |= dir.wall;
      walls[cellIndex(cols, bx, by)] |= dir.opposite;
      const reach = breadthFirstSearch(walls, cols, rows, start).dist;
      if (reach.every((d) => d >= 0)) sealed = true;
      else {
        walls[cellIndex(cols, ax, ay)] &= ~dir.wall;
        walls[cellIndex(cols, bx, by)] &= ~dir.opposite;
      }
    }
    if (!sealed) break;
  }
  const gateEdges = new Set([`${gate.from}>${gate.to}`, `${gate.to}>${gate.from}`]);
  const reachableBeforeGate = breadthFirstSearch(walls, cols, rows, start, gateEdges).dist;
  const onSolution = new Set(solution.map(([x, y]) => cellIndex(cols, x, y)));
  const deadEnds = deadEndCells(walls, cols, rows)
    .filter(([x, y]) => !(x === start[0] && y === start[1]) && !(x === exit[0] && y === exit[1]));
  // Key hides in a dead-end branch off the solution: deep enough to reward
  // exploring (branch depth 3-9), never a 100-move backtrack.
  const branchDepth = new Int32Array(cols * rows).fill(-1);
  const queue = [];
  for (const [x, y] of solution) { branchDepth[cellIndex(cols, x, y)] = 0; queue.push([x, y]); }
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    for (const d of openDirections(walls, cols, rows, x, y)) {
      const ni = cellIndex(cols, x + d.dx, y + d.dy);
      if (branchDepth[ni] === -1) { branchDepth[ni] = branchDepth[cellIndex(cols, x, y)] + 1; queue.push([x + d.dx, y + d.dy]); }
    }
  }
  const keyCandidates = deadEnds.filter(([x, y]) => {
    const i = cellIndex(cols, x, y);
    return reachableBeforeGate[i] > 4 && !onSolution.has(i) && branchDepth[i] >= 2 && branchDepth[i] <= 10;
  });
  const keyCell = keyCandidates.length
    ? rng.pick(keyCandidates.sort((a, b) =>
        Math.abs(branchDepth[cellIndex(cols, a[0], a[1])] - 6) - Math.abs(branchDepth[cellIndex(cols, b[0], b[1])] - 6)).slice(0, 5))
    : solution[Math.max(1, Math.floor(gateAt / 2))];
  const taken = new Set([cellIndex(cols, ...start), cellIndex(cols, ...exit), cellIndex(cols, ...keyCell)]);
  // Sun-shards reward exploring dead ends off the solution path.
  const shardPool = rng.shuffle(deadEnds.filter(([x, y]) => !taken.has(cellIndex(cols, x, y))));
  const shards = shardPool.slice(0, level.shards).map(([x, y]) => ({ x, y, taken: false }));
  for (const s of shards) taken.add(cellIndex(cols, s.x, s.y));
  // Tide-vents: corridor cells (2+ exits) away from start, some on solution.
  const trapPool = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    if (!taken.has(cellIndex(cols, x, y)) && openDirections(walls, cols, rows, x, y).length >= 2
      && fromStart.dist[cellIndex(cols, x, y)] > 6) trapPool.push([x, y]);
  }
  const traps = rng.shuffle(trapPool).slice(0, level.traps).map(([x, y], i) => ({ x, y, phase: rng.range(0, Math.PI * 2), id: i }));
  for (const t of traps) taken.add(cellIndex(cols, t.x, t.y));
  // Wisp sentries patrol between two far-apart corridor cells via BFS routes.
  const sentries = [];
  for (let i = 0; i < level.sentries; i++) {
    const a = solution[Math.floor(solution.length * (0.3 + 0.18 * i))] ?? solution[2];
    const distA = breadthFirstSearch(walls, cols, rows, a).dist;
    const b = farthestCell(distA, cols);
    const route = solveMaze(walls, cols, rows, a, b);
    sentries.push({ route, leg: 0, t: rng.range(0, 1), dir: 1, x: a[0], y: a[1], home: a });
  }
  return {
    walls, cols, rows, start, exit, solution, gate, keyCell, shards, traps, sentries,
    seed, level, solutionLength: solution.length - 1, deadEndCount: deadEnds.length,
  };
}
export function gateEdgeKey(a, b) { return `${a[0]},${a[1]}>${b[0]},${b[1]}`; }
export function isGateEdge(world, a, b) {
  return !world.gate.open && (gateEdgeKey(a, b) === gateEdgeKey(world.gate.from, world.gate.to)
    || gateEdgeKey(a, b) === gateEdgeKey(world.gate.to, world.gate.from));
}
// Bot used by the playtest harness: walks key -> gate -> exit by BFS, proving
// every generated world is completable and measuring run length.
export function botSolveWorld(world) {
  const { walls, cols, rows } = world;
  const gateEdges = new Set([gateEdgeKey(world.gate.from, world.gate.to), gateEdgeKey(world.gate.to, world.gate.from)]);
  const toKey = solveMaze(walls, cols, rows, world.start, world.keyCell, gateEdges);
  const toExit = solveMaze(walls, cols, rows, world.keyCell, world.exit);
  const direct = solveMaze(walls, cols, rows, world.start, world.exit, gateEdges);
  return {
    completable: toKey.length > 0 && toExit.length > 0,
    gateActuallyBlocks: direct.length === 0,
    botMoves: (toKey.length - 1) + (toExit.length - 1),
    keyDetourMoves: toKey.length - 1,
    solutionMoves: world.solutionLength,
    path: [...toKey, ...toExit.slice(1)],
  };
}
