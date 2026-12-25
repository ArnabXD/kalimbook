// Run: bun convert.ts western song.txt   (or: sargam song.txt)   -> prints the song's tab as JSON
import { readFileSync } from 'node:fs';

import { fromSargam, fromWestern } from './tab';

if (import.meta.main) {
  const [notation, file] = process.argv.slice(2);
  const read = { western: fromWestern, sargam: fromSargam }[notation];
  try {
    if (!read || !file) throw new Error('Use: bun convert.ts <western|sargam> <file>');
    const tab = read(readFileSync(file, 'utf8'));
    if (!tab) throw new Error('This song does not fit 17 keys, even with two tines retuned.');
    if (tab.skipped) console.error(`${tab.skipped} notes do not fit and became ×. The app hides songs like this.`);
    if (tab.octavesUnsure) console.error('Some octave marks seem to be missing. Check the song by ear.');
    console.log(JSON.stringify(tab, null, 2));
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
