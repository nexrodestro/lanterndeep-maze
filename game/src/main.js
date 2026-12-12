// Lanterndeep game loop: modes, movement, hazards, scoring, persistence,
// and deterministic ?shot= staging for reproducible screenshots.
import {
  CAMPAIGN_LEVELS, DIFFICULTIES, campaignLevel, dailyLevel, endlessLevel,
} from "./config.js";
import { cellAt, cellX, cellY, edgeKey, findPath, hasPassage } from "./maze.js";
import { buildWorld, stepWisp } from "./world.js";
import { drawBoard, drawMinimap } from "./render.js";
import { createAudio } from "./audio.js";
import { bindInput } from "./input.js";

const $ = (id) => document.getElementById(id);
const board = $("board"), minimap = $("minimap");
const audio = createAudio();
const params = new URLSearchParams(location.search);
const shot = params.get("shot");
const shotSeed = params.get("seed");

const store = {
  read(key, fallback) {
    try { return JSON.parse(localStorage.getItem(`lanterndeep:${key}`)) ?? fallback; }
    catch { return fallback; }
  },
  write(key, value) {
    try { localStorage.setItem(`lanterndeep:${key}`, JSON.stringify(value)); } catch { /* private mode */ }
  },
};

let world = null;
let state = null;
let mode = "campaign";
let campaignAt = Math.min(CAMPAIGN_LEVELS, store.read("unlocked", 1));
let endlessDepth = 1;
let lastWispStep = 0;
let lastAutoStep = 0;

function difficulty() { return DIFFICULTIES[$("difficulty").value] || DIFFICULTIES.normal; }

function specForMode() {
  if (shotSeed !== null) {
    const spec = campaignLevel(shot === "late" || shot === "win" ? 9 : 4);
    spec.seed = Number(shotSeed) || 7;
    return spec;
  }
  if (mode === "daily") return dailyLevel();
  if (mode === "endless") {
    return endlessLevel(endlessDepth, Math.floor(Math.random() * 1e9));
  }
  return campaignLevel(campaignAt);
}

function revealAround(cell) {
  const radius = difficulty().lantern;
  const cx = cellX(world.maze, cell), cy = cellY(world.maze, cell);
  state.visible.clear();
  const reach = Math.ceil(radius);
  for (let y = cy - reach; y <= cy + reach; y++) {
    for (let x = cx - reach; x <= cx + reach; x++) {
      if (x < 0 || y < 0 || x >= world.maze.width || y >= world.maze.height) continue;
      if (Math.hypot(x - cx, y - cy) <= radius) {
        const c = cellAt(world.maze, x, y);
        state.visible.add(c); state.explored.add(c);
      }
    }
  }
}

function startLevel() {
  world = buildWorld(specForMode(), difficulty());
  state = {
    player: world.start, hasKey: false, collected: new Set(),
    explored: new Set(), visible: new Set(), moves: 0,
    startedAt: performance.now(), elapsedMs: 0, paused: false,
    won: false, autoPath: [], hurtUntil: 0, lantern: difficulty().lantern,
    now: performance.now(), message: "",
  };
  revealAround(state.player);
  hideOverlay();
  refreshLevelSelect();
  updateHud();
}

function formatTime(ms) {
  const total = Math.floor(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function score() {
  const timeBonus = Math.max(0, world.par * 900 - state.elapsedMs) / 100;
  const raw = state.collected.size * 150 + (state.hasKey ? 200 : 0)
    + (state.won ? 1000 + timeBonus : 0) - state.moves * 2;
  return Math.max(0, Math.round(raw)) * difficulty().scoreMult;
}

function updateHud() {
  const total = world.maze.width * world.maze.height;
  $("hud-level").textContent = world.spec.mode === "campaign"
    ? `Level ${world.spec.level}/${CAMPAIGN_LEVELS}`
    : world.spec.mode === "daily" ? "Daily Descent" : `Endless depth ${world.spec.level}`;
  $("hud-biome").textContent = world.spec.biome.name;
  $("hud-time").textContent = formatTime(state.elapsedMs);
  $("hud-moves").textContent = `Moves ${state.moves}`;
  $("hud-par").textContent = `Par ${world.par}`;
  $("hud-explored").textContent = `Explored ${Math.round((state.explored.size / total) * 100)}%`;
  $("hud-shards").textContent = `Shards ${state.collected.size}/${world.shards.length}`;
  $("hud-key").textContent = state.hasKey ? "Key ⚷ held" : "Key —";
  $("hud-score").textContent = `Score ${score()}`;
  $("message").textContent = state.message;
  const best = store.read(`best:${world.spec.mode}:${world.spec.level}`, null);
  $("best").textContent = best ? `Best: ${formatTime(best)}` : "Best: —";
}

function showOverlay(title, body, action, stars = "") {
  $("overlay-title").textContent = title;
  $("overlay-body").textContent = body;
  $("overlay-stars").textContent = stars;
  $("overlay-action").textContent = action;
  $("overlay").classList.add("show");
}
function hideOverlay() { $("overlay").classList.remove("show"); }
function overlayOpen() { return $("overlay").classList.contains("show"); }

function starsForWin() {
  let stars = 1;
  if (state.moves <= world.par * 1.6) stars++;
  if (state.collected.size >= Math.ceil(world.shards.length / 2)) stars++;
  return "★".repeat(stars) + "☆".repeat(3 - stars);
}

function winLevel() {
  state.won = true;
  audio.win();
  const key = `best:${world.spec.mode}:${world.spec.level}`;
  const best = store.read(key, null);
  if (!best || state.elapsedMs < best) store.write(key, Math.round(state.elapsedMs));
  if (world.spec.mode === "campaign") {
    const unlocked = Math.max(store.read("unlocked", 1), Math.min(CAMPAIGN_LEVELS, world.spec.level + 1));
    store.write("unlocked", unlocked);
  }
  showOverlay(
    "Portal Reached",
    `${world.spec.biome.name} cleared in ${formatTime(state.elapsedMs)} with `
      + `${state.moves} moves (par ${world.par}), ${state.collected.size} sun-shards, score ${score()}.`,
    world.spec.mode === "campaign" && world.spec.level >= CAMPAIGN_LEVELS
      ? "Play Again" : "Descend Further",
    starsForWin(),
  );
}

function hurt(reason) {
  if (performance.now() < state.hurtUntil) return;
  state.hurtUntil = performance.now() + 1500;
  state.player = world.start;
  state.autoPath = [];
  state.elapsedMs += 10000;
  state.message = reason;
  audio.hurt();
  revealAround(state.player);
}

function enterCell(cell) {
  state.player = cell;
  state.moves++;
  revealAround(cell);
  if (cell === world.key && !state.hasKey) {
    state.hasKey = true;
    state.message = "Brass key claimed — the gate will open.";
    audio.key();
  }
  if (world.shards.includes(cell) && !state.collected.has(cell)) {
    state.collected.add(cell);
    state.message = "Sun-shard gathered.";
    audio.pickup();
  }
  if (world.traps.has(cell)) { hurt("A tide-vent flushed you back to the entrance (+10s)."); return; }
  if (world.wisps.some((w) => w.cell === cell)) {
    hurt("A wisp sentry caught you (+10s)."); return;
  }
  if (cell === world.exit) winLevel();
}

function tryMove(dx, dy) {
  if (!state || state.paused || state.won || overlayOpen()) return;
  audio.startAmbient();
  const x = cellX(world.maze, state.player) + dx;
  const y = cellY(world.maze, state.player) + dy;
  if (x < 0 || y < 0 || x >= world.maze.width || y >= world.maze.height) return;
  const target = cellAt(world.maze, x, y);
  if (!hasPassage(world.maze, state.player, target)) return;
  if (edgeKey(state.player, target) === world.gate.edge && !state.hasKey) {
    state.message = "Locked gate — find the brass key in a dead-end branch.";
    audio.gate();
    return;
  }
  state.autoPath = [];
  enterCell(target);
  updateHud();
}

function pickCell(fx, fy) {
  if (!state || state.paused || state.won || overlayOpen()) return;
  audio.startAmbient();
  const x = Math.floor(fx * world.maze.width);
  const y = Math.floor(fy * world.maze.height);
  const target = cellAt(world.maze, x, y);
  if (!state.explored.has(target)) {
    state.message = "That cell is still uncharted.";
    updateHud(); return;
  }
  const blocked = state.hasKey ? null : world.gate.edge;
  const path = findPath(world.maze, state.player, target, blocked);
  if (!path) {
    state.message = "No charted route there — the gate may still be locked.";
    updateHud(); return;
  }
  state.autoPath = path.slice(1);
}

function togglePause() {
  if (!state || state.won) return;
  state.paused = !state.paused;
  if (state.paused) {
    showOverlay("Paused", "The lantern holds its breath.", "Resume");
  } else hideOverlay();
}

function toggleMute() {
  audio.setMuted(!audio.isMuted());
  store.write("muted", audio.isMuted());
  $("btn-mute").textContent = audio.isMuted() ? "Unmute" : "Mute";
}

function refreshLevelSelect() {
  const select = $("level-select");
  const unlocked = store.read("unlocked", 1);
  select.innerHTML = "";
  for (let level = 1; level <= CAMPAIGN_LEVELS; level++) {
    const option = document.createElement("option");
    option.value = String(level);
    option.textContent = level <= unlocked ? `Level ${level}` : `Level ${level} (locked)`;
    option.disabled = level > unlocked && !shot;
    select.append(option);
  }
  select.value = String(campaignAt);
}

function overlayAction() {
  audio.startAmbient();
  if (state && state.paused) { togglePause(); return; }
  if (state && state.won) {
    if (world.spec.mode === "campaign") {
      campaignAt = world.spec.level >= CAMPAIGN_LEVELS ? 1 : world.spec.level + 1;
    } else if (world.spec.mode === "endless") endlessDepth++;
    startLevel();
    return;
  }
  hideOverlay();
}

function stageShot() {
  if (!shot) {
    showOverlay(
      "Lanterndeep",
      "Twelve sunken levels, four biomes. Find the brass key in a dead-end "
        + "branch, open the gate on the solution route, and reach the glowing "
        + "exit — the star on your chart marks it from the first step.",
      "Descend",
    );
    return;
  }
  const route = findPath(world.maze, world.start, world.key)
    .concat(findPath(world.maze, world.key, world.exit).slice(1));
  const reveal = (cells) => cells.forEach((c) => { revealAround(c); });
  if (shot === "title") {
    showOverlay("Lanterndeep", "The Sunken Labyrinth — twelve levels, four biomes, one lantern.", "Descend");
  } else if (shot === "mid") {
    const at = Math.floor(route.length * 0.4);
    reveal(route.slice(0, at));
    state.player = route[at]; state.moves = at; state.elapsedMs = 84000;
    state.hasKey = route.slice(0, at).includes(world.key);
    state.collected = new Set(world.shards.filter((s) => state.explored.has(s)).slice(0, 2));
    revealAround(state.player);
  } else if (shot === "late" || shot === "win") {
    reveal(route);
    state.hasKey = true;
    state.collected = new Set(world.shards.slice(0, Math.ceil(world.shards.length * 0.7)));
    state.moves = Math.round(world.par * 1.2);
    state.elapsedMs = 196000;
    state.player = shot === "win" ? world.exit : route[Math.floor(route.length * 0.88)];
    revealAround(state.player);
    if (shot === "win") winLevel();
  }
  updateHud();
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!world || !state) return;
  state.now = now;
  if (!state.paused && !state.won && !overlayOpen() && !shot) {
    state.elapsedMs += Math.min(100, now - (frame.last || now));
    if (now - lastWispStep > difficulty().wispStepMs) {
      lastWispStep = now;
      for (const wisp of world.wisps) {
        stepWisp(wisp);
        if (wisp.cell === state.player) hurt("A wisp sentry caught you (+10s).");
      }
    }
    if (state.autoPath.length && now - lastAutoStep > 110) {
      lastAutoStep = now;
      const next = state.autoPath.shift();
      if (edgeKey(state.player, next) === world.gate.edge && !state.hasKey) {
        state.autoPath = [];
        state.message = "Locked gate — find the brass key first.";
      } else enterCell(next);
    }
    updateHud();
  }
  frame.last = now;
  drawBoard(board, world, state);
  drawMinimap(minimap, world, state);
}

$("btn-campaign").addEventListener("click", () => { mode = "campaign"; startLevel(); });
$("btn-daily").addEventListener("click", () => { mode = "daily"; startLevel(); });
$("btn-endless").addEventListener("click", () => { mode = "endless"; endlessDepth = 1; startLevel(); });
$("btn-pause").addEventListener("click", togglePause);
$("btn-restart").addEventListener("click", startLevel);
$("btn-mute").addEventListener("click", toggleMute);
$("btn-help").addEventListener("click", () => showOverlay(
  "Keeper's Notes",
  "WASD / arrows move; click a charted cell to pathfind. The brass key hides "
    + "in a dead-end branch; the gate blocks the only route to the exit until "
    + "you hold it. Sun-shards raise your score. Tide-vents and wisp sentries "
    + "flush you back to the entrance with a 10-second penalty. The star on "
    + "the chart always marks the exit.",
  "Back to the Deep",
));
$("difficulty").addEventListener("change", startLevel);
$("level-select").addEventListener("change", (event) => {
  mode = "campaign"; campaignAt = Number(event.target.value); startLevel();
});
$("overlay-action").addEventListener("click", overlayAction);

bindInput(board, {
  onMove: tryMove,
  onPick: pickCell,
  onPause: togglePause,
  onRestart: startLevel,
  onMute: toggleMute,
  onConfirm: () => { if (overlayOpen()) overlayAction(); },
});

audio.setMuted(Boolean(store.read("muted", false)));
$("btn-mute").textContent = audio.isMuted() ? "Unmute" : "Mute";
startLevel();
stageShot();
requestAnimationFrame(frame);
