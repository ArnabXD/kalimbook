import assert from "node:assert";
import { test } from "node:test";
import { boxWidth, rowSpan, rowStarts, rowWidth } from "../components/rows";

test("boxes wrap when the next one and its gap do not fit", () => {
  assert.deepStrictEqual(rowStarts([30, 30, 30], 98), [0]);
  assert.deepStrictEqual(rowStarts([30, 30, 30], 97), [0, 2]);
  // Wider than the row: alone on it.
  assert.deepStrictEqual(rowStarts([200, 30], 100), [0, 1]);
  assert.deepStrictEqual(rowStarts([], 100), []);
});

test("a short note still has room for its marks", () => {
  assert.deepStrictEqual(boxWidth(0.1, 20), 38);
  assert.deepStrictEqual(boxWidth(1, 20), 100);
});

test("only the rows in the window", () => {
  assert.deepStrictEqual(rowSpan(20, 40, -100, 200), { from: 0, to: 5 });
  assert.deepStrictEqual(rowSpan(20, 40, 400, 600), { from: 10, to: 15 });
  assert.deepStrictEqual(rowSpan(20, 40, 900, 1500), { from: 20, to: 20 });
  assert.deepStrictEqual(rowSpan(20, 40, -900, -500), { from: 0, to: 0 });
});

test("a row's bar is as wide as its boxes and the gaps between them", () => {
  assert.deepStrictEqual(rowWidth([30, 40, 50], 0, 2), 74);
  assert.deepStrictEqual(rowWidth([30, 40, 50], 2, 3), 50);
  assert.deepStrictEqual(rowWidth([], 0, 0), 0);
});
