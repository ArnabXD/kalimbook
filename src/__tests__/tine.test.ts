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
