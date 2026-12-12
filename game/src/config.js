// Static tuning for Lanterndeep: biomes, campaign shape, difficulty knobs.
export const BIOMES = [
  { name: "Tideglass Grotto", floor: "#12303a", floorDim: "#0a1d24", wall: "#3fa7b8", accent: "#8ff3ff", glow: "#c8fbff" },
  { name: "Emberworks", floor: "#38201a", floorDim: "#211310", wall: "#c96a3b", accent: "#ffb36b", glow: "#ffe3b3" },
  { name: "Verdant Ruin", floor: "#1c3320", floorDim: "#101f13", wall: "#5fae62", accent: "#b6ff9e", glow: "#e4ffd2" },
  { name: "Starvault Deep", floor: "#241b3d", floorDim: "#150f27", wall: "#8a6fe8", accent: "#d3b8ff", glow: "#f1e6ff" },
];

export const ALGORITHMS = ["backtracker", "prim", "kruskal", "wilson"];

export const DIFFICULTIES = {
  easy: { label: "Easy", lantern: 4.2, wispStepMs: 620, wispBonus: 0, trapBonus: 0, scoreMult: 1 },
  normal: { label: "Normal", lantern: 3.4, wispStepMs: 480, wispBonus: 1, trapBonus: 2, scoreMult: 2 },
  hard: { label: "Hard", lantern: 2.7, wispStepMs: 360, wispBonus: 2, trapBonus: 4, scoreMult: 3 },
};

export const CAMPAIGN_LEVELS = 12;

// One campaign level: three levels per biome, maze algorithm rotates,
// board grows two cells every level up to a 31x31 cap.
export function campaignLevel(level) {
  const n = Math.max(1, Math.min(CAMPAIGN_LEVELS, level | 0));
  const size = Math.min(31, 11 + (n - 1) * 2);
  return {
    mode: "campaign",
    level: n,
    width: size,
    height: size,
    biome: BIOMES[Math.floor((n - 1) / 3)],
    algorithm: ALGORITHMS[(n - 1) % ALGORITHMS.length],
    seed: 1000 + n * 7919,
    shards: 3 + Math.floor(n / 2),
    traps: 2 + n,
    wisps: Math.floor(n / 3),
    braid: 0.22,
  };
}

export function dailyLevel(date = new Date()) {
  const stamp = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
  return {
    mode: "daily", level: 1, width: 23, height: 23,
    biome: BIOMES[stamp % BIOMES.length],
    algorithm: ALGORITHMS[stamp % ALGORITHMS.length],
    seed: stamp, shards: 8, traps: 10, wisps: 3, braid: 0.25,
  };
}

export function endlessLevel(depth, seed) {
  const size = Math.min(35, 13 + depth * 2);
  return {
    mode: "endless", level: depth, width: size, height: size,
    biome: BIOMES[(depth - 1) % BIOMES.length],
    algorithm: ALGORITHMS[(depth - 1) % ALGORITHMS.length],
    seed, shards: 4 + depth, traps: 4 + depth * 2,
    wisps: Math.min(6, 1 + Math.floor(depth / 2)), braid: 0.25,
  };
}
