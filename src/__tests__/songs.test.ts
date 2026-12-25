import assert from 'node:assert';
import { test } from 'node:test';
import { type Song, keysUsedOf, lowerOf, noteRuns, parseSongBlocks, plucksOf, searchSongs, searchTextOf, spokenLine, spokenToken, summaryOf, tinesOf, tokenizeNoteLine } from '../songs';
import { songs } from './fixture';

const search = (list: Song[], query: string) =>
  searchSongs(list.map(summaryOf), query, (phrase) => new Set(list.filter((s) => searchTextOf(s).includes(phrase)).map((s) => s.id)));
const titles = (query: string) => search(songs, query).map((s) => s.title);
const TWINKLE = 'Twinkle Star (Night Album)';

test('title words match in any order, without the punctuation', () => {
  assert.deepEqual(titles('twinkle star night'), [TWINKLE]);
  assert.deepEqual(titles('Night Album  twinkle'), [TWINKLE]);
});

test('title matches come before lyric matches', () => {
  // The lyric match is moved to the front of the library.
  const found = search([...songs].reverse(), 'twinkle star');
  assert.deepEqual(found.map((s) => s.title), [TWINKLE, 'Ode']);
});

test('lyrics and credits match on the exact phrase only', () => {
  assert.deepEqual(titles('star up'), [TWINKLE]);
  assert.deepEqual(titles('up star'), []);
  assert.deepEqual(titles('nobody known'), [TWINKLE]);
});

test('keysUsedOf lists distinct tines from lowest to highest pitch', () => {
  assert.deepEqual(keysUsedOf(songs[2]), ['3', '4', '5', '6', '7', '1°']);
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

test('timed lines become plucks, with retuned pitches and long silences cut', () => {
  const blocks = [
    { type: 'text' as const, text: 'words' },
    { type: 'phrase' as const, line: 1, notes: '1 6 | 4°', times: [10, 10.5, 30] },
    { type: 'phrase' as const, line: 2, notes: '1 2' },
    { type: 'phrase' as const, line: 3, notes: '1°', times: [31] },
  ];
  const plucks = plucksOf(blocks, ['4°: F → F♯'], true);
  assert.deepEqual(plucks.map((p) => [p.at, p.block, p.note]), [[0, 1, 0], [0.5, 1, 1], [2.5, 1, 2], [3.5, 3, 0]]);
  assert.deepEqual(plucks.map((p) => p.length), [0.5, 1.5, 1, 1]);
  assert.deepEqual(plucks.map((p) => Math.round(p.hz)), [262, 440, 740, 523]);
  // With the recording, the times stay as they are in it.
  assert.deepEqual(plucksOf(blocks, [], false).map((p) => p.at), [10, 10.5, 30, 31]);
  assert.equal(Math.round(plucksOf(blocks, [], false, -2)[0].hz), 294); // D, two semitones up
});

test('an empty notes line still makes a block', () => {
  const lines = [{ text: 'words' }, { text: '', notes: true as const, times: [] }, { text: '' }];
  const { blocks } = parseSongBlocks({ ...songs[0], lines });
  assert.deepEqual(blocks, [{ type: 'phrase', line: 1, lyric: 'words', notes: '', suspect: undefined, times: [] }]);
  assert.deepEqual(plucksOf(blocks, [], true), []);
});

test('notes and marks are spoken in words', () => {
  assert.deepEqual(tokenizeNoteLine('{1°}×3|×2°°4\u0323…').map(spokenToken), [
    'opening bracket',
    '1, one octave up',
    'closing bracket',
    'Repeat 3 times',
    'Bar',
    'Unplayable note',
    '2, two octaves up',
    '4, one octave down',
    'Hold or slide',
  ]);
});

test('a line is read aloud with short octave words', () => {
  assert.equal(spokenLine('1° 2°° 5\u0323 3 |'), '1 high, 2 very high, 5 low, 3, Bar');
});
