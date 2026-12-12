// Canvas renderer: raised stone walls with lit top faces, lantern light,
// fog-of-war dimming, procedural keeper/wisp/portal sprites, particles, and
// the full HUD (timer, move counter, minimap that fills as you explore).
import { VIEW } from './config.js';
import { WALL, cellIndex } from './maze.js';
import { cellHash } from './random.js';

const C = VIEW.cell;
export function formatTime(seconds) {
  const m = Math.floor(seconds / 60), s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}.${Math.floor((seconds % 1) * 10)}`;
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function panel(ctx, x, y, w, h, fill, stroke) {
  roundRect(ctx, x, y, w, h, 14); ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
}
function text(ctx, str, x, y, { size = 16, color = '#eaf6f4', weight = 600, align = 'left', font = 'system-ui, sans-serif', spacing = 0 } = {}) {
  ctx.fillStyle = color; ctx.font = `${weight} ${size}px ${font}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  if (spacing && 'letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
  ctx.fillText(str, x, y);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
}
export function cameraFor(state) {
  const { world, player } = state;
  const viewCols = VIEW.mazeWidth / C, viewRows = VIEW.height / C;
  const clampCam = (pos, view, total) => total <= view ? (total - view) / 2 : Math.min(Math.max(pos - view / 2, 0), total - view);
  return { x: clampCam(player.px, viewCols, world.cols), y: clampCam(player.py, viewRows, world.rows) };
}
const toScreen = (cam, cx, cy) => [(cx - cam.x) * C, (cy - cam.y) * C];

function drawFloorCell(ctx, biome, x, y, sx, sy) {
  ctx.fillStyle = (x + y) % 2 ? biome.floorA : biome.floorB;
  ctx.fillRect(sx, sy, C + 1, C + 1);
  const h = cellHash(x, y, 3);
  ctx.strokeStyle = 'rgba(255,255,255,0.035)'; ctx.lineWidth = 1;
  ctx.strokeRect(sx + 3.5, sy + 3.5, C - 7, C - 7);
  if (h > 0.87) { // worn rune circle inlaid in the stone
    ctx.strokeStyle = biome.glow + '55'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(sx + C / 2, sy + C / 2, 11 + h * 6, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(sx + C / 2, sy + C / 2, 4, 0, Math.PI * 2); ctx.stroke();
  } else if (h < 0.10) { // still puddle catching the light
    ctx.fillStyle = 'rgba(180,240,255,0.13)';
    ctx.beginPath(); ctx.ellipse(sx + C * (0.3 + h), sy + C * 0.68, 13, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  for (let i = 0; i < 3; i++) {
    ctx.fillRect(sx + cellHash(x, y, 10 + i) * (C - 4), sy + cellHash(x, y, 20 + i) * (C - 4), 2, 2);
  }
}
function drawWallSegment(ctx, biome, sx, sy, horizontal) {
  const t = 11, lift = 5;
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; // drop shadow onto the floor
  if (horizontal) ctx.fillRect(sx - 2, sy - t / 2 + 4, C + 4, t); else ctx.fillRect(sx - t / 2 + 4, sy - 2, t, C + 4);
  const grad = horizontal ? ctx.createLinearGradient(0, sy - t / 2 - lift, 0, sy + t / 2)
    : ctx.createLinearGradient(sx - t / 2 - lift, 0, sx + t / 2, 0);
  grad.addColorStop(0, biome.wallTop); grad.addColorStop(0.45, biome.wallFace); grad.addColorStop(1, biome.deep);
  ctx.fillStyle = grad;
  if (horizontal) ctx.fillRect(sx - 2, sy - t / 2 - lift, C + 4, t + lift);
  else ctx.fillRect(sx - t / 2 - lift, sy - 2, t + lift, C + 4);
  ctx.fillStyle = biome.wallEdge; // sunlit top edge
  if (horizontal) ctx.fillRect(sx - 2, sy - t / 2 - lift, C + 4, 3);
  else ctx.fillRect(sx - t / 2 - lift, sy - 2, 3, C + 4);
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; // brick joints
  for (let i = 1; i < 3; i++) {
    if (horizontal) ctx.fillRect(sx + (C / 3) * i, sy - t / 2 - lift + 3, 1.5, t + lift - 4);
    else ctx.fillRect(sx - t / 2 - lift + 3, sy + (C / 3) * i, t + lift - 4, 1.5);
  }
}
function drawPortal(ctx, biome, sx, sy, time) {
  const cx = sx + C / 2, cy = sy + C / 2;
  const pulse = 1 + Math.sin(time / 280) * 0.07;
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 62 * pulse);
  glow.addColorStop(0, biome.accent + 'cc'); glow.addColorStop(0.4, biome.glow + '55'); glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, 62 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.translate(cx, cy);
  for (let ring = 0; ring < 3; ring++) { // swirling portal rings
    ctx.strokeStyle = ring === 0 ? '#fff7d6' : biome.accent;
    ctx.lineWidth = 3.4 - ring * 0.8; ctx.globalAlpha = 0.95 - ring * 0.25;
    ctx.beginPath();
    ctx.ellipse(0, 0, (17 - ring * 4.5) * pulse, (21 - ring * 4.5) * pulse, 0,
      time / (500 + ring * 220), time / (500 + ring * 220) + Math.PI * 1.55);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#fffbe8'; ctx.beginPath(); ctx.ellipse(0, 0, 5.5, 8.5, 0, 0, Math.PI * 2); ctx.fill();
  // stone arch posts + lintel
  ctx.fillStyle = biome.wallTop;
  ctx.fillRect(-24, -22, 6, 44); ctx.fillRect(18, -22, 6, 44); ctx.fillRect(-26, -27, 52, 8);
  ctx.fillStyle = biome.wallEdge; ctx.fillRect(-26, -27, 52, 3);
  ctx.restore();
  text(ctx, 'EXIT', cx, sy - 8, { size: 13, color: '#fff3b0', weight: 800, align: 'center', spacing: 3 });
}
function drawKey(ctx, sx, sy, time) {
  const cx = sx + C / 2, cy = sy + C / 2 + Math.sin(time / 320) * 3;
  const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, 30);
  glow.addColorStop(0, 'rgba(255,215,106,0.75)'); glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, 30, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.6);
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(-8, 0, 7, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-1, 0); ctx.lineTo(16, 0); ctx.moveTo(11, 0); ctx.lineTo(11, 7); ctx.moveTo(16, 0); ctx.lineTo(16, 9); ctx.stroke();
  ctx.restore();
}
function drawShard(ctx, sx, sy, time, seedPhase) {
  const cx = sx + C / 2, cy = sy + C / 2 + Math.sin(time / 380 + seedPhase) * 2.5;
  const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, 24);
  glow.addColorStop(0, 'rgba(255,233,168,0.8)'); glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, 24, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.sin(time / 600 + seedPhase) * 0.35);
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(7, 0); ctx.lineTo(0, 12); ctx.lineTo(-7, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fffbe8';
  ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(7, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function drawGate(ctx, biome, world, cam, time) {
  if (world.gate.open) return;
  const [ax, ay] = world.gate.from, [bx, by] = world.gate.to;
  const [sx, sy] = toScreen(cam, (ax + bx) / 2 + 0.5, (ay + by) / 2 + 0.5);
  const vertical = ax !== bx;
  ctx.save(); ctx.translate(sx, sy);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  if (vertical) ctx.fillRect(-9, -C / 2, 18, C); else ctx.fillRect(-C / 2, -9, C, 18);
  ctx.strokeStyle = '#d7e6ea'; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
  for (const off of [-6, 0, 6]) { // bars filling the passage plane
    ctx.beginPath();
    if (vertical) { ctx.moveTo(off, -C / 2 + 2); ctx.lineTo(off, C / 2 - 2); }
    else { ctx.moveTo(-C / 2 + 2, off); ctx.lineTo(C / 2 - 2, off); }
    ctx.stroke();
  }
  ctx.strokeStyle = '#8fa8ae'; ctx.lineWidth = 4; // crossbar + end posts
  ctx.beginPath();
  if (vertical) { ctx.moveTo(-9, 0); ctx.lineTo(9, 0); ctx.moveTo(-9, -C / 2); ctx.lineTo(9, -C / 2); ctx.moveTo(-9, C / 2); ctx.lineTo(9, C / 2); }
  else { ctx.moveTo(0, -9); ctx.lineTo(0, 9); ctx.moveTo(-C / 2, -9); ctx.lineTo(-C / 2, 9); ctx.moveTo(C / 2, -9); ctx.lineTo(C / 2, 9); }
  ctx.stroke();
  // padlock
  const pulse = 1 + Math.sin(time / 300) * 0.06;
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#ffd76a'; roundRect(ctx, -9, -2, 18, 15, 3); ctx.fill();
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.arc(0, -2, 6.5, Math.PI, 0); ctx.stroke();
  ctx.fillStyle = '#5c4510'; ctx.beginPath(); ctx.arc(0, 5, 3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function drawTrap(ctx, sx, sy, time, phase) {
  const cx = sx + C / 2, cy = sy + C / 2;
  const cycle = (Math.sin(time / 650 + phase) + 1) / 2; // vents breathe
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 8, 16, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#9fb6bc'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(cx, cy + 6, 15, 6.5, 0, 0, Math.PI * 2); ctx.stroke();
  const spikeH = 6 + cycle * 15;
  for (const off of [-10, -3.5, 3.5, 10]) {
    ctx.fillStyle = cycle > 0.75 ? '#ffb35c' : '#c8d6da';
    ctx.beginPath();
    ctx.moveTo(cx + off - 3.4, cy + 7); ctx.lineTo(cx + off, cy + 7 - spikeH); ctx.lineTo(cx + off + 3.4, cy + 7);
    ctx.closePath(); ctx.fill();
  }
  if (cycle > 0.8) text(ctx, '!', cx, cy - 22, { size: 16, color: '#ffb35c', weight: 900, align: 'center' });
}
function drawSentry(ctx, biome, sx, sy, time, i) {
  const cx = sx + C / 2, cy = sy + C / 2 + Math.sin(time / 260 + i * 2) * 3;
  const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, 34);
  glow.addColorStop(0, 'rgba(255,120,160,0.55)'); glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f4e9ff';
  ctx.beginPath();
  ctx.arc(cx, cy - 3, 13, Math.PI, 0);
  for (let k = 0; k < 4; k++) ctx.quadraticCurveTo(cx - 13 + k * 6.5 + 3, cy + 15, cx - 13 + (k + 1) * 6.5, cy + 9);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2a1245';
  ctx.beginPath(); ctx.arc(cx - 4.5, cy - 4, 2.6, 0, Math.PI * 2); ctx.arc(cx + 4.5, cy - 4, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ff78a0'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy + 3, 3.4, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
}
function drawKeeper(ctx, biome, sx, sy, player, time) {
  const bob = player.moving ? Math.abs(Math.sin(time / 110)) * 3 : Math.sin(time / 500) * 1.2;
  const cx = sx + C / 2, cy = sy + C / 2 - bob;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(cx, sy + C - 7, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
  const flip = player.dir === 'west' ? -1 : 1;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(flip, 1);
  // cloak
  const cloak = ctx.createLinearGradient(0, -18, 0, 18);
  cloak.addColorStop(0, '#ffcf5c'); cloak.addColorStop(1, '#e07b39');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(0, -19); ctx.quadraticCurveTo(14, -12, 13, 6); ctx.quadraticCurveTo(12, 17, 6, 18);
  ctx.lineTo(-7, 18); ctx.quadraticCurveTo(-14, 10, -12, -4); ctx.quadraticCurveTo(-10, -15, 0, -19);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff3d6'; // hood trim + face
  ctx.beginPath(); ctx.arc(1, -11, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2c49b'; ctx.beginPath(); ctx.arc(2.5, -10, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#22303a';
  ctx.beginPath(); ctx.arc(5.5, -11, 1.7, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#22303a'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(5, -7.5, 2.6, 0.2, Math.PI * 0.75); ctx.stroke();
  ctx.fillStyle = '#c94f6d'; // scarf
  ctx.beginPath(); ctx.ellipse(0, -2.5, 9, 3.6, -0.15, 0, Math.PI * 2); ctx.fill();
  ctx.quadraticCurveTo(-13, 2 + Math.sin(time / 200) * 2, -16, 9); ctx.lineTo(-8, 7); ctx.closePath(); ctx.fill();
  // lantern arm
  ctx.strokeStyle = '#e07b39'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(8, 2); ctx.lineTo(17, 6); ctx.stroke();
  const lx = 20, ly = 11 + Math.sin(time / 300) * 1.6;
  const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, 26);
  lg.addColorStop(0, 'rgba(255,240,180,0.95)'); lg.addColorStop(1, 'transparent');
  ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lx, ly, 26, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#6b4e1e'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(lx, ly - 8, 3.4, Math.PI, 0); ctx.stroke();
  ctx.fillStyle = '#8a6428'; roundRect(ctx, lx - 5.5, ly - 8, 11, 3, 1.5); ctx.fill();
  roundRect(ctx, lx - 5.5, ly + 5, 11, 3, 1.5); ctx.fill();
  ctx.fillStyle = '#ffedb5'; roundRect(ctx, lx - 4, ly - 5, 8, 10, 2); ctx.fill();
  ctx.fillStyle = '#fffbe8'; ctx.beginPath(); ctx.ellipse(lx, ly, 2.2, 3.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#6b4e1e'; ctx.lineWidth = 1.4;
  ctx.strokeRect(lx - 4, ly - 5, 8, 10);
  ctx.restore();
}
function drawMaze(ctx, state, time, { dimAll = false } = {}) {
  const { world, biome, explored, player } = state;
  const cam = cameraFor(state);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, VIEW.mazeWidth, VIEW.height); ctx.clip();
  ctx.fillStyle = biome.deep; ctx.fillRect(0, 0, VIEW.mazeWidth, VIEW.height);
  const x0 = Math.max(0, Math.floor(cam.x) - 1), x1 = Math.min(world.cols - 1, Math.ceil(cam.x + VIEW.mazeWidth / C) + 1);
  const y0 = Math.max(0, Math.floor(cam.y) - 1), y1 = Math.min(world.rows - 1, Math.ceil(cam.y + VIEW.height / C) + 1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const [sx, sy] = toScreen(cam, x, y);
    drawFloorCell(ctx, biome, x, y, sx, sy);
  }
  // start marker
  const [stx, sty] = toScreen(cam, world.start[0], world.start[1]);
  ctx.strokeStyle = biome.glow; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(stx + C / 2, sty + C / 2, 13, 0, Math.PI * 2); ctx.stroke();
  text(ctx, 'START', stx + C / 2, sty + C - 4, { size: 9.5, color: biome.glow, weight: 800, align: 'center', spacing: 1 });
  for (const trap of world.traps) { const [sx, sy] = toScreen(cam, trap.x, trap.y); drawTrap(ctx, sx, sy, time, trap.phase); }
  world.shards.forEach((s, i) => { if (!s.taken) { const [sx, sy] = toScreen(cam, s.x, s.y); drawShard(ctx, sx, sy, time, i * 1.7); } });
  if (!state.hasKey && !world.gate.open) { const [sx, sy] = toScreen(cam, world.keyCell[0], world.keyCell[1]); drawKey(ctx, sx, sy, time); }
  const [ex, ey] = toScreen(cam, world.exit[0], world.exit[1]);
  drawPortal(ctx, biome, ex, ey, time);
  drawGate(ctx, biome, world, cam, time);
  // walls last so they occlude floor edges (depth)
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const [sx, sy] = toScreen(cam, x, y);
    const w = world.walls[cellIndex(world.cols, x, y)];
    if (w & WALL.N) drawWallSegment(ctx, biome, sx, sy, true);
    if (w & WALL.W) drawWallSegment(ctx, biome, sx, sy, false);
    if (y === world.rows - 1 && (w & WALL.S)) drawWallSegment(ctx, biome, sx, sy + C, true);
    if (x === world.cols - 1 && (w & WALL.E)) drawWallSegment(ctx, biome, sx + C, sy, false);
  }
  // corner pillars
  ctx.fillStyle = biome.wallTop;
  for (let y = y0; y <= y1 + 1; y++) for (let x = x0; x <= x1 + 1; x++) {
    const [sx, sy] = toScreen(cam, x, y);
    ctx.beginPath(); ctx.arc(sx, sy - 4, 4.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = biome.wallEdge; ctx.beginPath(); ctx.arc(sx - 1.5, sy - 6, 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = biome.wallTop;
  }
  {
    const [exx, eyy] = toScreen(cam, world.exit[0], world.exit[1]);
    if (exx > 0 && exx < VIEW.mazeWidth - C && eyy > 24) {
      ctx.fillStyle = 'rgba(24,20,4,0.80)'; roundRect(ctx, exx + C / 2 - 27, eyy - 25, 54, 18, 9); ctx.fill();
      text(ctx, '★ EXIT', exx + C / 2, eyy - 15.5, { size: 11.5, color: '#fff3b0', weight: 900, align: 'center', spacing: 1 });
    }
  }
  if (!world.gate.open) {
    const [gx, gy] = toScreen(cam, (world.gate.from[0] + world.gate.to[0]) / 2 + 0.5, (world.gate.from[1] + world.gate.to[1]) / 2 + 0.5);
    if (gx > 50 && gx < VIEW.mazeWidth - 50 && gy > 40 && gy < VIEW.height - 20) {
      ctx.fillStyle = 'rgba(20,16,4,0.78)'; roundRect(ctx, gx - 44, gy - C / 2 - 21, 88, 17, 8); ctx.fill();
      text(ctx, 'LOCKED GATE', gx, gy - C / 2 - 12, { size: 10.5, color: '#ffd76a', weight: 800, align: 'center', spacing: 1.2 });
    }
  }
  world.sentries.forEach((s, i) => { const [sx, sy] = toScreen(cam, s.x, s.y); drawSentry(ctx, biome, sx, sy, time, i); });
  const [px, py] = toScreen(cam, player.px, player.py);
  drawKeeper(ctx, biome, px, py, player, time);
  // fog: unexplored cells sink into the deep; lantern light pools on keeper
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!explored.has(cellIndex(world.cols, x, y))) {
      const [sx, sy] = toScreen(cam, x, y);
      ctx.fillStyle = 'rgba(2,10,16,0.40)'; ctx.fillRect(sx, sy, C + 1, C + 1);
    }
  }
  const lantern = ctx.createRadialGradient(px + C / 2, py + C / 2, 30, px + C / 2, py + C / 2, state.lanternRadius * C);
  lantern.addColorStop(0, 'rgba(255,236,170,0.16)'); lantern.addColorStop(0.65, 'rgba(0,0,0,0)'); lantern.addColorStop(1, 'rgba(2,8,14,0.28)');
  ctx.fillStyle = lantern; ctx.fillRect(0, 0, VIEW.mazeWidth, VIEW.height);
  // drifting motes
  ctx.fillStyle = biome.mote;
  for (let i = 0; i < 42; i++) {
    const mx = (cellHash(i, 7, 1) * VIEW.mazeWidth + time / (90 + i * 3)) % VIEW.mazeWidth;
    const my = (cellHash(i, 13, 2) * VIEW.height + Math.sin(time / 900 + i) * 9 + VIEW.height) % VIEW.height;
    ctx.globalAlpha = 0.16 + cellHash(i, 3, 4) * 0.3;
    ctx.beginPath(); ctx.arc(mx, my, 1.4 + cellHash(i, 5, 6) * 1.8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // particles (pickups, portal burst, trap steam)
  for (const p of state.particles) {
    const [sx, sy] = toScreen(cam, p.x, p.y);
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(sx + C / 2, sy + C / 2, p.size * p.life + 0.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (dimAll) { ctx.fillStyle = 'rgba(3,12,18,0.45)'; ctx.fillRect(0, 0, VIEW.mazeWidth, VIEW.height); }
  ctx.restore();
  return cam;
}
function drawExitBeacon(ctx, state, cam, time) {
  const { world } = state;
  const [ex, ey] = toScreen(cam, world.exit[0] + 0.5, world.exit[1] + 0.5);
  if (ex > 30 && ex < VIEW.mazeWidth - 30 && ey > 30 && ey < VIEW.height - 30) return;
  const cx = Math.min(Math.max(ex, 44), VIEW.mazeWidth - 44);
  const cy = Math.min(Math.max(ey, 44), VIEW.height - 44);
  const angle = Math.atan2(ey - cy, ex - cx);
  const dist = Math.round(Math.hypot(world.exit[0] - state.player.x, world.exit[1] - state.player.y));
  ctx.save(); ctx.translate(cx, cy);
  ctx.fillStyle = 'rgba(20,32,20,0.82)'; roundRect(ctx, -46, -17, 92, 34, 17); ctx.fill();
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.save(); ctx.translate(28, 0); ctx.rotate(angle);
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(2, -6); ctx.lineTo(2, 6); ctx.closePath(); ctx.fill();
  ctx.restore();
  text(ctx, `EXIT ${dist}`, -13, 0.5, { size: 12.5, color: '#ffe9a8', weight: 800, align: 'center' });
  ctx.restore();
}
function drawMinimap(ctx, state, x, y, w, h) {
  const { world, biome, explored } = state;
  panel(ctx, x - 6, y - 6, w + 12, h + 12, 'rgba(4,20,28,0.92)', biome.wallEdge + '66');
  const scale = Math.min(w / world.cols, h / world.rows);
  const ox = x + (w - world.cols * scale) / 2, oy = y + (h - world.rows * scale) / 2;
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  ctx.fillRect(ox, oy, world.cols * scale, world.rows * scale);
  for (let cy = 0; cy < world.rows; cy++) for (let cx = 0; cx < world.cols; cx++) {
    if (!explored.has(cellIndex(world.cols, cx, cy))) continue;
    ctx.fillStyle = biome.wallTop;
    ctx.fillRect(ox + cx * scale, oy + cy * scale, scale + 0.6, scale + 0.6);
  }
  ctx.strokeStyle = 'rgba(3,12,18,0.85)'; ctx.lineWidth = 1;
  for (let cy = 0; cy < world.rows; cy++) for (let cx = 0; cx < world.cols; cx++) {
    if (!explored.has(cellIndex(world.cols, cx, cy))) continue;
    const wl = world.walls[cellIndex(world.cols, cx, cy)];
    ctx.beginPath();
    if (wl & WALL.N) { ctx.moveTo(ox + cx * scale, oy + cy * scale); ctx.lineTo(ox + (cx + 1) * scale, oy + cy * scale); }
    if (wl & WALL.W) { ctx.moveTo(ox + cx * scale, oy + cy * scale); ctx.lineTo(ox + cx * scale, oy + (cy + 1) * scale); }
    ctx.stroke();
  }
  const dot = (cx, cy, color, r) => {
    ctx.fillStyle = color; ctx.beginPath();
    ctx.arc(ox + (cx + 0.5) * scale, oy + (cy + 0.5) * scale, r, 0, Math.PI * 2); ctx.fill();
  };
  if (!state.hasKey && explored.has(cellIndex(world.cols, ...world.keyCell))) dot(world.keyCell[0], world.keyCell[1], '#ffd76a', 3.4);
  for (const s of world.shards) if (!s.taken && explored.has(cellIndex(world.cols, s.x, s.y))) dot(s.x, s.y, '#ffe9a8', 2.2);
  // exit star is always charted — the way out is worth finding
  const exx = ox + (world.exit[0] + 0.5) * scale, eyy = oy + (world.exit[1] + 0.5) * scale;
  ctx.fillStyle = '#ffd76a'; ctx.strokeStyle = '#fff3b0'; ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 3.4 : 7.5, a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const px2 = exx + Math.cos(a) * r, py2 = eyy + Math.sin(a) * r;
    i ? ctx.lineTo(px2, py2) : ctx.moveTo(px2, py2);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  dot(state.player.x, state.player.y, '#ffffff', 4.2);
  ctx.strokeStyle = '#ffcf5c'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(ox + (state.player.x + 0.5) * scale, oy + (state.player.y + 0.5) * scale, 6.4, 0, Math.PI * 2); ctx.stroke();
}
function hudButton(ctx, state, x, y, w, h, label, action, active = false) {
  const hover = state.hover && state.hover.x >= x && state.hover.x <= x + w && state.hover.y >= y && state.hover.y <= y + h;
  panel(ctx, x, y, w, h, active ? '#ffd76a' : hover ? 'rgba(87,199,212,0.35)' : 'rgba(255,255,255,0.08)', active ? '#fff3b0' : 'rgba(255,255,255,0.25)');
  text(ctx, label, x + w / 2, y + h / 2 + 0.5, { size: 13.5, color: active ? '#3a2c14' : '#eaf6f4', weight: 800, align: 'center' });
  state.buttons.push({ x, y, w, h, action });
}
function drawHud(ctx, state, time) {
  const { biome, world } = state;
  const hx = VIEW.hudX;
  const grad = ctx.createLinearGradient(hx, 0, VIEW.width, VIEW.height);
  grad.addColorStop(0, '#0a2a36'); grad.addColorStop(1, biome.deep);
  ctx.fillStyle = grad; ctx.fillRect(hx, 0, VIEW.width - hx, VIEW.height);
  ctx.fillStyle = biome.wallEdge; ctx.fillRect(hx, 0, 3, VIEW.height);
  const x = hx + 20, w = VIEW.width - hx - 40;
  text(ctx, 'LANTERNDEEP', x, 24, { size: 19, color: '#ffe9a8', weight: 900, font: 'Georgia, serif', spacing: 2 });
  text(ctx, `${state.modeLabel} · ${state.levelName}`, x, 47, { size: 13.5, color: biome.glow, weight: 700 });
  text(ctx, biome.name, x + w, 24, { size: 12.5, color: '#9fc6cc', weight: 700, align: 'right' });
  text(ctx, `SCORE ${state.score.toLocaleString('en-US')}`, x + w, 47, { size: 13.5, color: '#ffe9a8', weight: 900, align: 'right' });
  // timer + moves: the run is timed and counted, big and unmissable
  panel(ctx, x, 60, w / 2 - 5, 58, 'rgba(255,255,255,0.07)', 'rgba(255,255,255,0.16)');
  panel(ctx, x + w / 2 + 5, 60, w / 2 - 5, 58, 'rgba(255,255,255,0.07)', 'rgba(255,255,255,0.16)');
  text(ctx, 'TIME', x + 12, 75, { size: 11, color: '#9fc6cc', weight: 800, spacing: 2 });
  text(ctx, formatTime(state.elapsed), x + 12, 99, { size: 27, color: '#ffffff', weight: 900 });
  text(ctx, 'MOVES', x + w / 2 + 17, 75, { size: 11, color: '#9fc6cc', weight: 800, spacing: 2 });
  text(ctx, String(state.moves), x + w / 2 + 17, 99, { size: 27, color: '#ffffff', weight: 900 });
  text(ctx, `par ${formatTime(state.parSeconds)}`, x + w - 10, 75, { size: 11.5, color: '#9fc6cc', align: 'right' });
  // key / shards / score row
  const shardTotal = world.shards.length;
  drawKey(ctx, x - 8, 124, time);
  text(ctx, state.hasKey ? 'Brass key held' : world.gate.open ? 'Gate open' : 'Find the brass key',
    x + 38, 140, { size: 14.5, color: state.hasKey || world.gate.open ? '#ffd76a' : '#cfe8ea', weight: 800 });
  drawShard(ctx, x + w - 122, 124, time, 0);
  text(ctx, `${state.shardsGot}/${shardTotal} shards`, x + w, 140, { size: 14.5, color: '#ffe9a8', weight: 800, align: 'right' });
  // minimap that fills as you go
  text(ctx, 'CHART — fills as you explore', x, 170, { size: 11, color: '#9fc6cc', weight: 800, spacing: 1.6 });
  drawMinimap(ctx, state, x, 182, w, 146);
  const exploredPct = Math.round((state.explored.size / (world.cols * world.rows)) * 100);
  text(ctx, `Explored ${exploredPct}%`, x, 346, { size: 13, color: '#cfe8ea', weight: 700 });
  panel(ctx, x + 104, 339, w - 104, 13, 'rgba(255,255,255,0.10)');
  if (exploredPct > 0) { roundRect(ctx, x + 104, 339, (w - 104) * exploredPct / 100, 13, 6); ctx.fillStyle = biome.glow; ctx.fill(); }
  const msg = state.message || 'Reach the glowing EXIT portal.';
  ctx.font = '700 13.5px system-ui, sans-serif';
  const msgSize = ctx.measureText(msg).width > w ? Math.max(10.5, 13.5 * w / ctx.measureText(msg).width) : 13.5;
  text(ctx, msg, x, 372, { size: msgSize, color: '#ffe9a8', weight: 700 });
  text(ctx, 'WASD / arrows move · click a corridor to pathfind', x, 394, { size: 12, color: '#9fc6cc' });
  text(ctx, 'P pause · H help · M mute · R restart', x, 412, { size: 12, color: '#9fc6cc' });
  hudButton(ctx, state, x, 428, 70, 36, '❚❚ Pause', 'pause');
  hudButton(ctx, state, x + 78, 428, 70, 36, '? Help', 'help');
  hudButton(ctx, state, x + 156, 428, 70, 36, state.muted ? '♪ Off' : '♪ On', 'mute');
  hudButton(ctx, state, x + 234, 428, 62, 36, 'Menu', 'menu');
}
function drawTitle(ctx, state, time) {
  const { biome } = state;
  drawMaze(ctx, state, time, { dimAll: true });
  // right-hand showcase panel: keeper + portal, so no dead black third
  const sideGrad = ctx.createLinearGradient(VIEW.mazeWidth, 0, VIEW.width, VIEW.height);
  sideGrad.addColorStop(0, '#0a2a36'); sideGrad.addColorStop(1, biome.deep);
  ctx.fillStyle = sideGrad; ctx.fillRect(VIEW.mazeWidth, 0, VIEW.width - VIEW.mazeWidth, VIEW.height);
  ctx.fillStyle = biome.wallEdge; ctx.fillRect(VIEW.mazeWidth, 0, 3, VIEW.height);
  const pcx = VIEW.mazeWidth + 168;
  ctx.save(); ctx.translate(pcx - 64, 92); ctx.scale(2.7, 2.7);
  drawPortal(ctx, biome, 0, 0, time);
  ctx.restore();
  ctx.save(); ctx.translate(pcx - 118, 268); ctx.scale(2.6, 2.6);
  drawKeeper(ctx, biome, 0, 0, { dir: 'east', moving: false }, time);
  ctx.restore();
  drawShard(ctx, pcx + 62, 250, time, 1);
  drawKey(ctx, pcx + 96, 318, time);
  text(ctx, '12 levels · 4 biomes', pcx, 392, { size: 17, color: '#ffe9a8', weight: 900, align: 'center', font: 'Georgia, serif' });
  text(ctx, 'daily descent · endless deep', pcx, 418, { size: 13.5, color: biome.glow, weight: 700, align: 'center' });
  text(ctx, 'timed · counted · charted', pcx, 442, { size: 12.5, color: '#9fc6cc', weight: 700, align: 'center', spacing: 1.5 });
  const grad = ctx.createLinearGradient(0, 0, 760, 0);
  grad.addColorStop(0, 'rgba(3,14,20,0.93)'); grad.addColorStop(0.75, 'rgba(3,14,20,0.78)'); grad.addColorStop(1, 'rgba(3,14,20,0)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 760, VIEW.height);
  text(ctx, 'LANTERNDEEP', 44, 66, { size: 58, color: '#ffe9a8', weight: 900, font: 'Georgia, serif', spacing: 3 });
  text(ctx, 'THE SUNKEN LABYRINTH', 47, 104, { size: 17, color: biome.glow, weight: 800, spacing: 6 });
  text(ctx, 'Twelve drowned mazes. One brass key, one locked gate,', 47, 136, { size: 16.5, color: '#eaf6f4' });
  text(ctx, 'a chart that fills as you walk — and the portal home.', 47, 159, { size: 16.5, color: '#eaf6f4' });
  const modes = [['campaign', '▶  Campaign — 12 levels'], ['daily', '☀  Daily descent'], ['endless', '∞  Endless deep']];
  modes.forEach(([mode, label], i) => {
    hudButton(ctx, state, 47, 186 + i * 46, 300, 38, label, `mode:${mode}`, state.mode === mode);
  });
  text(ctx, 'DIFFICULTY', 47, 338, { size: 11.5, color: '#9fc6cc', weight: 800, spacing: 2.5 });
  [['wanderer', 'Wanderer'], ['keeper', 'Keeper'], ['abyssal', 'Abyssal']].forEach(([d, label], i) => {
    hudButton(ctx, state, 47 + i * 118, 354, 110, 34, label, `difficulty:${d}`, state.difficulty === d);
  });
  hudButton(ctx, state, 47, 402, 300, 46, state.mode === 'campaign' ? `▶  DESCEND — Level ${state.levelIndex + 1}: ${state.levelName}` : '▶  DESCEND', 'start', true);
  // right column: how to play + campaign progress
  const rx = 392;
  panel(ctx, rx, 186, 300, 150, 'rgba(4,20,28,0.88)', biome.wallEdge + '55');
  text(ctx, 'HOW TO PLAY', rx + 18, 208, { size: 12, color: '#9fc6cc', weight: 800, spacing: 2.5 });
  const rows = [
    ['➤', 'WASD / arrows — or click a corridor'],
    ['⚷', 'Grab the brass key, open the gate'],
    ['◆', 'Sun-shards hide in dead ends'],
    ['★', 'Reach the EXIT portal, beat par'],
    ['◉', 'Dodge wisp sentries & tide-vents'],
  ];
  rows.forEach(([icon, label], i) => {
    text(ctx, icon, rx + 20, 234 + i * 21, { size: 15, color: '#ffd76a', weight: 800 });
    text(ctx, label, rx + 46, 234 + i * 21, { size: 13.5, color: '#eaf6f4' });
  });
  text(ctx, 'CAMPAIGN', rx, 356, { size: 11.5, color: '#9fc6cc', weight: 800, spacing: 2.5 });
  for (let i = 0; i < 12; i++) {
    const bx = rx + (i % 6) * 50, by = 372 + Math.floor(i / 6) * 40;
    const done = state.completedLevels.has(i), unlocked = i <= state.unlockedLevel;
    panel(ctx, bx, by, 42, 32, done ? '#ffd76a' : unlocked ? 'rgba(87,199,212,0.30)' : 'rgba(255,255,255,0.06)',
      i === state.levelIndex ? '#ffffff' : 'rgba(255,255,255,0.2)');
    text(ctx, done ? '★' : unlocked ? String(i + 1) : '🔒', bx + 21, by + 17,
      { size: 14, color: done ? '#3a2c14' : '#eaf6f4', weight: 900, align: 'center' });
    if (unlocked) state.buttons.push({ x: bx, y: by, w: 42, h: 32, action: `level:${i}` });
  }
  if (state.bestLine) text(ctx, state.bestLine, 47, 464, { size: 13, color: '#9fc6cc' });
}
function drawWin(ctx, state, time) {
  const cam = drawMaze(ctx, state, time);
  drawHud(ctx, state, time);
  ctx.fillStyle = 'rgba(3,14,20,0.55)'; ctx.fillRect(0, 0, VIEW.mazeWidth, VIEW.height);
  const w = state.winStats;
  panel(ctx, 222, 52, 500, 376, 'rgba(5,24,32,0.96)', '#ffd76a');
  text(ctx, '✦ PORTAL REACHED ✦', 472, 96, { size: 30, color: '#ffe9a8', weight: 900, align: 'center', font: 'Georgia, serif', spacing: 1 });
  text(ctx, `${state.levelName} — ${state.biome.name}`, 472, 126, { size: 15, color: state.biome.glow, weight: 700, align: 'center' });
  for (let i = 0; i < 3; i++) {
    text(ctx, i < w.stars ? '★' : '☆', 472 + (i - 1) * 54, 168,
      { size: 46, color: i < w.stars ? '#ffd76a' : '#5a7378', weight: 900, align: 'center' });
  }
  const rows = [
    ['Time', `${formatTime(w.time)}  (par ${formatTime(state.parSeconds)})`],
    ['Moves', `${w.moves}  (shortest route ${w.solutionMoves})`],
    ['Sun-shards', `${w.shardsGot} / ${w.shardTotal}`],
    ['Chart explored', `${w.exploredPct}%`],
    ['Score', w.score.toLocaleString('en-US') + (w.isBest ? '  — new best!' : '')],
  ];
  rows.forEach(([label, value], i) => {
    text(ctx, label, 282, 212 + i * 30, { size: 15.5, color: '#9fc6cc', weight: 700 });
    text(ctx, value, 662, 212 + i * 30, { size: 15.5, color: '#ffffff', weight: 800, align: 'right' });
  });
  hudButton(ctx, state, 272, 372, 190, 42, '▶  Next descent', 'next', true);
  hudButton(ctx, state, 482, 372, 190, 42, '↻  Replay', 'restart');
  return cam;
}
function drawOverlay(ctx, state, title, lines) {
  ctx.fillStyle = 'rgba(3,14,20,0.72)'; ctx.fillRect(0, 0, VIEW.mazeWidth, VIEW.height);
  panel(ctx, 252, 78, 440, 324, 'rgba(5,24,32,0.97)', state.biome.wallEdge);
  text(ctx, title, 472, 122, { size: 30, color: '#ffe9a8', weight: 900, align: 'center', font: 'Georgia, serif', spacing: 2 });
  lines.forEach((line, i) => text(ctx, line, 472, 164 + i * 27, { size: 15.5, color: '#eaf6f4', align: 'center' }));
  hudButton(ctx, state, 372, 344, 200, 40, '▶  Back to the maze', 'resume', true);
}
export function drawGame(ctx, state, time) {
  state.buttons = [];
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  if (state.scene === 'title') { drawTitle(ctx, state, time); return; }
  if (state.scene === 'win') { drawWin(ctx, state, time); return; }
  const cam = drawMaze(ctx, state, time);
  drawExitBeacon(ctx, state, cam, time);
  drawHud(ctx, state, time);
  if (state.scene === 'pause') drawOverlay(ctx, state, 'PAUSED', ['The lantern waits. The tide does not.', '', `Time ${formatTime(state.elapsed)} · Moves ${state.moves}`]);
  if (state.scene === 'help') drawOverlay(ctx, state, 'HOW TO PLAY', [
    'WASD / arrow keys to walk the corridors.',
    'Click any corridor — the keeper pathfinds there.',
    'Take the brass key, unlock the gate, reach EXIT.',
    'Sun-shards in dead ends raise your score.',
    'Tide-vents and wisp sentries cost you time.',
    'Your chart (right) fills as you explore.',
  ]);
}
