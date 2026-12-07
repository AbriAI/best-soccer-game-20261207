// Emberfield Cup — the make.fun entry program (Node 22, standard library
// only). The game is this directory's game/ folder: plain static files a
// desktop browser loads offline (game/index.html and its ES modules, no
// library and no network request). This program hands it in: it copies game/
// and screenshots/ from beside this file to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored
// make.fun library.
//
// Serve the game locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the bytes; the others
// refuse an entry the scorer would refuse (more than 4 screenshots or one
// over 256 KiB; more than 993 files in game/ or 48 MiB of game files in all,
// or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function countTree(dir: string): { entries: number; bytes: number; bad: string[] } {
  let entries = 0;
  let bytes = 0;
  const bad: string[] = [];
  const walk = (path: string, rel: string) => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      entries += 1;
      const child = join(path, entry.name);
      const childRel = rel === '' ? entry.name : `${rel}/${entry.name}`;
      if (Buffer.byteLength(childRel) > 1000) bad.push(`game/${childRel}: path over 1000 bytes`);
      if (entry.isDirectory()) walk(child, childRel);
      else if (entry.isFile()) bytes += lstatSync(child).size;
      else bad.push(`game/${childRel}: not a plain file or directory`);
    }
  };
  walk(dir, '');
  return { entries, bytes, bad };
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  const tree = countTree(join(out, 'game'));
  console.log(`dossier written: game/ has ${tree.entries} entries, ${tree.bytes} bytes`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const tree = countTree(join(out, 'game'));
  const lines = [
    'main.ts: no dossier.json written: buildDossier refuses this entry:',
    ...tree.bad.map((line) => `  dossier: ${line}`),
    `  dossier: game/ has ${tree.entries} entries (max 993) and ${tree.bytes} bytes (max 50331648)`,
    `  (buildDossier stopped at the first it met: ${err.message})`,
  ];
  console.error(lines.join('\n'));
  process.exitCode = 1;
}
