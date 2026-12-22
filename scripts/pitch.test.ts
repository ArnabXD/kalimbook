// Run: bun scripts/pitch.test.ts
import assert from 'node:assert';
import { detectPitch, nearestNote } from '../src/pitch';
import { KALIMBA_TINES, tineFor } from '../src/songs';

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

// Silence and noise are not notes.
assert.equal(detectPitch(new Float32Array(SIZE), RATE), null);
for (let i = 0; i < 100; i++) {
  assert.equal(detectPitch(new Float32Array(SIZE).map(noise), RATE), null);
}

assert.deepEqual(nearestNote(440), { name: 'A', octave: 4, cents: 0 });
assert.deepEqual(nearestNote(261.626), { name: 'C', octave: 4, cents: 0 });
// Either side of the midpoint between A4 and A#4.
assert.deepEqual(nearestNote(440 * 2 ** (0.49 / 12)), { name: 'A', octave: 4, cents: 49 });
assert.deepEqual(nearestNote(440 * 2 ** (0.51 / 12)), { name: 'A♯', octave: 4, cents: -49 });

// C4 to E6 is every tine once, in pitch order; sharps and notes outside that have none.
const tines = [];
for (let midi = 53; midi <= 100; midi++) {
  const { name, octave } = nearestNote(440 * 2 ** ((midi - 69) / 12));
  const tine = tineFor(name, octave);
  if (tine) tines.push(tine);
}
assert.equal(tines.join(' '), '1 2 3 4 5 6 7 1° 2° 3° 4° 5° 6° 7° 1°° 2°° 3°°');
assert.equal(tines.length, KALIMBA_TINES.length);

console.log('ok');
