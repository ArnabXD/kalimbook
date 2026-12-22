import assert from 'node:assert';
import { test } from 'node:test';
import { searchSongs } from '../songs';

const titles = (query: string) => searchSongs(query).map((s) => s.title);
const TERA = 'Tera Ban Jaunga (Kabir Singh)';

test('title words match in any order, without the punctuation', () => {
  assert.deepEqual(titles('tera ban jaunga kabir'), [TERA]);
  assert.ok(titles('Kabir Singh  tera ban').includes(TERA));
});

test('title matches come before lyric matches', () => {
  assert.equal(titles('tera ban')[0], TERA);
});

test('lyrics match on the exact phrase only', () => {
  // As separate words this matches over 200 songs.
  assert.ok(searchSongs('tum hi ho').length < 20);
  assert.ok(titles('arijit singh').length > 4);
  assert.deepEqual(titles('zzqx'), []);
});
