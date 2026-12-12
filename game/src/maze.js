// Maze graph plus four seeded generators. Cells are indices y*width+x;
// carved passages live in a Set of "low-high" edge keys.
import { pick, randInt, shuffle } from "./random.js";

export const DIRS = [
  { dx: 0, dy: -1, name: "north" },
  { dx: 1, dy: 0, name: "east" },
  { dx: 0, dy: 1, name: "south" },
  { dx: -1, dy: 0, name: "west" },
];

export function cellX(maze, cell) { return cell % maze.width; }
export function cellY(maze, cell) { return Math.floor(cell / maze.width); }
export function cellAt(maze, x, y) { return y * maze.width + x; }
export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.width && y < maze.height;
}

export function edgeKey(a, b) { return a < b ? `${a}-${b}` : `${b}-${a}`; }
export function hasPassage(maze, a, b) { return maze.passages.has(edgeKey(a, b)); }
export function carve(maze, a, b) { maze.passages.add(edgeKey(a, b)); }
export function seal(maze, a, b) { maze.passages.delete(edgeKey(a, b)); }

export function neighbours(maze, cell) {
  const x = cellX(maze, cell), y = cellY(maze, cell), out = [];
  for (const d of DIRS) {
    if (inBounds(maze, x + d.dx, y + d.dy)) out.push(cellAt(maze, x + d.dx, y + d.dy));
  }
  return out;
}

export function openNeighbours(maze, cell, blockedEdge = null) {
  return neighbours(maze, cell).filter(
    (n) => hasPassage(maze, cell, n) && edgeKey(cell, n) !== blockedEdge,
  );
}

export function degree(maze, cell) { return openNeighbours(maze, cell).length; }

function blankMaze(width, height) {
  return { width, height, passages: new Set() };
}

// Recursive backtracker, iterative form: long winding corridors.
function carveBacktracker(maze, rng) {
  const seen = new Set([0]), stack = [0];
  while (stack.length) {
    const cell = stack[stack.length - 1];
    const fresh = neighbours(maze, cell).filter((n) => !seen.has(n));
    if (!fresh.length) { stack.pop(); continue; }
    const next = pick(rng, fresh);
    carve(maze, cell, next); seen.add(next); stack.push(next);
  }
}

// Randomized Prim: grow a frontier of candidate edges, carve at random.
function carvePrim(maze, rng) {
  const inside = new Set([0]);
  let frontier = neighbours(maze, 0).map((n) => [0, n]);
  while (frontier.length) {
    const i = randInt(rng, frontier.length);
    const [from, to] = frontier.splice(i, 1)[0];
    if (inside.has(to)) continue;
    carve(maze, from, to); inside.add(to);
    for (const n of neighbours(maze, to)) {
      if (!inside.has(n)) frontier.push([to, n]);
    }
  }
}

// Randomized Kruskal: shuffle every internal wall, keep non-loop edges.
function carveKruskal(maze, rng) {
  const parent = Array.from({ length: maze.width * maze.height }, (_, i) => i);
  const find = (a) => (parent[a] === a ? a : (parent[a] = find(parent[a])));
  const edges = [];
  for (let cell = 0; cell < parent.length; cell++) {
    for (const n of neighbours(maze, cell)) if (n > cell) edges.push([cell, n]);
  }
  for (const [a, b] of shuffle(rng, edges)) {
    if (find(a) !== find(b)) { parent[find(a)] = find(b); carve(maze, a, b); }
  }
}

// Wilson: loop-erased random walks until every cell joins the tree.
function carveWilson(maze, rng) {
  const total = maze.width * maze.height;
  const inTree = new Set([randInt(rng, total)]);
  for (let start = 0; start < total; start++) {
    if (inTree.has(start)) continue;
    const walk = [start], position = new Map([[start, 0]]);
    let cell = start;
    while (!inTree.has(cell)) {
      cell = pick(rng, neighbours(maze, cell));
      if (position.has(cell)) { // erase the loop just formed
        walk.length = position.get(cell) + 1;
        position.clear();
        walk.forEach((c, i) => position.set(c, i));
      } else if (!inTree.has(cell)) {
        position.set(cell, walk.length); walk.push(cell);
      }
    }
    walk.push(cell);
    for (let i = 0; i + 1 < walk.length; i++) {
      carve(maze, walk[i], walk[i + 1]); inTree.add(walk[i]);
    }
  }
}

const GENERATORS = {
  backtracker: carveBacktracker, prim: carvePrim,
  kruskal: carveKruskal, wilson: carveWilson,
};

export function generateMaze(width, height, algorithm, rng) {
  const maze = blankMaze(width, height);
  (GENERATORS[algorithm] || carveBacktracker)(maze, rng);
  return maze;
}

// Breadth-first shortest path; blockedEdge models the locked gate.
export function findPath(maze, from, to, blockedEdge = null) {
  if (from === to) return [from];
  const prev = new Map([[from, -1]]), queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    for (const n of openNeighbours(maze, cell, blockedEdge)) {
      if (prev.has(n)) continue;
      prev.set(n, cell);
      if (n === to) {
        const path = [n];
        for (let c = cell; c !== -1; c = prev.get(c)) path.unshift(c);
        return path;
      }
      queue.push(n);
    }
  }
  return null;
}

export function distancesFrom(maze, from, blockedEdge = null) {
  const dist = new Map([[from, 0]]), queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    for (const n of openNeighbours(maze, cell, blockedEdge)) {
      if (!dist.has(n)) { dist.set(n, dist.get(cell) + 1); queue.push(n); }
    }
  }
  return dist;
}

export function deadEnds(maze) {
  const out = [];
  for (let cell = 0; cell < maze.width * maze.height; cell++) {
    if (degree(maze, cell) === 1) out.push(cell);
  }
  return out;
}

// Braiding removes some dead ends by knocking through one extra wall.
// The guard callback can veto a carve (world.js protects the gate with it).
export function braidMaze(maze, rng, fraction, guard = () => true) {
  for (const cell of shuffle(rng, deadEnds(maze))) {
    if (degree(maze, cell) !== 1 || rng() > fraction) continue;
    const walls = neighbours(maze, cell).filter((n) => !hasPassage(maze, cell, n));
    for (const target of shuffle(rng, walls)) {
      carve(maze, cell, target);
      if (guard()) break;
      seal(maze, cell, target);
    }
  }
}
