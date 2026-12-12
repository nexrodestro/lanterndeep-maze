// Canvas rendering: fog-of-war board with a lantern light radius, plus a
// charted minimap. The exit star is marked on the minimap from the start.
import { cellX, cellY, hasPassage } from "./maze.js";

function cellRect(size, maze, cell) {
  const step = size / maze.width;
  return { x: cellX(maze, cell) * step, y: cellY(maze, cell) * step, step };
}

function drawWalls(ctx, size, world, cell, colour, width) {
  const { maze } = world;
  const { x, y, step } = cellRect(size, maze, cell);
  const cx = cellX(maze, cell), cy = cellY(maze, cell);
  ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.beginPath();
  const wall = (nx, ny, x1, y1, x2, y2) => {
    const n = ny * maze.width + nx;
    const open = nx >= 0 && ny >= 0 && nx < maze.width && ny < maze.height
      && hasPassage(maze, cell, n);
    if (!open) { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
  };
  wall(cx, cy - 1, x, y, x + step, y);
  wall(cx + 1, cy, x + step, y, x + step, y + step);
  wall(cx, cy + 1, x, y + step, x + step, y + step);
  wall(cx - 1, cy, x, y, x, y + step);
  ctx.stroke();
}

function drawStar(ctx, x, y, r, colour) {
  ctx.fillStyle = colour; ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 ? r * 0.45 : r;
    const px = x + Math.cos(angle) * radius, py = y + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
}

function drawGlyph(ctx, size, world, cell, glyph, colour) {
  const { x, y, step } = cellRect(size, world.maze, cell);
  ctx.fillStyle = colour;
  ctx.font = `${Math.max(11, step * 0.72)}px serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(glyph, x + step / 2, y + step / 2 + 1);
}

export function drawBoard(canvas, world, state) {
  const ctx = canvas.getContext("2d");
  const size = canvas.width, { maze, spec } = world, biome = spec.biome;
  const step = size / maze.width;
  ctx.fillStyle = "#05080c"; ctx.fillRect(0, 0, size, size);

  for (const cell of state.explored) {
    const { x, y } = cellRect(size, maze, cell);
    ctx.fillStyle = biome.floorDim;
    ctx.fillRect(x, y, step + 0.5, step + 0.5);
    drawWalls(ctx, size, world, cell, "rgba(160,180,190,0.35)", 1.5);
  }
  for (const cell of state.visible) {
    const { x, y } = cellRect(size, maze, cell);
    ctx.fillStyle = biome.floor;
    ctx.fillRect(x, y, step + 0.5, step + 0.5);
    drawWalls(ctx, size, world, cell, biome.wall, Math.max(2, step * 0.14));
  }

  const seen = (cell) => state.visible.has(cell);
  for (const shard of world.shards) {
    if (!state.collected.has(shard) && seen(shard)) {
      drawGlyph(ctx, size, world, shard, "◆", "#ffd75e");
    }
  }
  for (const trap of world.traps) {
    if (seen(trap)) drawGlyph(ctx, size, world, trap, "≋", "#6fd3ff");
  }
  if (!state.hasKey && seen(world.key)) {
    drawGlyph(ctx, size, world, world.key, "⚷", "#ffcf4d");
  }
  if (seen(world.gate.a) || seen(world.gate.b)) {
    const a = cellRect(size, maze, world.gate.a);
    const b = cellRect(size, maze, world.gate.b);
    ctx.strokeStyle = state.hasKey ? "#9be15d" : "#ffcf4d";
    ctx.lineWidth = Math.max(3, step * 0.22);
    ctx.beginPath();
    if (a.y === b.y) { // side-by-side cells: vertical bars on the shared edge
      const edgeX = Math.max(a.x, b.x);
      ctx.moveTo(edgeX, a.y + step * 0.12);
      ctx.lineTo(edgeX, a.y + step * 0.88);
    } else { // stacked cells: horizontal bars on the shared edge
      const edgeY = Math.max(a.y, b.y);
      ctx.moveTo(a.x + step * 0.12, edgeY);
      ctx.lineTo(a.x + step * 0.88, edgeY);
    }
    ctx.stroke();
  }
  if (seen(world.exit)) {
    const { x, y } = cellRect(size, maze, world.exit);
    const pulse = 0.32 + 0.08 * Math.sin(state.now / 280);
    const grad = ctx.createRadialGradient(
      x + step / 2, y + step / 2, 1, x + step / 2, y + step / 2, step * 0.8,
    );
    grad.addColorStop(0, biome.glow); grad.addColorStop(1, "transparent");
    ctx.fillStyle = grad;
    ctx.fillRect(x - step / 2, y - step / 2, step * 2, step * 2);
    drawStar(ctx, x + step / 2, y + step / 2, step * pulse, biome.accent);
  }
  for (const wisp of world.wisps) {
    if (seen(wisp.cell)) drawGlyph(ctx, size, world, wisp.cell, "◉", "#ff7a7a");
  }

  // Lantern light: radial falloff centred on the keeper.
  const px = (cellX(maze, state.player) + 0.5) * step;
  const py = (cellY(maze, state.player) + 0.5) * step;
  const radius = state.lantern * step;
  const light = ctx.createRadialGradient(px, py, step * 0.4, px, py, radius);
  light.addColorStop(0, "rgba(255,214,140,0.20)");
  light.addColorStop(1, "rgba(0,0,0,0.55)");
  ctx.fillStyle = light; ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = "#ffe9b0";
  ctx.beginPath(); ctx.arc(px, py, step * 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#8a5a1d"; ctx.lineWidth = 2; ctx.stroke();
}

export function drawMinimap(canvas, world, state) {
  const ctx = canvas.getContext("2d");
  const size = canvas.width, { maze, spec } = world;
  const step = size / maze.width;
  ctx.fillStyle = "#071018"; ctx.fillRect(0, 0, size, size);
  for (const cell of state.explored) {
    const { x, y } = cellRect(size, maze, cell);
    ctx.fillStyle = spec.biome.floor;
    ctx.fillRect(x, y, step + 0.5, step + 0.5);
    drawWalls(ctx, size, world, cell, "rgba(190,220,230,0.55)", 1);
  }
  const exit = cellRect(size, maze, world.exit);
  drawStar(ctx, exit.x + step / 2, exit.y + step / 2, Math.max(6, step * 0.9), "#ffd75e");
  if (state.explored.has(world.key) && !state.hasKey) {
    const key = cellRect(size, maze, world.key);
    ctx.fillStyle = "#ffcf4d";
    ctx.fillRect(key.x + step * 0.25, key.y + step * 0.25, step * 0.5, step * 0.5);
  }
  const player = cellRect(size, maze, state.player);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(player.x + step / 2, player.y + step / 2, Math.max(2.5, step * 0.34), 0, Math.PI * 2);
  ctx.fill();
}
