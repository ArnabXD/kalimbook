import assert from 'node:assert';
import { test } from 'node:test';
import { LONGEST, type Song, countInOf, keysUsedOf, lineAt, lowerOf, noteRuns, parseTuning, searchSongs, searchTextOf, songFor, summaryFor, summaryOf, timelineOf, tinesOf, tokenizeNoteLine } from '../songs';
import { parseLibrary } from '../library';
import starter from '../starter.json';
import { kalimba, songs } from './fixture';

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

test('a kalimba in E names the notes to retune in E', () => {
  const song = { id: '1', title: 'T', skipped: 0, tuning: ['4: F → F♯', '7°: B → B♭'], lines: [{ text: '4 7°', notes: true }] } as Song;
  const inE = ['4: A → A♯', '7°: D♯ → D'];
  assert.deepEqual(songFor(song, kalimba(21, { tineOne: 4 })).tuning, inE);
  assert.deepEqual(songFor(song, kalimba(21, { tineOne: -8 })).tuning, inE);
  assert.deepEqual(summaryFor(summaryOf(song), kalimba(21, { tineOne: 4 })).tuning, inE);
  assert.deepEqual(parseTuning(inE).map((t) => t.semitones), [1, -1]);
  // The upper row still saves the retuning, and the numbers do not change with the key.
  assert.deepEqual(songFor(song, kalimba(42, { tineOne: 4 })), songFor(song, kalimba(42)));
  const plain = { ...song, tuning: [] };
  assert.equal(songFor(plain, kalimba(21, { tineOne: 4 })), plain);
});

test('a kalimba in F names the notes to retune with flats', () => {
  const song = { id: '1', title: 'T', skipped: 0, tuning: ['4: F → F♯', '7°: B → B♭'], lines: [{ text: '4 7°', notes: true }] } as Song;
  const inF = ['4: B♭ → B', '7°: E → E♭'];
  assert.deepEqual(songFor(song, kalimba(21, { tineOne: 5 })).tuning, inF);
  assert.deepEqual(songFor(song, kalimba(21, { tineOne: -7 })).tuning, inF);
  assert.deepEqual(parseTuning(inF).map((t) => t.semitones), [1, -1]);
});

test('a tuning says how far the tine moves', () => {
  const [half] = parseTuning(['4: F → F♯']);
  assert.equal(half.semitones, 1);
  assert.equal(half.direction, 'sharp');
  const [down] = parseTuning(['1: C → B♭']);
  assert.equal(down.semitones, -2);
  const [same] = parseTuning(['4: F → F♭']);
  assert.equal(same.semitones, -1);
  const [far] = parseTuning(['3: E → D♭']);
  assert.equal(far.semitones, -3);
  const [plain] = parseTuning(['2: D → F']);
  assert.equal(plain.semitones, 3);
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
  assert.equal(tinesOf(kalimba(21)).join(' '), `2°° 7° 5° 3° 1° 6 4 2 7${LOW} 5${LOW} 4${LOW} 6${LOW} 1 3 5 7 2° 4° 6° 1°° 3°°`);
});

test('a 17-key kalimba has 1 in the middle', () => {
  assert.equal(tinesOf(kalimba(17)).join(' '), '2°° 7° 5° 3° 1° 6 4 2 1 3 5 7 2° 4° 6° 1°° 3°°');
});

test('the longest tine decides the side of every other one', () => {
  // A 42-key LingTing, from a photo.
  const low3 = kalimba(42, { longest: `3${LOW}` });
  assert.equal(tinesOf(low3).join(' '), `1°° 6° 4° 2° 7 5 3 1 6${LOW} 4${LOW} 3${LOW} 5${LOW} 7${LOW} 2 4 6 1° 3° 5° 7° 2°°`);
  // It has no 3°°, so a song that needs it can be played lower.
  const song = { id: '1', title: 'T', skipped: 0, tuning: [], lines: [{ text: '3°° 1°', notes: true }] } as Song;
  assert.equal(lowerOf(song, low3)!.song.lines[0].text, '3° 1');
  // Every choice gives a full row with no tine twice.
  for (const keyCount of [17, 21] as const) {
    for (const longest of LONGEST) {
      const tines = tinesOf(kalimba(keyCount, { longest }));
      assert.equal(new Set(tines).size, keyCount);
      assert.equal(tines[Math.floor(keyCount / 2)], longest);
    }
  }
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
      const lower = lowerOf(song, kalimba(keyCount));
      if (!lower) continue;
      count++;
      if (lower.octave) octaves++;
      assert.ok(keysUsedOf(lower.song).every((k) => tinesOf(kalimba(keyCount)).includes(k)), song.title);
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

test('puts timed notes on a timeline, through a lowered song too', () => {
  const [song] = parseLibrary(JSON.stringify({
    name: 'L',
    songs: [{
      id: 1, title: 'T', timing: { bpm: 60, cycle: [3, 3], start: 120 },
      lines: [
        { text: 'La la' }, { text: '1° × 2°', notes: true, ticks: [24, 12, 12] },
        { text: '3°', notes: true, ticks: [48] },
      ],
    }],
  })).songs;
  const timeline = timelineOf(song)!;
  assert.deepEqual(timeline, {
    timing: { bpm: 60, cycle: [3, 3], start: 120 },
    notes: [
      { at: 120, ticks: 24, tine: '1°' },
      { at: 156, ticks: 12, tine: '2°' },
      { at: 168, ticks: 48, tine: '3°' },
    ],
    skips: [144],
    lines: [{ at: 120, end: 168, lyric: 'La la' }, { at: 168, end: 216, lyric: undefined }],
    cycleTicks: 144,
    end: 216,
  });
  assert.deepEqual([-24, 120, 167, 168, 999].map((at) => lineAt(timeline.lines, at)), [0, 0, 0, 1, 1]);
  assert.deepEqual([0, 1].map((line) => countInOf(timeline.lines, line, 144)), [-24, 72]);
  const lowered = timelineOf(lowerOf(song, kalimba(17))!.song)!;
  assert.deepEqual(lowered.notes.map((n) => [n.at, n.tine]), [[120, '1'], [156, '2'], [168, '3']]);
  assert.equal(timelineOf({ ...song, timing: undefined }), null);
  assert.equal(timelineOf({ ...song, lines: [{ text: '×', notes: true, ticks: [24] }] }), null);
});

test('every starter tune can be played along with', () => {
  for (const song of parseLibrary(JSON.stringify(starter)).songs) assert.ok(timelineOf(song), song.title);
});
