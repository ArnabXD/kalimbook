import assert from 'node:assert';
import { test } from 'node:test';
import { placeOf, scaleOf, speedAt } from '../speed';

test('the slider goes from 25% to 200%, with the song\'s own speed in the middle', () => {
  assert.deepEqual([-1, 0, 0.5, 1, 2].map(speedAt), [25, 25, 100, 200, 200]);
  for (let speed = 25; speed <= 200; speed += 5) assert.equal(speedAt(placeOf(speed)), speed);
});

test('at least 2.5 seconds of notes fit on the screen', () => {
  for (const height of [150, 400]) {
    for (const ticks of [24, 72, 144]) assert.ok(height / scaleOf(height, ticks) / ticks >= 2.5);
  }
  assert.equal(scaleOf(400, 24), 3);
});
