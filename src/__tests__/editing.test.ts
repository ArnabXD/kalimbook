import assert from 'node:assert';
import { test } from 'node:test';
import { addLine, addNote, creditOf, lyricRow, nudge, withCredit, chipsOf, ownId, ownLibrary, putNote, removeChip, skippedIn, splitLine, withLyric, withoutBlock } from '../editing';
import { songs } from './fixture';

const [twinkle, ode] = songs;

const timed = [
  { text: '1 2 3', notes: true as const, times: [1, 2, 3] },
  { text: '{6°}×3 | 5 ×', notes: true as const, suspect: true as const },
  { text: '4 5', notes: true as const, times: [5, 6] },
];

test('chips are the things to tap, without the spaces', () => {
  assert.deepEqual(chipsOf(timed[1].text).map((c) => c.value), ['{', '6°', '}', '×3', '|', '5', '×']);
});

test('a note changes pitch and keeps its time, and a × becomes a note', () => {
  assert.deepEqual(putNote(timed, 0, 1, '7°'), [{ text: '1 7° 3', notes: true, times: [1, 2, 3] }]);
  assert.deepEqual(putNote(timed, 1, 6, '2'), [{ text: '{6°}×3 | 5 2', notes: true }]);
  assert.deepEqual(putNote(timed, 1, 4, '2'), [timed[1]]);
});

test('a new note sounds halfway to the next one, also across lines', () => {
  assert.deepEqual(addNote(timed, 0, 0), [{ text: '1 1 2 3', notes: true, times: [1, 1.5, 2, 3] }]);
  assert.deepEqual(addNote(timed, 0, 2), [{ text: '1 2 3 3', notes: true, times: [1, 2, 3, 4] }]);
  assert.deepEqual(addNote(timed, 2, 1), [{ text: '4 5 5', notes: true, times: [5, 6, 6.5] }]);
});

test('a tapped tine goes in after the chosen note, and a note moves in time between its neighbours', () => {
  assert.deepEqual(addNote(timed, 0, 0, '5°'), [{ text: '1 5° 2 3', notes: true, times: [1, 1.5, 2, 3] }]);
  assert.deepEqual(nudge(timed, 0, 1, 0.05)[0].times, [1, 2.05, 3]);
  assert.deepEqual(nudge(timed, 0, 1, -5)[0].times, [1, 1, 3]);
  assert.deepEqual(nudge(timed, 0, 2, 9)[0].times, [1, 2, 5]); // the next line starts at 5
  assert.deepEqual(nudge(timed, 1, 1, 1), [timed[1]]); // no times
});

test('a removed note takes its time along, and an emptied line goes', () => {
  assert.deepEqual(removeChip(timed, 0, 1), [{ text: '1 3', notes: true, times: [1, 3] }]);
  assert.deepEqual(removeChip(timed, 1, 3), [{ text: '{6°} | 5 ×', notes: true }]);
  assert.deepEqual(removeChip([{ text: '| 1', notes: true }], 0, 1), []);
  assert.deepEqual(removeChip(timed, 1, 2), [timed[1]]); // the } that makes ×3 a repeat
});

test('a line splits at a note, with its times', () => {
  assert.deepEqual(splitLine(timed, 0, 2), [
    { text: '1 2', notes: true, times: [1, 2] },
    { text: '3', notes: true, times: [3] },
  ]);
  assert.deepEqual(splitLine(timed, 0, 0), [timed[0]]);
  assert.deepEqual(addLine(timed, 0), [timed[0], { text: '3', notes: true, times: [4] }]);
});

test('edited lines still make a library, and × are counted', () => {
  const lines = [...putNote(timed, 1, 6, '2'), ...addNote(timed, 0, 0), ...splitLine(timed, 2, 1)];
  assert.equal(ownLibrary([], { ...twinkle, lines }).songs[0].lines.length, 4);
  assert.deepEqual([{ text: 'la' }, timed[0], { text: 'CHORUS:' }, timed[2]].map((_, i, all) => lyricRow(all, i)), [-1, 0, -1, -1]);
  assert.equal(lyricRow([{ text: 'Singer:' }, { text: 'Lata' }, timed[0]], 2), -1);
  const sung = [{ text: 'la' }, timed[0], timed[2]];
  assert.deepEqual(withLyric(sung, 1, 'oh'), { lines: [{ text: 'oh' }, timed[0], timed[2]], row: 1 });
  assert.deepEqual(withLyric(sung, 2, 'oh'), { lines: [sung[0], timed[0], { text: 'oh' }, timed[2]], row: 3 });
  assert.deepEqual(withoutBlock(sung, 1), [timed[2]]);
  assert.equal(skippedIn(timed), 1);
  assert.equal(skippedIn(lines), 0);
});

test('saving replaces the song with that id, or adds it', () => {
  const one = ownLibrary([], twinkle);
  const two = ownLibrary(one.songs, ode);
  assert.deepEqual(ownLibrary(two.songs, { ...twinkle, title: 'New' }).songs.map((s) => s.title), ['New', 'Ode']);
});

test('a copy does not take an id that My songs already has', () => {
  const sources = ['file:A', 'file:My songs'];
  const taken = (id: string) => id === '1' || id === '1-2';
  assert.equal(ownId('file:A#1', sources, 'file:My songs', taken), '1-3');
  assert.equal(ownId('file:A#x#y', sources, 'file:My songs', taken), 'x#y');
  assert.equal(ownId('file:My songs#1', sources, 'file:My songs', taken), '1');
});

test('credits are set, changed and taken out above the first block', () => {
  const song = [{ text: 'la' }, { text: '1 2 3', notes: true as const }];
  const sung = withCredit(song, 'Singer', 'Lata ');
  assert.deepEqual(sung, [{ text: 'Singer:' }, { text: 'Lata ' }, ...song]);
  assert.equal(creditOf(sung, 'Singer'), 'Lata ');
  assert.equal(creditOf(sung, 'Movie'), '');
  const film = withCredit([{ text: 'Film' }, { text: 'Old' }, ...sung], 'Movie', 'New');
  assert.deepEqual(film.slice(0, 2), [{ text: 'Movie:' }, { text: 'New' }]);
  assert.deepEqual(withCredit(sung, 'Singer', ''), song);
  // The words of the first block are still its words, not a credit.
  assert.equal(lyricRow(sung, 3), 2);
});
