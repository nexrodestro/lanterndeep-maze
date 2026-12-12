// Lanterndeep game state machine: title -> play -> pause/help -> win, with
// smooth cell-to-cell movement, click-to-pathfind, pickups, traps, sentry
// collisions, scoring, campaign persistence and deterministic shot staging.
import { BIOMES, CAMPAIGN_LEVELS, DIFFICULTIES, SCORE_RULES, VIEW } from './config.js';
import { DIRS, cellIndex, openDirections, solveMaze } from './maze.js';
import { botSolveWorld, buildWorld, gateEdgeKey, isGateEdge } from './world.js';
import { hashStringToSeed } from './random.js';
import { LanternAudio } from './audio.js';
import { attachInput } from './input.js';
import { cameraFor, drawGame, formatTime } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const audio = new LanternAudio();
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');
const SAVE_KEY = 'lanterndeep-save-v1';

function loadSave() {
  try { return JSON.parse(localStorage.getItem(SAVE_KEY)) ?? {}; } catch { return {}; }
}
function persistSave() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      unlockedLevel: state.unlockedLevel,
      completedLevels: [...state.completedLevels],
      bestTimes: state.bestTimes,
    }));
  } catch { /* private mode: the run still counts, it just is not kept */ }
}
const save = loadSave();
const state = {
  scene: 'title', mode: 'campaign', difficulty: 'keeper', levelIndex: 0,
  unlockedLevel: save.unlockedLevel ?? 0,
  completedLevels: new Set(save.completedLevels ?? []),
  bestTimes: save.bestTimes ?? {},
  buttons: [], hover: null, particles: [], muted: false,
  world: null, biome: BIOMES[0], explored: new Set(),
  player: { x: 0, y: 0, px: 0, py: 0, dir: 'east', moving: false },
  hasKey: false, shardsGot: 0, moves: 0, elapsed: 0, score: 0, message: '',
  lanternRadius: DIFFICULTIES.keeper.lanternRadius, parSeconds: 90,
  levelName: '', modeLabel: 'Campaign', bestLine: '', winStats: null,
  pathQueue: [], stepFrom: null, stepTo: null, stepT: 0, invulnerableUntil: 0,
  checkpoint: [0, 0], trapCooldown: new Set(), seed: 7,
};
function announce(message) { state.message = message; statusLine.textContent = message; }
function revealAround(cx, cy, radius = 3.2) {
  const { cols, rows } = state.world;
  for (let y = Math.max(0, cy - 4); y <= Math.min(rows - 1, cy + 4); y++) {
    for (let x = Math.max(0, cx - 4); x <= Math.min(cols - 1, cx + 4); x++) {
      if (Math.hypot(x - cx, y - cy) <= radius) state.explored.add(cellIndex(cols, x, y));
    }
  }
}
function updateScore() {
  const exploredPct = Math.floor((state.explored.size / (state.world.cols * state.world.rows)) * 100);
  state.score = Math.round((state.shardsGot * SCORE_RULES.shard
    + (state.hasKey || state.world.gate.open ? SCORE_RULES.key : 0)
    + (state.world.gate.open ? SCORE_RULES.door : 0)
    + exploredPct * SCORE_RULES.exploredPercent) * DIFFICULTIES[state.difficulty].scoreMultiplier);
}
function spawnParticles(cx, cy, color, count = 14, size = 3.4) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
    state.particles.push({
      x: cx + Math.cos(angle) * 0.1, y: cy + Math.sin(angle) * 0.1,
      vx: Math.cos(angle) * (0.7 + Math.random()), vy: Math.sin(angle) * (0.7 + Math.random()) - 0.4,
      life: 1, color, size,
    });
  }
}
function levelForMode() {
  if (state.mode === 'daily') {
    const today = new Date();
    const stamp = `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`;
    return { level: { ...CAMPAIGN_LEVELS[5], name: `Daily Descent ${stamp}` }, seed: hashStringToSeed(`lanterndeep-${stamp}`), label: 'Daily' };
  }
  if (state.mode === 'endless') {
    const depth = state.endlessDepth ?? 1;
    const base = CAMPAIGN_LEVELS[Math.min(11, 3 + depth)];
    return { level: { ...base, name: `Endless Deep ${depth}`, cols: Math.min(45, base.cols + depth * 2), rows: Math.min(27, base.rows + depth) },
      seed: (Math.random() * 0xffffffff) >>> 0, label: 'Endless' };
  }
  const level = CAMPAIGN_LEVELS[state.levelIndex];
  return { level, seed: hashStringToSeed(`lanterndeep-level-${state.levelIndex}`), label: 'Campaign' };
}
function startRun({ level, seed, label }) {
  state.seed = seed;
  state.world = buildWorld(level, seed);
  state.biome = BIOMES[level.biome];
  state.levelName = level.name;
  state.modeLabel = label;
  state.parSeconds = level.parSeconds;
  state.lanternRadius = DIFFICULTIES[state.difficulty].lanternRadius;
  const [sx, sy] = state.world.start;
  state.player = { x: sx, y: sy, px: sx, py: sy, dir: 'east', moving: false };
  state.checkpoint = [sx, sy];
  state.explored = new Set(); revealAround(sx, sy);
  state.hasKey = false; state.shardsGot = 0; state.moves = 0; state.elapsed = 0;
  state.pathQueue = []; state.stepFrom = null; state.stepTo = null; state.particles = [];
  state.trapCooldown = new Set(); state.winStats = null;
  announce('Find the brass key, open the gate, reach the EXIT portal.');
  updateScore();
  state.scene = 'play';
}
function startSelected() { audio.ensureContext(); audio.click(); startRun(levelForMode()); }
function refreshTitleBackdrop() {
  // Title sits over a real generated maze so the first frame is the game.
  const level = CAMPAIGN_LEVELS[state.levelIndex];
  state.world = buildWorld(level, hashStringToSeed(`lanterndeep-level-${state.levelIndex}`));
  state.biome = BIOMES[level.biome]; state.levelName = level.name; state.parSeconds = level.parSeconds;
  const bot = botSolveWorld(state.world);
  const at = bot.path[Math.floor(bot.path.length * 0.34)] ?? state.world.start;
  state.player = { x: at[0], y: at[1], px: at[0], py: at[1], dir: 'east', moving: false };
  state.explored = new Set();
  for (const [x, y] of bot.path.slice(0, Math.floor(bot.path.length * 0.4))) revealAround(x, y);
  state.hasKey = false; state.shardsGot = 2; state.moves = 38; state.elapsed = 41.2;
  const best = state.bestTimes[state.levelIndex];
  state.bestLine = best ? `Best on ${level.name}: ${formatTime(best)} · ${state.completedLevels.size}/12 levels cleared`
    : `${state.completedLevels.size}/12 levels cleared · WASD or click to explore`;
  updateScore();
}
function tryStep(directionName) {
  const dir = DIRS.find((d) => d.name === directionName);
  const { x, y } = state.player;
  const open = openDirections(state.world.walls, state.world.cols, state.world.rows, x, y);
  state.player.dir = directionName;
  if (!open.includes(dir)) { audio.bump(); return false; }
  const nx = x + dir.dx, ny = y + dir.dy;
  if (isGateEdge(state.world, [x, y], [nx, ny])) {
    if (state.hasKey) {
      state.world.gate.open = true; state.hasKey = false; state.checkpoint = [x, y];
      audio.gate(); spawnParticles(nx, ny, '#ffd76a', 22, 4);
      announce('The brass key turns — gate open! The EXIT portal awaits.');
      updateScore();
    } else {
      audio.bump();
      announce('Locked gate. The brass key is hidden in a dead end — check your chart.');
      return false;
    }
  }
  state.stepFrom = [x, y]; state.stepTo = [nx, ny]; state.stepT = 0;
  state.player.moving = true;
  return true;
}
function onEnterCell(x, y) {
  state.moves++;
  revealAround(x, y);
  const world = state.world;
  if (!state.hasKey && !world.gate.open && x === world.keyCell[0] && y === world.keyCell[1]) {
    state.hasKey = true; audio.key(); spawnParticles(x, y, '#ffd76a', 20, 4);
    announce('Brass key found! Now open the locked gate.');
  }
  for (const shard of world.shards) {
    if (!shard.taken && shard.x === x && shard.y === y) {
      shard.taken = true; state.shardsGot++; audio.shard();
      spawnParticles(x, y, '#ffe9a8', 16, 3.4);
      announce(`Sun-shard ${state.shardsGot}/${world.shards.length} — the deep glitters.`);
    }
  }
  for (const trap of world.traps) {
    if (trap.x === x && trap.y === y && !state.trapCooldown.has(trap.id)) {
      state.trapCooldown.add(trap.id);
      const penalty = DIFFICULTIES[state.difficulty].trapPenaltySeconds;
      state.elapsed += penalty; audio.trap(); spawnParticles(x, y, '#ffb35c', 18, 3.6);
      announce(`Tide-vent! +${penalty}s on the clock.`);
    }
    if (trap.x !== x || trap.y !== y) state.trapCooldown.delete(trap.id);
  }
  updateScore();
  if (x === world.exit[0] && y === world.exit[1]) finishRun();
}
function finishRun() {
  const world = state.world;
  const exploredPct = Math.round((state.explored.size / (world.cols * world.rows)) * 100);
  const parBonus = Math.max(0, Math.round(state.parSeconds - state.elapsed)) * SCORE_RULES.parBonusPerSecond;
  const efficiency = state.moves <= world.solutionLength * 1.6 ? SCORE_RULES.moveEfficiencyBonus : 0;
  const finalScore = state.score + parBonus + efficiency;
  const stars = 1 + (state.elapsed <= state.parSeconds ? 1 : 0)
    + (state.shardsGot >= Math.ceil(world.shards.length * 0.7) ? 1 : 0);
  let isBest = false;
  if (state.mode === 'campaign') {
    state.completedLevels.add(state.levelIndex);
    state.unlockedLevel = Math.max(state.unlockedLevel, Math.min(11, state.levelIndex + 1));
    if (!state.bestTimes[state.levelIndex] || state.elapsed < state.bestTimes[state.levelIndex]) {
      state.bestTimes[state.levelIndex] = state.elapsed; isBest = true;
    }
    persistSave();
  }
  state.score = finalScore;
  state.winStats = {
    time: state.elapsed, moves: state.moves, solutionMoves: world.solutionLength,
    shardsGot: state.shardsGot, shardTotal: world.shards.length,
    exploredPct, score: finalScore, stars, isBest,
  };
  state.scene = 'win';
  audio.win();
  spawnParticles(world.exit[0], world.exit[1], '#ffe9a8', 42, 4.6);
  spawnParticles(world.exit[0], world.exit[1], state.biome.glow, 30, 3.4);
  announce(`Portal reached in ${formatTime(state.elapsed)} with ${state.moves} moves.`);
}
function sentryCollisionCheck(now) {
  if (now < state.invulnerableUntil || state.scene !== 'play') return;
  for (const sentry of state.world.sentries) {
    if (Math.hypot(sentry.x - state.player.px, sentry.y - state.player.py) < 0.45) {
      const penalty = DIFFICULTIES[state.difficulty].trapPenaltySeconds;
      state.elapsed += penalty; audio.sentryHit();
      spawnParticles(state.player.x, state.player.y, '#ff78a0', 22, 4);
      const [cx, cy] = state.checkpoint;
      state.player.x = cx; state.player.y = cy; state.player.px = cx; state.player.py = cy;
      state.stepFrom = null; state.stepTo = null; state.pathQueue = [];
      state.invulnerableUntil = now + 2500;
      announce(`A wisp sentry caught you! +${penalty}s, back to your checkpoint.`);
      break;
    }
  }
}
function updateSentries(dt) {
  const speed = DIFFICULTIES[state.difficulty].sentrySpeed;
  for (const sentry of state.world.sentries) {
    if (sentry.route.length < 2) continue;
    sentry.t += dt * speed * sentry.dir;
    while (sentry.t > 1 || sentry.t < 0) {
      if (sentry.t > 1) { sentry.leg++; sentry.t -= 1; if (sentry.leg >= sentry.route.length - 1) { sentry.dir = -1; sentry.leg = sentry.route.length - 2; sentry.t = 1 - sentry.t; } }
      else { sentry.leg--; sentry.t += 1; if (sentry.leg < 0) { sentry.dir = 1; sentry.leg = 0; sentry.t = -sentry.t; } }
    }
    const a = sentry.route[sentry.leg], b = sentry.route[sentry.leg + 1];
    sentry.x = a[0] + (b[0] - a[0]) * sentry.t;
    sentry.y = a[1] + (b[1] - a[1]) * sentry.t;
  }
}
function updatePlay(dt, now) {
  state.elapsed += dt;
  if (state.stepTo) {
    state.stepT += dt * 7.5; // cells per second
    const t = Math.min(1, state.stepT);
    const ease = t * t * (3 - 2 * t);
    state.player.px = state.stepFrom[0] + (state.stepTo[0] - state.stepFrom[0]) * ease;
    state.player.py = state.stepFrom[1] + (state.stepTo[1] - state.stepFrom[1]) * ease;
    if (t >= 1) {
      state.player.x = state.stepTo[0]; state.player.y = state.stepTo[1];
      state.player.px = state.player.x; state.player.py = state.player.y;
      state.stepFrom = null; state.stepTo = null; state.player.moving = false;
      audio.step();
      onEnterCell(state.player.x, state.player.y);
    }
  } else if (state.pathQueue.length) {
    const next = state.pathQueue[0];
    const dir = DIRS.find((d) => d.dx === next[0] - state.player.x && d.dy === next[1] - state.player.y);
    if (dir && tryStep(dir.name)) state.pathQueue.shift();
    else state.pathQueue = [];
  } else {
    const held = input.heldDirection();
    if (held) tryStep(held);
  }
  updateSentries(dt);
  sentryCollisionCheck(now);
}
function pathfindTo(targetX, targetY) {
  const world = state.world;
  if (targetX < 0 || targetY < 0 || targetX >= world.cols || targetY >= world.rows) return;
  const blocked = state.hasKey || world.gate.open ? new Set()
    : new Set([gateEdgeKey(world.gate.from, world.gate.to), gateEdgeKey(world.gate.to, world.gate.from)]);
  const path = solveMaze(world.walls, world.cols, world.rows, [state.player.x, state.player.y], [targetX, targetY], blocked);
  if (path.length > 1) {
    state.pathQueue = path.slice(1);
    announce(`Pathfinding ${path.length - 1} steps…`);
  } else if (targetX === state.player.x && targetY === state.player.y) {
    // clicked own cell: nothing to do
  } else {
    announce('No open route there yet — the gate may still be locked.');
  }
}
function handleAction(action) {
  audio.ensureContext();
  if (action.startsWith('mode:')) { state.mode = action.slice(5); audio.click(); }
  else if (action.startsWith('difficulty:')) { state.difficulty = action.slice(11); audio.click(); }
  else if (action.startsWith('level:')) { state.levelIndex = Number(action.slice(6)); state.mode = 'campaign'; refreshTitleBackdrop(); audio.click(); }
  else if (action === 'start') startSelected();
  else if (action === 'pause' && state.scene === 'play') state.scene = 'pause';
  else if (action === 'help' && state.scene === 'play') state.scene = 'help';
  else if (action === 'resume') state.scene = 'play';
  else if (action === 'mute') { state.muted = audio.toggleMute(); }
  else if (action === 'menu') { state.scene = 'title'; refreshTitleBackdrop(); }
  else if (action === 'restart') startSelected();
  else if (action === 'next') {
    if (state.mode === 'campaign') state.levelIndex = Math.min(11, state.levelIndex + 1);
    if (state.mode === 'endless') state.endlessDepth = (state.endlessDepth ?? 1) + 1;
    startSelected();
  }
}
const input = attachInput(canvas, {
  onHover: (pos) => { state.hover = pos; },
  onClick: (pos) => {
    audio.ensureContext();
    const button = state.buttons.find((b) => pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h);
    if (button) { handleAction(button.action); return; }
    if (state.scene === 'play' && pos.x < VIEW.mazeWidth) {
      const cam = cameraFor(state);
      pathfindTo(Math.floor(cam.x + pos.x / VIEW.cell), Math.floor(cam.y + pos.y / VIEW.cell));
    }
  },
  onKey: (code) => {
    if (code === 'Enter' || code === 'Space') {
      if (state.scene === 'title') startSelected();
      else if (state.scene === 'win') handleAction('next');
    } else if (code === 'KeyP' || code === 'Escape') {
      if (state.scene === 'play') state.scene = 'pause';
      else if (state.scene === 'pause' || state.scene === 'help') state.scene = 'play';
    } else if (code === 'KeyH' && state.scene === 'play') state.scene = 'help';
    else if (code === 'KeyM') state.muted = audio.toggleMute();
    else if (code === 'KeyR' && (state.scene === 'play' || state.scene === 'win')) startSelected();
  },
});
// ---- deterministic screenshot staging (real game state, seeded) ----
function stageShot(kind) {
  const seed = Number(params.get('seed') ?? 7);
  const stage = (levelIndex, fraction, { gateOpen = false, shardsFraction = 0.4, extraExplore = 0 } = {}) => {
    state.levelIndex = levelIndex;
    const level = CAMPAIGN_LEVELS[levelIndex];
    startRun({ level, seed: hashStringToSeed(`lanterndeep-level-${levelIndex}`) + seed, label: 'Campaign' });
    const bot = botSolveWorld(state.world);
    let atIndex = Math.min(bot.path.length - 1, Math.floor(bot.path.length * fraction));
    // keep the keeper off the frame edge in staged shots
    for (let probe = atIndex; probe < bot.path.length; probe++) {
      const [qx, qy] = bot.path[probe];
      if (qx >= 3 && qy >= 3 && qx <= state.world.cols - 4 && qy <= state.world.rows - 4) { atIndex = probe; break; }
    }
    const at = bot.path[atIndex];
    state.player.x = at[0]; state.player.y = at[1]; state.player.px = at[0]; state.player.py = at[1];
    state.explored = new Set();
    const exploreTo = Math.min(bot.path.length, atIndex + 1 + Math.floor(bot.path.length * extraExplore));
    for (const [x, y] of bot.path.slice(0, exploreTo)) revealAround(x, y, 3.4);
    // a few side branches explored too, so the chart reads organically filled
    for (let i = 0; i <= atIndex; i += 7) revealAround(bot.path[i][0], bot.path[i][1], 4.4);
    state.moves = atIndex + Math.floor(atIndex * 0.22);
    state.elapsed = state.moves * 1.35;
    const shardCount = Math.floor(state.world.shards.length * shardsFraction);
    state.world.shards.forEach((s, i) => { s.taken = i < shardCount; });
    state.shardsGot = shardCount;
    state.hasKey = gateOpen ? false : fraction > 0.42;
    if (gateOpen) { state.world.gate.open = true; state.checkpoint = state.world.gate.from; }
    state.world.sentries.forEach((s, i) => {
      s.leg = Math.floor(s.route.length * (0.25 + i * 0.2)); s.t = 0.5;
      const a = s.route[s.leg], b = s.route[Math.min(s.leg + 1, s.route.length - 1)];
      s.x = (a[0] + b[0]) / 2; s.y = (a[1] + b[1]) / 2;
    });
    updateScore();
    return bot;
  };
  if (kind === 'title') {
    state.levelIndex = 2; state.completedLevels = new Set([0, 1]); state.unlockedLevel = 3;
    state.scene = 'title'; refreshTitleBackdrop();
  } else if (kind === 'mid') {
    stage(4, 0.38, { shardsFraction: 0.37 });
    announce('Brass key held — gate ahead, EXIT charted ★');
    state.hasKey = true;
  } else if (kind === 'late') {
    stage(9, 0.88, { gateOpen: true, shardsFraction: 0.82 });
    revealAround(state.world.exit[0], state.world.exit[1], 3.4);
    announce('Gate open — the EXIT portal is close!');
  } else if (kind === 'win') {
    const bot = stage(7, 1, { gateOpen: true, shardsFraction: 0.9, extraExplore: 0.1 });
    state.player.x = state.world.exit[0]; state.player.y = state.world.exit[1];
    state.player.px = state.player.x; state.player.py = state.player.y;
    state.moves = bot.botMoves + 18; state.elapsed = 128.4;
    finishRun();
  }
}
refreshTitleBackdrop();
if (shotMode) stageShot(shotMode);
let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (state.scene === 'play' && !shotMode) updatePlay(dt, now);
  for (const p of state.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += dt * 0.6; p.life -= dt * 1.4; }
  state.particles = state.particles.filter((p) => p.life > 0);
  drawGame(ctx, state, shotMode ? 12345 : now);
  if (!window.__shotReady) { window.__shotReady = true; window.__gameState = state; }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
