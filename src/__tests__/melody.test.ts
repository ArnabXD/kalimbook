import assert from 'node:assert';
import { test } from 'node:test';
import { parseLibrary } from '../library';
import { type Note, SAMPLE_RATE, type Track, clean, decodeSalience, f0Track, fold, melSpectrogram, toNotes, toPhrases, toSongTab } from '../melody';
import { tokenizeNoteLine } from '../songs';

test('the mel spectrogram matches the prototype', async () => {
  const audio = Float32Array.from({ length: 4000 }, (_, i) =>
    0.5 * Math.sin((2 * Math.PI * 440 * i) / SAMPLE_RATE) + 0.25 * Math.sin((2 * Math.PI * 1234.5 * i) / SAMPLE_RATE));
  const { data, frames } = await melSpectrogram(audio);
  assert.equal(frames, 32);
  // [band, frame, value] from the Python `Mel` on the same signal.
  for (const [band, frame, value] of [
    [0, 0, -0.84105], [0, 12, -9.08806], [12, 1, -0.78909], [24, 12, -2.00041], [25, 12, -3.6626], [26, 25, -0.08507],
    [55, 10, -10.79731], [56, 13, -11.47268], [80, 5, -11.51293], [127, 0, -5.00241], [127, 12, -11.51293], [100, 25, -6.16208],
  ]) assert.ok(Math.abs(data[band * frames + frame] - value) < 0.01, `[${band}, ${frame}] ${data[band * frames + frame]}`);
  assert.equal(data[26], 0); // padding
});

test('salience becomes Hz, or nothing when unsure', () => {
  const salience = new Float32Array(3 * 360);
  salience[100] = 0.9;
  salience[360 + 100] = salience[360 + 101] = 0.6;
  salience[720 + 100] = 0.3;
  const hz = (bin: number) => 10 * 2 ** ((20 * bin + 1997.3794084376191) / 1200);
  const { f0: [one, between, none], sure } = decodeSalience(salience, 3);
  assert.ok(Math.abs(one - hz(100)) < 1e-6 && Math.abs(between - hz(100.5)) < 1e-6);
  assert.equal(none, 0);
  assert.deepEqual(sure.map((x) => x.toFixed(1)), ['0.9', '0.6', '0.3']);
});

test('the model gets 30 s at a time, and the frames join up', async () => {
  const seen: number[] = [];
  const { f0, sure } = await f0Track(new Float32Array(31 * SAMPLE_RATE), async (_, frames) => {
    seen.push(frames);
    return new Float32Array(frames * 360);
  });
  assert.deepEqual(seen, [3008, 128]);
  assert.equal(f0.length, 3000 + 101);
  assert.equal(sure.length, f0.length);
});

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
/** [midi or 0 for silence, frames], sung with vibrato and `cents` off. */
const sing = (parts: number[][], cents = 0) =>
  parts.flatMap(([midi, length]) =>
    Array.from({ length }, (_, i) => (midi ? hz(midi + cents / 100 + 0.3 * Math.sin((2 * Math.PI * 5.5 * i) / 100)) : 0)));
const heard = (f0: number[], sure = 0.9): Track => ({ f0, sure: f0.map((hz) => (hz ? sure : 0)) });
const SCALE = [60, 62, 64, 65, 67, 69, 71, 72];
const pitches = (notes: Note[]) => notes.map((n) => n.midi);

test('a scale with vibrato gives its notes, in tune or not', () => {
  const parts = SCALE.map((m) => [m, 40]);
  for (const cents of [0, 15, -15]) assert.deepEqual(pitches(toNotes(heard(sing(parts, cents)))), SCALE, `${cents} cents`);
  assert.deepEqual(toNotes(heard(sing(parts)))[1], { start: 40, end: 80, midi: 62 });
  assert.deepEqual(toNotes(heard([0, 0, 0])), []);
});

test('blips join the note around them or go, and a long gap starts a line', () => {
  const f0 = sing([[60, 30], [0, 2], [60, 5], [0, 20], [67, 5], [0, 20], [62, 30], [0, 61], [64, 30], [0, 60], [65, 30]]);
  const notes = toNotes(heard(f0));
  assert.deepEqual(notes.map((n) => [n.start, n.end, n.midi]), [[0, 37, 60], [82, 112, 62], [173, 203, 64], [263, 293, 65]]);
  assert.deepEqual(toPhrases(notes, f0).map(pitches), [[60, 62], [64, 65]]);
});

const line = (...midis: number[]) => midis.map((midi, i) => ({ start: i * 50, end: i * 50 + 40, midi }));

test('cleaning keeps one major scale, folds leaps and drops stubs', () => {
  const out = clean([line(...SCALE, 61, 86, 62), line(60, 62)]);
  assert.deepEqual(out.map(pitches), [[...SCALE, 74, 74]]);
  // A harmonic minor: its G sharp goes, so no tine has to be retuned.
  const minor = clean([line(57, 59, 60, 62, 64, 65, 68, 69, 64, 60)]);
  assert.deepEqual(minor.map(pitches), [[57, 59, 60, 62, 64, 65, 69, 64, 60]]);
  assert.deepEqual(toSongTab(minor)!.tuning, []);
});

test('notes outside the range fold in by octaves', () => {
  assert.deepEqual(fold([line(48, 60, 88, 91)], 60).map(pitches), [[60, 60, 88, 79]]);
});

test('the tab fits 17 keys and has one time for each note', () => {
  // Three octaves: more than the keys hold.
  const tab = toSongTab([line(...SCALE), line(...SCALE.map((m) => m + 24), 48)])!;
  assert.equal(tab.skipped, 0);
  for (const l of tab.lines) assert.equal(tokenizeNoteLine(l.text).filter((t) => t.type === 'note').length, l.times!.length);
  assert.deepEqual(tab.lines[0].times!.slice(0, 3), [0, 0.5, 1]);
  assert.equal(tab.octavesUnsure, undefined);
  // A tune in D is written in C, two semitones down, and the tab says so.
  assert.equal(toSongTab([line(...SCALE.map((m) => m + 2))])!.shift, toSongTab([line(...SCALE)])!.shift - 2);
  parseLibrary(JSON.stringify({ name: 'L', songs: [{ ...tab, id: 'a', title: 'A' }] }));
});

test('a tune that needs too many retuned tines does not fit', () => {
  assert.equal(toSongTab([line(60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71)]), null);
});

test('a note starts where the slide into it starts', () => {
  // Two silent frames, a 6 frame slide from below, then the note.
  const notes = toNotes(heard([...sing([[0, 2], [60, 6]]), ...Array.from({ length: 40 }, () => hz(64))]));
  assert.deepEqual(notes, [{ start: 2, end: 48, midi: 64 }]);
});

test('a dip between two syllables plays the note again, and adds no other', () => {
  const twice = toNotes(heard(sing([[60, 40], [58, 7], [60, 40]])));
  assert.deepEqual(twice, [{ start: 0, end: 47, midi: 60 }, { start: 47, end: 87, midi: 60 }]);
  // A small dip counts only once the note has been held.
  assert.equal(toNotes(heard(sing([[60, 40], [59.1, 4], [60, 40]]))).length, 2);
  assert.equal(toNotes(heard(sing([[60, 18], [59.1, 4], [60, 20]]))).length, 1);
  // Vibrato, and a dip too close to the start of the note.
  assert.equal(toNotes(heard(sing([[60, 80]]))).length, 1);
  assert.equal(toNotes(heard(sing([[60, 6], [58, 4], [60, 40]]))).length, 1);
});

test('notes too quick to play are left out', () => {
  // Long enough to be notes, but 0.12 s apart.
  const run = toNotes(heard(sing([[60, 40], [64, 12], [67, 12], [72, 40]])));
  run.slice(1).forEach((n, i) => assert.ok(n.start - run[i].start >= 15));
  assert.deepEqual([run[0].midi, run[run.length - 1].midi], [60, 72]);
});

test('a note the model is unsure of is left out', () => {
  const sure = heard(sing([[60, 40], [0, 20]]));
  const unsure = heard(sing([[67, 40]]), 0.5);
  const both = { f0: [...sure.f0, ...unsure.f0], sure: [...sure.sure, ...unsure.sure] };
  assert.deepEqual(pitches(toNotes(both)), [60]);
});
