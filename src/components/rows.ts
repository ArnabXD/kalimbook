// Where the boxes of a timed line wrap, worked out from their sizes, so that the height of a line
// is right before its notes are drawn and only the rows near the screen need to be.

export const GAP = 4;

/** The room a line has in a block, from the screen's width: the page's padding and the block's. */
export const lineWidth = (screen: number) => screen - 2 * (16 + 13);

/** A note's box: as wide as the note is long, and wide enough for two octave marks. */
export const boxWidth = (length: number, size: number) => Math.max(size * 1.9, length * size * 5);
export const boxHeight = (size: number) => size * 1.9;

/** The index of the first box of each row, wrapped as flexWrap does. */
export function rowStarts(widths: number[], width: number): number[] {
  const starts: number[] = [];
  let used = 0;
  widths.forEach((w, i) => {
    if (i === 0 || used + GAP + w > width + 0.001) {
      starts.push(i);
      used = w;
    } else used += GAP + w;
  });
  return starts;
}

/** How wide the boxes from `start` up to `end` are on one row. */
export const rowWidth = (widths: number[], start: number, end: number) =>
  widths.slice(start, end).reduce((sum, w) => sum + w, 0) + GAP * Math.max(0, end - start - 1);

/** The rows that fall in a window, both measured from the top of the line: from `from`, up to `to`. */
export function rowSpan(rows: number, step: number, top: number, bottom: number) {
  const from = Math.min(rows, Math.max(0, Math.floor(top / step)));
  return { from, to: Math.min(rows, Math.max(from, Math.ceil(bottom / step))) };
}
