import assert from 'node:assert';
import { test } from 'node:test';
import { parseLibrary } from '../library';
import { tokenizeNoteLine } from '../songs';
import { FILE } from './fixture';

const read = (song: object) => parseLibrary(JSON.stringify({ name: 'L', songs: [{ ...FILE.songs[2], ...song }] })).songs[0];

test('fills in what a library may leave out, and drops unknown fields', () => {
  assert.deepEqual(read({ id: 7, extra: 1 }), {
    id: '7', title: 'High Steps', skipped: 0, tuning: [], lines: [{ text: '3 4 5 6 | 7 1° 7 6', notes: true }],
  });
});

test('says what is wrong with a file', () => {
  assert.throws(() => parseLibrary('<html>'), /invalid JSON/);
  assert.throws(() => parseLibrary('null'), /"name"/);
  assert.throws(() => parseLibrary('{"name":"L","songs":[null]}'), /Song 1: needs a "title"/);
  assert.throws(() => parseLibrary(JSON.stringify({ name: 'L', songs: [FILE.songs[0], FILE.songs[0]] })), /used twice/);
  assert.throws(() => read({ url: 'javascript:alert(1)' }), /High Steps\): "url"/);
  assert.throws(() => read({ tuning: ['4: F → G'] }), /"tuning"/);
  assert.throws(() => read({ lines: [{ text: 'only words' }] }), /at least one line/);
  assert.throws(() => read({ lines: [{ text: '1 4°° 2', notes: true }] }), /line 1: 4°° is not on/);
  assert.throws(() => read({ lines: [{ text: 'S R G', notes: true }] }), /no notes 1 to 7/);
});

test('keeps note times, one for each note as the app counts them', () => {
  const text = '1 2° {3}×3 | × x2 4 (x2)';
  const notes = tokenizeNoteLine(text).filter((t) => t.type === 'note').length;
  const lines = (times: unknown) => ({ lines: [{ text, notes: true, times }] });
  const times = [0, 1.5, 1.5, 9];
  assert.equal(notes, times.length);
  assert.deepEqual(read(lines(times)).lines[0].times, times);
  for (const bad of [[0, 1, 2], [0, 1, 2, 3, 4], [0, 2, 1, 3], [-1, 0, 1, 2], [0, 1, 2, '3'], 'now', null]) {
    assert.throws(() => read(lines(bad)), /line 1: "times"/, JSON.stringify(bad));
  }
});
