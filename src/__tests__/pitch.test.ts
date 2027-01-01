import assert from 'node:assert';
import { test } from 'node:test';
import { detectPitch, nearestNote, noteName, sayNote, trackNote } from '../pitch';
import { KALIMBA_TINES, pitchesOf } from '../songs';
import { kalimba } from './fixture';

const RATE = 16000;
const SIZE = 2048;

// Fixed seed, so a failure repeats.
let seed = 1;
const noise = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;

// A decaying tine: the note, an overtone that is not a whole multiple of it, and room noise.
const pluck = (freq: number, ratio: number, overtone: number) =>
  new Float32Array(SIZE).map((_, i) => {
    const t = i / RATE;
    const high = freq * ratio < RATE / 2 ? overtone : 0;
    return (
      0.2 * Math.exp(-3 * t) * Math.sin(2 * Math.PI * freq * t) +
      high * Math.exp(-12 * t) * Math.sin(2 * Math.PI * freq * ratio * t + 1) +
      0.05 * noise()
    );
  });

test('reads plucked notes within 3 cents', () => {
  // F3 to F#6, in and out of tune, stays within 3 cents.
  for (let midi = 53; midi <= 90; midi++) {
    for (const detune of [-40, -13, 0, 7, 33]) {
      for (const ratio of [5.4, 5.8, 6.3]) {
        for (const overtone of [0.08, 0.3]) {
          const freq = 440 * 2 ** ((midi - 69 + detune / 100) / 12);
          const found = detectPitch(pluck(freq, ratio, overtone), RATE);
          assert.ok(found, `no pitch at ${freq} Hz`);
          const cents = Math.abs(1200 * Math.log2(found / freq));
          assert.ok(cents < 3, `${freq} Hz read as ${found} Hz`);
        }
      }
    }
  }
});

test('hears the lowest and highest tines of a kalimba in another key', () => {
  // G♯2: low 3 is the longest tine, and tine 1 is E3. G7: 7°°♯, and tine 1 is G4.
  for (const midi of [44, 103]) {
    const tine = 440 * 2 ** ((midi - 69) / 12);
    for (const detune of [-40, 0, 40]) {
      const freq = tine * 2 ** (detune / 1200);
      const found = detectPitch(pluck(freq, 5.8, 0.08), RATE, tine, tine);
      assert.ok(found && Math.abs(1200 * Math.log2(found / freq)) < 3, `${freq} Hz read as ${found} Hz`);
    }
  }
});

test('ignores silence and noise', () => {
  // Silence and noise are not notes.
  assert.equal(detectPitch(new Float32Array(SIZE), RATE), null);
  for (let i = 0; i < 100; i++) {
    for (const tine of [104, 440, 3136]) {
      assert.equal(detectPitch(new Float32Array(SIZE).map(noise), RATE, tine, tine), null);
    }
  }
});

test('names the nearest note', () => {
  assert.deepEqual(nearestNote(440), { name: 'A', octave: 4, cents: 0 });
  assert.deepEqual(nearestNote(261.626), { name: 'C', octave: 4, cents: 0 });
  // Either side of the midpoint between A4 and A#4.
  assert.deepEqual(nearestNote(440 * 2 ** (0.49 / 12)), { name: 'A', octave: 4, cents: 49 });
  assert.deepEqual(nearestNote(440 * 2 ** (0.51 / 12)), { name: 'A♯', octave: 4, cents: -49 });
  assert.equal(noteName(-2), 'A♯');
  assert.equal(noteName(-2, true), 'B♭');
  assert.equal(nearestNote(466.164, true).name, 'B♭');
  assert.equal(sayNote('A♯ or B♭', 3), 'A sharp or B flat 3');
});

test('maps notes to tines', () => {
  // F3 to E6 is every tine of a 21-key kalimba once, in pitch order; sharps have none.
  const tines = [...pitchesOf(kalimba(21))].sort(([a], [b]) => a - b).map(([, tine]) => tine);
  assert.equal(tines.join(' '), '4\u0323 5\u0323 6\u0323 7\u0323 1 2 3 4 5 6 7 1° 2° 3° 4° 5° 6° 7° 1°° 2°° 3°°');
  assert.equal(tines.length, KALIMBA_TINES.length + 4);
});

test('holds each note steady as it fades', () => {
  // A real kalimba on an iOS mic, as "loudness/Hz" (- is no pitch): room noise, then two tines fading into it.
  const recording = `
  55/- 65/195.6 62/196.3 58/- 49/- 57/194.2 57/183.3
  289/- 459/196.4 285/197.3 256/196.9 205/197 168/196.8 98/170.5 64/164.6
  562/195.2 411/196.8 353/196.7 295/196.8 233/196.7 203/196.8 162/197.2 136/196.9 119/197.4 91/161.7 88/197.6 69/196.6 62/163.1 53/- 58/- 69/-
  306/195.6 295/197.5 254/197.3 226/197 178/196.7 143/196.6 135/196.6 121/196.1 87/197 146/196.7 105/- 72/198.3 57/- 45/-
  567/216.1 163/215.4 114/215.1 89/214.7 82/178.8 93/215.1 75/214.8 53/216.3 51/- 46/173.7 37/- 38/185.5 38/-
  271/- 251/214.9 127/215.1 99/215.5 75/215.7 63/215.2 59/194.7 68/194.9 57/194.3 48/- 53/-`;
  const track = trackNote();
  const shown = recording.trim().split(/\s+/).map((r) => {
    const [level, freq] = r.split('/');
    return track(freq === '-' ? null : Number(freq), Number(level) / 1e5);
  }).filter((f) => f !== null);
  assert.ok(shown.length > 25, `only ${shown.length} readings shown`);
  for (const f of shown) {
    assert.ok(Math.abs(f - 197) < 2 || Math.abs(f - 215) < 2, `jumped to ${f} Hz`);
  }
  assert.ok(shown.some((f) => f > 213), 'the second tine is followed');
});
