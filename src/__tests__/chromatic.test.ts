import assert from 'node:assert';
import { test } from 'node:test';
import { parseLibrary } from '../library';
import { type KeyCount, type Song, keysUsedOf, lowerOf, noteRuns, parseTuning, semitone, songFor, summaryFor, summaryOf, timelineOf, tinesOf, tokenizeNoteLine } from '../songs';
import starter from '../starter.json';
import { kalimba, songs as fixture } from './fixture';

const LOW = '\u0323';
const song = (notes: string, tuning: string[]): Song =>
  parseLibrary(JSON.stringify({ name: 'L', songs: [{ id: 1, title: 'T', tuning, lines: [{ text: notes, notes: true }] }] })).songs[0];
const played = (notes: string, tuning: string[], keyCount: KeyCount) => {
  const s = songFor(song(notes, tuning), kalimba(keyCount));
  return [s.lines[0].text, s.tuning];
};
const pitches = (s: Song) => {
  const bends = new Map(parseTuning(s.tuning).map((t) => [t.label, t.semitones]));
  return s.lines.flatMap((l) =>
    l.notes ? tokenizeNoteLine(l.text).filter((t) => t.type === 'note').map((t) => semitone(t.value) + (bends.get(t.value) ?? 0)) : [],
  );
};

test('a sharp moves to the upper row, a flat to its neighbour\'s sharp', () => {
  assert.deepEqual(played('4 4° 3 | ×', ['4: F → F♯', '3: E → E♭'], 34), ['4♯ 4° 2♯ | ×', []]);
  assert.deepEqual(played(`4${LOW}`, [`4${LOW}: F → F♯`], 42), [`4${LOW}♯`, []]);
  // A change onto a natural is that natural tine, not the upper one above 3.
  assert.deepEqual(played('3', ['3: E → F'], 34), ['4', []]);
});

test('every note moves once, from its own label', () => {
  assert.deepEqual(played('3 2', ['3: E → E♭', '2: D → D♯'], 34), ['2♯ 2♯', []]);
  assert.deepEqual(played('1 2', ['1: C → D', '2: D → E'], 34), ['2 3', []]);
});

test('a pitch the kalimba lacks stays as retuning', () => {
  assert.deepEqual(played('1 4', ['1: C → B', '4: F → F♯'], 34), ['1 4♯', ['1: C → B']]);
  assert.deepEqual(played('1', ['1: C → B'], 42), [`7${LOW}`, []]);
  // 2 would become 1, which is retuned to B, so 2 is retuned too, and so is 3 that would become 2.
  const tuning = ['1: C → B', '2: D → C', '3: E → D'];
  assert.deepEqual(played('1 2 3', tuning, 34), ['1 2 3', tuning]);
  // An upper tine is free of the tine under it.
  assert.deepEqual(played('1 2', ['1: C → B', '2: D → C♯'], 34), ['1 1♯', ['1: C → B']]);
});

test('17 and 21 keys, and songs in C, keep the same song', () => {
  const tuned = song('4', ['4: F → F♯']);
  assert.equal(songFor(tuned, kalimba(17)), tuned);
  assert.equal(songFor(tuned, kalimba(21)), tuned);
  const plain = song('4', []);
  assert.equal(songFor(plain, kalimba(42)), plain);
});

test('no song sounds different on a chromatic kalimba', () => {
  for (const s of [...fixture, ...parseLibrary(JSON.stringify(starter)).songs]) {
    for (const keyCount of [34, 42] as const) {
      const on = songFor(s, kalimba(keyCount));
      assert.deepEqual(pitches(on), pitches(s), s.title);
      const summary = summaryFor(summaryOf(s), kalimba(keyCount));
      assert.deepEqual([summary.tuning, summary.keys], [on.tuning, keysUsedOf(on)], s.title);
    }
  }
});

test('lowering comes first, so it never makes sharps out of naturals', () => {
  const s = song('1° 3° 5°', []);
  assert.equal(songFor(lowerOf(s, kalimba(34))!.song, kalimba(34)).lines[0].text, '1 3 5');
});

test('lowering never adds retuning on a chromatic kalimba', () => {
  // Down an octave, 1° to B would be 1 to B, which 34 keys lack.
  const s = song('1° 2°', ['1°: C → B']);
  assert.equal(lowerOf(s, kalimba(34)), null);
  assert.ok(lowerOf(s, kalimba(17)));
});

test('sharps are notes on the timeline and in the tab', () => {
  const s: Song = {
    ...song('1', []),
    timing: { bpm: 60, cycle: [4], start: 0 },
    lines: [{ text: '4°♯ 1 | 4♯', notes: true, ticks: [24, 24, 24] }],
  };
  assert.deepEqual(timelineOf(s)!.notes.map((n) => n.tine), ['4°♯', '1', '4♯']);
  assert.deepEqual(noteRuns(s.lines[0].text).map((t) => t.value), ['4°♯ 1 ', '| ', '4♯']);
  assert.deepEqual(keysUsedOf(s), ['1', '4♯', '4°♯']);
  assert.deepEqual(tinesOf(kalimba(34)), tinesOf(kalimba(17)));
  assert.deepEqual(tinesOf(kalimba(42)), tinesOf(kalimba(21)));
});
