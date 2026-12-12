// Seeded procedural maze generation. Four spanning-tree algorithms give each
// biome a different corridor personality; braiding then knocks out a few
// dead-end walls so chases and shortcuts exist. Walls are a bitmask per cell.
import { SeededRandom } from './random.js';
export const WALL = { N: 1, E: 2, S: 4, W: 8 };
export const DIRS = [
  { dx: 0, dy: -1, wall: WALL.N, opposite: WALL.S, name: 'north' },
  { dx: 1, dy: 0, wall: WALL.E, opposite: WALL.W, name: 'east' },
  { dx: 0, dy: 1, wall: WALL.S, opposite: WALL.N, name: 'south' },
  { dx: -1, dy: 0, wall: WALL.W, opposite: WALL.E, name: 'west' },
];
export const cellIndex = (cols, x, y) => y * cols + x;
export const inBounds = (cols, rows, x, y) => x >= 0 && y >= 0 && x < cols && y < rows;
function carve(walls, cols, x, y, dir) {
  walls[cellIndex(cols, x, y)] &= ~dir.wall;
  walls[cellIndex(cols, x + dir.dx, y + dir.dy)] &= ~dir.opposite;
}
function neighbours(cols, rows, x, y) {
  return DIRS.filter((d) => inBounds(cols, rows, x + d.dx, y + d.dy));
}
export function generateRecursiveBacktracker(cols, rows, rng) {
  const walls = new Uint8Array(cols * rows).fill(15);
  const visited = new Uint8Array(cols * rows);
  const stack = [[0, 0]]; visited[0] = 1;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const options = neighbours(cols, rows, x, y).filter((d) => !visited[cellIndex(cols, x + d.dx, y + d.dy)]);
    if (!options.length) { stack.pop(); continue; }
    const dir = rng.pick(options);
    carve(walls, cols, x, y, dir);
    visited[cellIndex(cols, x + dir.dx, y + dir.dy)] = 1;
    stack.push([x + dir.dx, y + dir.dy]);
  }
  return walls;
}
export function generateRandomizedPrim(cols, rows, rng) {
  const walls = new Uint8Array(cols * rows).fill(15);
  const inTree = new Uint8Array(cols * rows); inTree[0] = 1;
  const frontier = neighbours(cols, rows, 0, 0).map((d) => [0, 0, d]);
  while (frontier.length) {
    const i = Math.floor(rng.float() * frontier.length);
    const [x, y, dir] = frontier.splice(i, 1)[0];
    const nx = x + dir.dx, ny = y + dir.dy;
    if (inTree[cellIndex(cols, nx, ny)]) continue;
    carve(walls, cols, x, y, dir);
    inTree[cellIndex(cols, nx, ny)] = 1;
    for (const d of neighbours(cols, rows, nx, ny)) {
      if (!inTree[cellIndex(cols, nx + d.dx, ny + d.dy)]) frontier.push([nx, ny, d]);
    }
  }
  return walls;
}
export function generateRandomizedKruskal(cols, rows, rng) {
  const walls = new Uint8Array(cols * rows).fill(15);
  const parent = Array.from({ length: cols * rows }, (_, i) => i);
  const find = (a) => (parent[a] === a ? a : (parent[a] = find(parent[a])));
  const edges = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    if (x + 1 < cols) edges.push([x, y, DIRS[1]]);
    if (y + 1 < rows) edges.push([x, y, DIRS[2]]);
  }
  for (const [x, y, dir] of rng.shuffle(edges)) {
    const a = cellIndex(cols, x, y), b = cellIndex(cols, x + dir.dx, y + dir.dy);
    if (find(a) !== find(b)) { parent[find(a)] = find(b); carve(walls, cols, x, y, dir); }
  }
  return walls;
}
export function generateWilsonLoopErased(cols, rows, rng) {
  const walls = new Uint8Array(cols * rows).fill(15);
  const inTree = new Uint8Array(cols * rows); inTree[cellIndex(cols, cols - 1, rows - 1)] = 1;
  let remaining = cols * rows - 1;
  while (remaining > 0) {
    let sx = 0, sy = 0;
    do { sx = rng.int(0, cols - 1); sy = rng.int(0, rows - 1); } while (inTree[cellIndex(cols, sx, sy)]);
    const path = [[sx, sy]]; const seenAt = new Map([[cellIndex(cols, sx, sy), 0]]);
    let x = sx, y = sy;
    while (!inTree[cellIndex(cols, x, y)]) {
      const dir = rng.pick(neighbours(cols, rows, x, y));
      x += dir.dx; y += dir.dy;
      const key = cellIndex(cols, x, y);
      if (seenAt.has(key)) { // erase the loop and keep walking
        const cut = seenAt.get(key);
        for (let i = path.length - 1; i > cut; i--) seenAt.delete(cellIndex(cols, path[i][0], path[i][1]));
        path.length = cut + 1;
      } else { seenAt.set(key, path.length); path.push([x, y]); }
    }
    for (let i = 0; i < path.length - 1; i++) {
      const [ax, ay] = path[i], [bx, by] = path[i + 1];
      carve(walls, cols, ax, ay, DIRS.find((d) => d.dx === bx - ax && d.dy === by - ay));
      if (!inTree[cellIndex(cols, ax, ay)]) { inTree[cellIndex(cols, ax, ay)] = 1; remaining--; }
    }
  }
  return walls;
}
const GENERATORS = { backtracker: generateRecursiveBacktracker, prim: generateRandomizedPrim, kruskal: generateRandomizedKruskal, wilson: generateWilsonLoopErased };
// Remove a fraction of dead-end walls: creates loops, escape routes, chases.
export function braidDeadEnds(walls, cols, rows, rng, fraction) {
  let removed = 0;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const w = walls[cellIndex(cols, x, y)];
    const open = DIRS.filter((d) => !(w & d.wall)).length;
    if (open === 1 && rng.chance(fraction)) {
      const closed = neighbours(cols, rows, x, y).filter((d) => w & d.wall);
      if (closed.length) { carve(walls, cols, x, y, rng.pick(closed)); removed++; }
    }
  }
  return removed;
}
export function openDirections(walls, cols, rows, x, y) {
  const w = walls[cellIndex(cols, x, y)];
  return DIRS.filter((d) => !(w & d.wall) && inBounds(cols, rows, x + d.dx, y + d.dy));
}
export function deadEndCells(walls, cols, rows) {
  const out = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    if (openDirections(walls, cols, rows, x, y).length === 1) out.push([x, y]);
  }
  return out;
}
// Breadth-first distances + parent map. `blockedEdges` is a Set of "x,y>x,y"
// strings (the locked gate) so key placement can reason about reachability.
export function breadthFirstSearch(walls, cols, rows, start, blockedEdges = new Set()) {
  const dist = new Int32Array(cols * rows).fill(-1);
  const parent = new Int32Array(cols * rows).fill(-1);
  const queue = [start]; dist[cellIndex(cols, start[0], start[1])] = 0;
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    for (const d of openDirections(walls, cols, rows, x, y)) {
      const nx = x + d.dx, ny = y + d.dy;
      if (blockedEdges.has(`${x},${y}>${nx},${ny}`)) continue;
      const i = cellIndex(cols, nx, ny);
      if (dist[i] === -1) { dist[i] = dist[cellIndex(cols, x, y)] + 1; parent[i] = cellIndex(cols, x, y); queue.push([nx, ny]); }
    }
  }
  return { dist, parent };
}
export function reconstructPath(parent, cols, goal) {
  const path = []; let cur = cellIndex(cols, goal[0], goal[1]);
  if (parent[cur] === -1 && cur !== 0) return [];
  while (cur !== -1) { path.push([cur % cols, Math.floor(cur / cols)]); cur = parent[cur]; }
  return path.reverse();
}
export function solveMaze(walls, cols, rows, start, goal, blockedEdges) {
  const { parent } = breadthFirstSearch(walls, cols, rows, start, blockedEdges);
  return reconstructPath(parent, cols, goal);
}
export function generateMaze({ cols, rows, algorithm, braid, seed }) {
  const rng = new SeededRandom(seed);
  const walls = (GENERATORS[algorithm] ?? generateRecursiveBacktracker)(cols, rows, rng);
  const braided = braidDeadEnds(walls, cols, rows, rng, braid);
  return { walls, cols, rows, braided, rng };
}
