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
