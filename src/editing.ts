import { appId } from "./database";
import {
  type Line,
  type LibraryFile,
  type Song,
  parseLibrary,
} from "./library";
import {
  type NoteToken,
  type NoteTokenType,
  isHeading,
  parseSong,
  tokenizeNoteLine,
} from "./songs";

export const OWN_NAME = "My songs";

/** One thing to tap in a notes line: a note, or a mark such as a bar or a repeat. */
export type Chip = { type: NoteTokenType; value: string; at: number };
export const chipsOf = (text: string): Chip[] =>
  tokenizeNoteLine(text).flatMap((t, at) =>
    t.value.trim() ? [{ type: t.type, value: t.value.trim(), at }] : [],
  );

const playable = (tokens: NoteToken[]) =>
  tokens.some((t) => t.type === "note" || t.type === "skip");
const notesIn = (tokens: NoteToken[]) =>
  tokens.filter((t) => t.type === "note").length;
const lineOf = (tokens: NoteToken[], times: number[] | undefined): Line => ({
  text: tokens
    .map((t) => t.value)
    .join("")
    .replace(/\s{2,}/g, " ")
    .trim(),
  notes: true,
  ...(times && { times }),
});

const spliced = (
  times: number[],
  at: number,
  remove: number,
  ...add: number[]
) => [...times.slice(0, at), ...add, ...times.slice(at + remove)];

/** The start times next to notes `from` to `to` of line `row`: the one before, and the one after if any. */
function around(lines: Line[], row: number, from: number, to: number): [number, number | undefined] {
  const times = lines[row].times ?? [];
  const before = [...lines.slice(0, row).flatMap((l) => l.times ?? []), ...times.slice(0, from)];
  const after = [...times.slice(to), ...lines.slice(row + 1).flatMap((l) => l.times ?? [])];
  return [before[before.length - 1] ?? 0, after[0]];
}
const hundredth = (seconds: number) => Math.round(seconds * 100) / 100;

/** A start time for a new note `n` of line `row`: halfway between the notes around it. */
function timeFor(lines: Line[], row: number, n: number): number {
  const [prev, next] = around(lines, row, n, n);
  return hundredth(next === undefined ? prev + 0.5 : (prev + next) / 2);
}

// Each edit below gives the lines to put in place of line `row`. `chip` counts `chipsOf`.

/** The chip in its line: the tokens, where it is in them, and how many notes come before it. */
function locate(line: Line, chip: number) {
  const tokens = tokenizeNoteLine(line.text);
  const found = chipsOf(line.text)[chip];
  return { tokens, ...found, n: notesIn(tokens.slice(0, found.at)) };
}

/** Makes the chip this note. A × becomes a note. */
export function putNote(
  lines: Line[],
  row: number,
  chip: number,
  value: string,
): Line[] {
  const line = lines[row];
  const { tokens, at, type, n } = locate(line, chip);
  if (type !== "note" && type !== "skip") return [line];
  tokens[at] = { type: "note", value };
  const times =
    line.times && type === "skip"
      ? spliced(line.times, n, 0, timeFor(lines, row, n))
      : line.times;
  return [lineOf(tokens, times)];
}

/** Adds a note after the chip: `value`, or the same note again. */
export function addNote(lines: Line[], row: number, chip: number, value?: string): Line[] {
  const line = lines[row];
  const { tokens, at, type, value: same, n } = locate(line, chip);
  const after = type === "note" ? n + 1 : n;
  const space: NoteToken = { type: "other", value: " " };
  const note = value ?? (type === "note" ? same : "1");
  tokens.splice(at + 1, 0, space, { type: "note", value: note }, space);
  return [
    lineOf(tokens, line.times && spliced(line.times, after, 0, timeFor(lines, row, after))),
  ];
}

/** Moves a note `by` seconds, never past the notes before and after it. */
export function nudge(lines: Line[], row: number, chip: number, by: number): Line[] {
  const line = lines[row];
  const { type, n } = locate(line, chip);
  if (type !== "note" || !line.times) return [line];
  const [prev, next] = around(lines, row, n, n + 1);
  const time = hundredth(Math.max(prev, Math.min(next ?? Infinity, line.times[n] + by)));
  return [{ ...line, times: spliced(line.times, n, 1, time) }];
}

/** Takes the chip out. A line left with nothing to play goes too. A chip the line needs stays. */
export function removeChip(lines: Line[], row: number, chip: number): Line[] {
  const line = lines[row];
  const { tokens, at, type, n } = locate(line, chip);
  const notes = notesIn(tokens) - (type === "note" ? 1 : 0);
  tokens[at] = { type: "other", value: " " };
  if (!playable(tokens)) return [];
  const left = lineOf(
    tokens,
    type === "note" ? line.times && spliced(line.times, n, 1) : line.times,
  );
  // A bracket holds up the repeat after it: without it "×3" would read as a note 3.
  return notesIn(tokenizeNoteLine(left.text)) === notes ? [left] : [line];
}

/** Two lines, the second starting at the chip. One line if either half would have nothing to play. */
export function splitLine(lines: Line[], row: number, chip: number): Line[] {
  const line = lines[row];
  const { tokens, at, n } = locate(line, chip);
  const halves = [tokens.slice(0, at), tokens.slice(at)];
  if (!halves.every(playable)) return [line];
  return [
    lineOf(halves[0], line.times?.slice(0, n)),
    lineOf(halves[1], line.times?.slice(n)),
  ];
}

/** The line, and a new line after it that starts with its last note again. */
export function addLine(lines: Line[], row: number): Line[] {
  const last = chipsOf(lines[row].text).length - 1;
  const longer = addNote(lines, row, last);
  return splitLine(
    [...lines.slice(0, row), ...longer, ...lines.slice(row + 1)],
    row,
    last + 1,
  );
}

/** Where the words sung over notes line `row` are, or -1: the song page shows the line before as them. */
export function lyricRow(lines: Line[], row: number): number {
  const before = lines[row - 1];
  // Not a credit at the top of the song, such as a singer's name.
  const body = lines.length - parseSong({ lines }).body.length;
  return row > body && !before.notes && !isHeading(before.text) ? row - 1 : -1;
}

/** The lines with these words over notes line `row`, and where that line is now. */
export function withLyric(
  lines: Line[],
  row: number,
  text: string,
): { lines: Line[]; row: number } {
  const at = lyricRow(lines, row);
  if (at >= 0)
    return { lines: lines.map((l, i) => (i === at ? { text } : l)), row };
  return {
    lines: [...lines.slice(0, row), { text }, ...lines.slice(row)],
    row: row + 1,
  };
}

/** The lines without notes line `row` and its words. */
export const withoutBlock = (lines: Line[], row: number): Line[] =>
  lines.filter((_, i) => i !== row && i !== lyricRow(lines, row));

/** The credits a song can carry. The song page reads them from the lines above the first block. */
export const CREDITS = ["Movie", "Singer", "Music", "Lyrics"] as const;
const named = (credit: string) =>
  ({ Movie: /^(movie|film|album)\s*:?$/i, Singer: /^singers?\s*:?$/i })[credit] ??
  new RegExp(`^${credit}\\s*:?$`, "i");

/** Where a credit's name is, with what it says on the line after. -1 if the song has none. */
function creditRow(lines: Line[], credit: string): number {
  const body = lines.length - parseSong({ lines }).body.length;
  return lines.findIndex((l, i) => i + 1 < body && named(credit).test(l.text.trim()));
}

export const creditOf = (lines: Line[], credit: string): string =>
  lines[creditRow(lines, credit) + 1 || -1]?.text ?? "";

/** The lines with this credit set, or taken out when `text` is empty. */
export function withCredit(lines: Line[], credit: string, text: string): Line[] {
  const at = creditRow(lines, credit);
  const pair = text.trim() ? [{ text: `${credit}:` }, { text }] : [];
  if (at >= 0) return [...lines.slice(0, at), ...pair, ...lines.slice(at + 2)];
  const body = lines.length - parseSong({ lines }).body.length;
  return [...lines.slice(0, body), ...pair, ...lines.slice(body)];
}

/** How many notes of the song are still ×. */
export const skippedIn = (lines: Line[]) =>
  lines.reduce(
    (sum, l) =>
      sum +
      (l.notes
        ? tokenizeNoteLine(l.text).filter((t) => t.type === "skip").length
        : 0),
    0,
  );

/**
 * The id to save a song under in My songs, from its app id. A copy from another library
 * never takes a taken id, so it can't overwrite an earlier edit.
 */
export function ownId(
  id: string,
  sources: string[],
  ownSource: string,
  taken: (id: string) => boolean,
): string {
  // Longest first: one address may start with another.
  const source = [...sources]
    .sort((a, b) => b.length - a.length)
    .find((url) => id.startsWith(appId(url, "")));
  const raw = source === undefined ? id : id.slice(appId(source, "").length);
  if (source === ownSource) return raw;
  let free = raw;
  for (let n = 2; taken(free); n++) free = `${raw}-${n}`;
  return free;
}

/** My songs with this song replaced or added. Throws what the library reader says is wrong. */
export function ownLibrary(songs: Song[], song: Song): LibraryFile {
  const next = songs.some((s) => s.id === song.id)
    ? songs.map((s) => (s.id === song.id ? song : s))
    : [...songs, song];
  return parseLibrary(JSON.stringify({ name: OWN_NAME, songs: next }));
}
