// Hand-in program for Hedgewick (Node 22, standard library only). It copies the static game
// (game/) and the maker's real browser screenshots (screenshots/) to /output, then writes
// /output/dossier.json with the kit's unchanged library (vendor/makefun-game.ts), so the gate can
// rebuild the dossier byte for byte. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DossierError, buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps: only text_max_bytes shapes the dossier's bytes; the rest refuse an entry
// the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Copies the playable game and its screenshots into the output directory. */
function copyDeliverables(): void {
  mkdirSync(out, { recursive: true });
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  if (existsSync(join(here, 'screenshots'))) {
    cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  }
}

/** Writes the dossier the gate will rebuild; a refusal is printed and fails the run. */
function writeDossier(): void {
  try {
    const dossier = buildDossier(out, caps);
    writeFileSync(join(out, 'dossier.json'), dossier);
    const shots = readdirSync(join(out, 'screenshots')).filter((name) => !name.startsWith('.')).length;
    console.log(`main.ts: game/, ${shots} screenshots and dossier.json (${dossier.length} bytes) are in ${out}`);
  } catch (error) {
    if (!(error instanceof DossierError)) throw error;
    console.error(`main.ts: buildDossier refused this entry: ${error.message}`);
    process.exitCode = 1;
  }
}

copyDeliverables();
writeDossier();
