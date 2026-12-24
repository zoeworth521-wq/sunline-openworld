// SUNLINE entry packaging script for make.fun (Node 22, standard library only).
// Copies the offline static game/ tree and screenshots/ into MAKEFUN_OUTPUT_DIR (or /output)
// and emits the deterministic canonical dossier.json built via vendor/makefun-game.ts.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const DOSSIER_LIMITS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function packageSunlineEntry(): void {
  mkdirSync(outputDir, { recursive: true });
  cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });

  const shotsTarget = join(outputDir, 'screenshots');
  mkdirSync(shotsTarget, { recursive: true });
  const shotsSource = join(repoRoot, 'screenshots');
  if (existsSync(shotsSource)) {
    cpSync(shotsSource, shotsTarget, { recursive: true });
  }

  try {
    const dossierBytes = buildDossier(outputDir, DOSSIER_LIMITS);
    writeFileSync(join(outputDir, 'dossier.json'), dossierBytes);
  } catch (error) {
    if (error instanceof DossierError) {
      console.error(`SUNLINE main.ts dossier validation failed (${error.limit ?? 'rule'}): ${error.message}`);
      process.exitCode = 1;
      return;
    }
    throw error;
  }
}

packageSunlineEntry();
