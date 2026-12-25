import assert from 'node:assert';
import { test } from 'node:test';
import { room, tine } from '../tine';

test('a tine starts and ends silent, stays in range, and low notes ring longer', () => {
  const high = tine(1047, 24000);
  const low = tine(262, 24000);
  for (const sound of [high, low]) {
    assert.equal(sound[0], 0);
    assert.ok(Math.abs(sound[sound.length - 1]) < 0.01);
    assert.ok(sound.every((x) => Math.abs(x) <= 1.5));
    // Loud at the pluck.
    assert.ok(Math.max(...sound.subarray(0, 2400)) > 0.5);
  }
  assert.ok(low.length > high.length);
});

test('the room starts after a gap, fades out, and has a fixed loudness', () => {
  const echoes = room(24000);
  assert.equal(echoes[100], 0);
  const energy = (from: number, to: number) => echoes.subarray(from, to).reduce((sum, x) => sum + x * x, 0);
  assert.ok(Math.abs(energy(0, echoes.length) - 1) < 1e-3);
  assert.ok(energy(0, 12000) > 5 * energy(12000, echoes.length));
});

/** `tine` as it was first written, with a sine and an exponential for every sample. */
function plain(hz: number, rate: number): Float32Array {
  const ring = Math.max(0.35, Math.min(2.4, 1.15 * (440 / hz) ** 0.55));
  const out = new Float32Array(Math.round(Math.min(2.5, ring * 3) * rate));
  for (const [ratio, level, decay] of [[1, 1, 1], [2, 0.09, 0.45], [3.01, 0.03, 0.25], [5.42, 0.16, 0.13], [9.1, 0.035, 0.05], [14.8, 0.03, 0.028]]) {
    const f = hz * ratio;
    if (f > rate * 0.45) continue;
    const phase = Math.random() * 0.3;
    const n = Math.min(out.length, Math.round(7 * ring * decay * rate));
    for (let i = 0; i < n; i++) out[i] += level * Math.exp(-i / rate / (ring * decay)) * Math.sin((2 * Math.PI * f * i) / rate + phase);
  }
  const beat = Math.random() * 6;
  const rise = Math.round(0.0012 * rate);
  const fade = Math.round(0.05 * rate);
  let nail = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    out[i] *= 1 + 0.05 * Math.sin(2 * Math.PI * 4.6 * t + beat) * Math.exp(-t / 1.5);
    if (t < 0.2) {
      nail += ((Math.random() * 2 - 1) * Math.exp(-t / 0.0022) - nail) / 3;
      out[i] += 0.25 * nail + 0.13 * Math.exp(-t / 0.022) * Math.sin(2 * Math.PI * 185 * t);
    }
    if (i < rise) out[i] *= i / rise;
    if (i >= out.length - fade) out[i] *= (out.length - i) / fade;
  }
  return out;
}

test('the sound is the same as worked out sample by sample', () => {
  const random = Math.random;
  const fixed = () => {
    let seed = 1;
    Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  };
  try {
    for (const hz of [130.81, 262, 440, 1047, 2637, 4186]) {
      fixed();
      const old = plain(hz, 24000);
      fixed();
      const now = tine(hz, 24000);
      assert.equal(now.length, old.length);
      assert.ok(old.every((x, i) => Math.abs(x - now[i]) < 1e-5), `${hz}`);
    }
  } finally {
    Math.random = random;
  }
});
