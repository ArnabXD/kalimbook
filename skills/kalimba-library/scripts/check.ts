// Run: bun check.ts [file]   -> checks songs.json in the current folder with the same code the app uses
import { readFileSync } from 'node:fs';

import { parseLibrary } from './library';

try {
  const { name, songs } = parseLibrary(readFileSync(process.argv[2] ?? 'songs.json', 'utf8'));
  console.log(`OK: "${name}", ${songs.length} songs, ${songs.filter((s) => s.skipped).length} hidden for unplayable notes`);
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
