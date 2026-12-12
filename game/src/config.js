// Lanterndeep campaign data: four sunken biomes, twelve hand-tuned levels,
// three difficulties. Pure data — generation, rendering and scoring read it.
export const VIEW = { width: 1280, height: 480, mazeWidth: 944, hudX: 944, cell: 47 };
export const BIOMES = [
  { id: 'tideglass', name: 'Tideglass Grotto', floorA: '#14505e', floorB: '#0f4250', wallTop: '#2e7d8c', wallFace: '#174b5c', wallEdge: '#57c7d4', accent: '#ffd76a', glow: '#7ff3e2', mote: '#b8fff2', deep: '#04141c' },
  { id: 'emberworks', name: 'The Emberworks', floorA: '#4d281b', floorB: '#402016', wallTop: '#8c4a2e', wallFace: '#5c2c17', wallEdge: '#e08a4c', accent: '#ffe08a', glow: '#ffb35c', mote: '#ffd9a8', deep: '#160806' },
  { id: 'verdant', name: 'Verdant Ruin', floorA: '#1f4729', floorB: '#193a21', wallTop: '#3f7d46', wallFace: '#234d2c', wallEdge: '#7cc46a', accent: '#fff3a0', glow: '#b6ff8a', mote: '#e2ffc8', deep: '#06140a' },
  { id: 'starvault', name: 'Starvault Deep', floorA: '#32245c', floorB: '#281c4c', wallTop: '#5b4a9c', wallFace: '#362a63', wallEdge: '#a58cff', accent: '#ffe9a8', glow: '#c9b8ff', mote: '#efe8ff', deep: '#0a0618' },
];
// algorithm rotates so each biome feels structurally different to walk.
export const CAMPAIGN_LEVELS = [
  { name: 'First Descent', biome: 0, cols: 21, rows: 13, algorithm: 'backtracker', braid: 0.04, shards: 5, traps: 2, sentries: 0, parSeconds: 95 },
  { name: 'Shell Galleries', biome: 0, cols: 25, rows: 15, algorithm: 'prim', braid: 0.05, shards: 6, traps: 3, sentries: 1, parSeconds: 95 },
  { name: 'The Drowned Gate', biome: 0, cols: 29, rows: 17, algorithm: 'kruskal', braid: 0.05, shards: 7, traps: 4, sentries: 1, parSeconds: 120 },
  { name: 'Cinder Stair', biome: 1, cols: 27, rows: 17, algorithm: 'backtracker', braid: 0.06, shards: 7, traps: 5, sentries: 1, parSeconds: 120 },
  { name: 'Furnace Loops', biome: 1, cols: 31, rows: 19, algorithm: 'prim', braid: 0.08, shards: 8, traps: 6, sentries: 2, parSeconds: 115 },
  { name: 'Magma Heart', biome: 1, cols: 33, rows: 19, algorithm: 'wilson', braid: 0.06, shards: 9, traps: 7, sentries: 2, parSeconds: 140 },
  { name: 'Rootbound Halls', biome: 2, cols: 31, rows: 19, algorithm: 'kruskal', braid: 0.07, shards: 9, traps: 6, sentries: 2, parSeconds: 130 },
  { name: 'Firefly Hollow', biome: 2, cols: 35, rows: 21, algorithm: 'wilson', braid: 0.08, shards: 10, traps: 8, sentries: 3, parSeconds: 145 },
  { name: 'The Overgrown Crown', biome: 2, cols: 37, rows: 21, algorithm: 'prim', braid: 0.08, shards: 11, traps: 9, sentries: 3, parSeconds: 135 },
  { name: 'Vault of Small Stars', biome: 3, cols: 35, rows: 21, algorithm: 'backtracker', braid: 0.07, shards: 11, traps: 9, sentries: 3, parSeconds: 150 },
  { name: 'Comet Catacombs', biome: 3, cols: 39, rows: 23, algorithm: 'kruskal', braid: 0.09, shards: 12, traps: 11, sentries: 4, parSeconds: 160 },
  { name: 'Lanterndeep Heart', biome: 3, cols: 43, rows: 25, algorithm: 'wilson', braid: 0.09, shards: 14, traps: 13, sentries: 5, parSeconds: 175 },
];
export const DIFFICULTIES = {
  wanderer: { label: 'Wanderer', sentrySpeed: 0.55, trapPenaltySeconds: 3, lanternRadius: 4.6, scoreMultiplier: 1 },
  keeper: { label: 'Keeper', sentrySpeed: 0.85, trapPenaltySeconds: 5, lanternRadius: 3.9, scoreMultiplier: 1.5 },
  abyssal: { label: 'Abyssal', sentrySpeed: 1.2, trapPenaltySeconds: 8, lanternRadius: 3.2, scoreMultiplier: 2.25 },
};
export const SCORE_RULES = { shard: 150, key: 300, door: 200, exploredPercent: 12, parBonusPerSecond: 10, moveEfficiencyBonus: 400 };
