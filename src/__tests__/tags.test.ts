import assert from 'node:assert/strict';
import { test } from 'node:test';

import { titleIn } from '../tags';

const bytes = (...parts: (string | number[])[]) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)))
    .buffer;

test('reads the title of an MP3, however it is written', () => {
  const utf8 = [3, ...new TextEncoder().encode('গান')];
  // A frame before it, to step over.
  const v3 = bytes('ID3', [3, 0, 0, 0, 0, 0, 40], 'TPE1', [0, 0, 0, 3, 0, 0], [0], 'Me', 'TIT2', [0, 0, 0, 10, 0, 0], utf8, [0, 0, 0]);
  assert.equal(titleIn(v3), 'গান');
  const utf16 = [1, 0xff, 0xfe, 0x48, 0, 0x69, 0];
  assert.equal(titleIn(bytes('ID3', [4, 0, 0, 0, 0, 0, 17], 'TIT2', [0, 0, 0, 7, 0, 0], utf16)), 'Hi');
  assert.equal(titleIn(bytes('ID3', [2, 0, 0, 0, 0, 0, 10], 'TT2', [0, 0, 4], [0], 'Old')), 'Old');
});

test('reads the title of an M4A, and gives nothing for a file without one', () => {
  const m4a = bytes([0, 0, 0, 16], 'ftypM4A ', [0, 0, 0, 0, 0xa9, 1, 2], [0, 0, 0, 28, 0xa9], 'nam', [0, 0, 0, 20], 'data', [0, 0, 0, 1, 0, 0, 0, 0], 'Tune', [9, 9]);
  assert.equal(titleIn(m4a), 'Tune');
  assert.equal(titleIn(bytes('RIFF', [0, 0, 0, 0], 'WAVE')), '');
  assert.equal(titleIn(new ArrayBuffer(0)), '');
});
