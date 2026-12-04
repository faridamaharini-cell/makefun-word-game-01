// CHAINWORDS — hand-in program (Node 22, standard library only).
// Copies game/ and screenshots/ from beside this file to /output and writes
// /output/dossier.json with the vendored make.fun dossier library, so the
// judge can read the game. Outside the grader, MAKEFUN_OUTPUT_DIR stands
// in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  buildDossier,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps are the gate's own: 4 screenshots at most 256 KiB each, game/
// at most 993 files and 48 MiB, and the dossier text capped at 160 KiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: DOSSIER_MAX_BYTES },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  // Verify the hand-in before reporting success: the dossier must exist
  // and be non-empty, and the screenshots must have arrived with it.
  const dossierBytes = statSync(join(out, 'dossier.json')).size;
  const shots = readdirSync(join(out, 'screenshots')).filter((name) => !name.startsWith('.'));
  if (dossierBytes === 0 || shots.length === 0) {
    throw new Error('dossier.json is empty or no screenshots were copied');
  }
  console.log(`dossier.json written (${dossierBytes} bytes, ${shots.length} screenshots)`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    console.error(
      `Check: screenshots/ holds ${DOSSIER_MAX_IMAGES} images at most, each under ${DOSSIER_MAX_BYTES} bytes; ` +
        'game/ holds plain files only, game/index.html exists and is under 1 MiB.',
    );
    process.exitCode = 1;
  } else {
    throw err;
  }
}
