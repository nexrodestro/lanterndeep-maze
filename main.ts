// Lanterndeep entry point: stage the static game plus screenshots into the
// output directory and emit the dossier describing exactly what was staged.
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const rootDir = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

mkdirSync(outputDir, { recursive: true });
cpSync(join(rootDir, "game"), join(outputDir, "game"), { recursive: true });
cpSync(join(rootDir, "screenshots"), join(outputDir, "screenshots"), {
  recursive: true,
});

const dossier = buildDossier(rootDir, { text_max_bytes: 4 * 1024 * 1024 });
writeFileSync(join(outputDir, "dossier.json"), dossier);
console.log(`Lanterndeep staged to ${outputDir}`);
