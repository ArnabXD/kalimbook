import assert from 'node:assert';
import { test } from 'node:test';
import { keysUsedOf, lowerOf, noteRuns, searchSongs, songs, tinesOf, tokenizeNoteLine } from '../songs';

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

test('keysUsedOf lists distinct tines from lowest to highest pitch', () => {
  const song = searchSongs('aaj biraj mein')[0];
  assert.ok(song);
  assert.deepEqual(keysUsedOf(song), ['3', '4', '5', '6', '7', '1°']);
});

test('noteRuns joins neighboring notes and never changes the text', () => {
  assert.deepEqual(noteRuns('1 2° | 3 (x2)'), [
    { type: 'note', value: '1 2° ' },
    { type: 'bar', value: '| ' },
    { type: 'note', value: '3 ' },
    { type: 'repeat', value: '(x2)' },
  ]);
  for (const { text } of songs.flatMap((s) => s.lines)) {
    const joined = noteRuns(text).map((t) => t.value).join('');
    assert.equal(joined, tokenizeNoteLine(text).map((t) => t.value).join(''));
  }
});

const LOW = '\u0323';

test('a 21-key kalimba has its low tines around the middle', () => {
  assert.equal(tinesOf(21).join(' '), `2°° 7° 5° 3° 1° 6 4 2 7${LOW} 5${LOW} 4${LOW} 6${LOW} 1 3 5 7 2° 4° 6° 1°° 3°°`);
});

for (const keyCount of [17, 21] as const) {
  test(`lowerOf on ${keyCount} keys moves every note down by the same amount, or not at all`, () => {
    const semitones = (text: string, tuning: string[]) =>
      tokenizeNoteLine(text)
        .filter((t) => t.type === 'note')
        .map(({ value }) => {
          const change = tuning.find((t) => t.startsWith(`${value}:`));
          const bend = !change ? 0 : change.endsWith('♯') ? 1 : -1;
          const octave = value.includes(LOW) ? -1 : value.length - 1;
          return [0, 2, 4, 5, 7, 9, 11][Number(value[0]) - 1] + 12 * octave + bend;
        });
    const rest = (text: string) =>
      tokenizeNoteLine(text).filter((t) => t.type !== 'note').map((t) => t.value).join('');

    let count = 0;
    let octaves = 0;
    for (const song of songs) {
      const lower = lowerOf(song, keyCount);
      if (!lower) continue;
      count++;
      if (lower.octave) octaves++;
      assert.ok(keysUsedOf(lower.song).every((k) => tinesOf(keyCount).includes(k)), song.title);
      const drops = new Set<number>();
      song.lines.forEach((line, i) => {
        const moved = lower.song.lines[i];
        if (!line.notes) return assert.equal(moved, line);
        assert.equal(rest(moved.text), rest(line.text));
        const to = semitones(moved.text, lower.song.tuning);
        semitones(line.text, song.tuning).forEach((from, j) => drops.add(from - to[j]));
      });
      assert.equal(drops.size, 1, song.title);
      const [drop] = drops;
      assert.ok(lower.octave ? drop === 12 : drop > 0 && drop < 12, song.title);
      assert.equal(lower.song.tuning.length, song.tuning.length);
    }
    assert.ok(octaves > 0 && count > octaves); // both kinds were checked
  });
}
