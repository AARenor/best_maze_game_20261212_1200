// Node 22 hand-in for the UNDERLIGHT maze game. Standard library only: copy the static game and
// the maker's browser screenshots into MAKEFUN_OUTPUT_DIR (/output in the grader), then write the
// dossier with the kit's unchanged library so the gate can rebuild it byte for byte.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DossierError, buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Copy the browser files and the real screenshots to the output directory. */
function copyDeliverables() {
  mkdirSync(out, { recursive: true });
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  if (existsSync(join(here, 'screenshots'))) {
    cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  }
}

/** Build and write the dossier: its bytes must equal the gate's own buildDossier output. */
function writeDossier() {
  try {
    const dossier = buildDossier(out, caps);
    writeFileSync(join(out, 'dossier.json'), dossier);
    const digest = createHash('sha256').update(dossier).digest('hex').slice(0, 16);
    const shots = readdirSync(join(out, 'screenshots')).filter((name) => !name.startsWith('.')).length;
    console.log(`main.ts: hand-in ready — game/, ${shots} screenshots and dossier.json (${dossier.length} bytes, sha256 ${digest}) in ${out}`);
  } catch (error) {
    if (!(error instanceof DossierError)) throw error;
    console.error(`main.ts: buildDossier refused this entry: ${error.message}`);
    process.exitCode = 1;
  }
}

// Each grader run starts from an empty output directory, so both write exactly these bytes.
copyDeliverables();
writeDossier();
