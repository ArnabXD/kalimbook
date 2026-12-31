import assert from 'node:assert';
import { test } from 'node:test';
import { parseLibrary } from '../library';
import { FILE } from './fixture';

const read = (song: object) => parseLibrary(JSON.stringify({ name: 'L', songs: [{ ...FILE.songs[2], ...song }] })).songs[0];

test('fills in what a library may leave out, and drops unknown fields', () => {
  assert.deepEqual(read({ id: 7, extra: 1 }), {
    id: '7', title: 'High Steps', skipped: 0, tuning: [], lines: [{ text: '3 4 5 6 | 7 1° 7 6', notes: true }],
  });
});

const timed = (timing: object, line: object = {}) =>
  read({ timing: { bpm: 90, cycle: [3, 3], ...timing }, lines: [{ text: '1 × 2°', notes: true, ticks: [24, 8, 16], ...line }] });

test('keeps the timing of a song', () => {
  const song = timed({ extra: 1 });
  assert.deepEqual(song.timing, { bpm: 90, cycle: [3, 3], start: 0 });
  assert.deepEqual(song.lines[0].ticks, [24, 8, 16]);
});

test('refuses timing that does not match the notes', () => {
  assert.throws(() => timed({ bpm: 0 }), /"bpm"/);
  assert.throws(() => timed({ cycle: [] }), /"cycle"/);
  assert.throws(() => timed({ cycle: [2.5] }), /"cycle"/);
  assert.throws(() => timed({ start: 144 }), /"start"/);
  assert.throws(() => timed({}, { ticks: undefined }), /line 1 needs "ticks" with 3/);
  assert.throws(() => timed({}, { ticks: [24, 24] }), /with 3/);
  assert.throws(() => timed({}, { ticks: [24, 0, 24] }), /with 3/);
  assert.throws(() => timed({}, { ticks: [24, 24, 1e12] }), /at most 2400/);
  assert.throws(() => timed({ cycle: [1e12] }), /longer than 128/);
  assert.throws(() => timed({}, { text: '1 2 3 (x2)' }), /repeats/);
  assert.throws(() => timed({}, { text: '{1 2 3}×3' }), /repeats/);
});

test('says what is wrong with a file', () => {
  assert.throws(() => parseLibrary('<html>'), /invalid JSON/);
  assert.throws(() => parseLibrary('null'), /"name"/);
  assert.throws(() => parseLibrary('{"name":"L","songs":[null]}'), /Song 1: needs a "title"/);
  assert.throws(() => parseLibrary(JSON.stringify({ name: 'L', songs: [FILE.songs[0], FILE.songs[0]] })), /used twice/);
  assert.throws(() => read({ url: 'javascript:alert(1)' }), /High Steps\): "url"/);
  assert.throws(() => read({ tuning: ['4: F → G♯♯'] }), /"tuning"/);
  assert.throws(() => read({ lines: [{ text: 'only words' }] }), /at least one line/);
  assert.throws(() => read({ lines: [{ text: '1 4°° 2', notes: true }] }), /line 1: 4°° is not on/);
  assert.throws(() => read({ lines: [{ text: 'S R G', notes: true }] }), /no notes 1 to 7/);
  assert.throws(() => read({ lines: [{ text: '1 3̣ 2', notes: true }] }), /3̣ is not a tine/);
  // Only the app writes these, for chromatic kalimbas.
  assert.throws(() => read({ lines: [{ text: '1 4°♯', notes: true }] }), /write 4°♯ without the ♯/);
});

test('keeps the mark of a guessed tempo', () => {
  const lines = [{ text: '1', notes: true, ticks: [24] }];
  assert.equal(read({ lines, timing: { bpm: 90, bpmUnsure: true, cycle: [4] } }).timing?.bpmUnsure, true);
});

test('takes the low tines of a 21-key kalimba', () => {
  const song = read({ lines: [{ text: '4̣ 5̣ 1 2', notes: true }] });
  assert.deepEqual(song.lines[0].text, '4̣ 5̣ 1 2');
});
