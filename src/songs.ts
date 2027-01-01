import { type Line, type Song, TICKS_PER_BEAT } from "./library";
import { noteName } from "./pitch";

export type { Song };

/** The part of a song the list on Home shows. The rest is read when the song is opened. */
export type SongSummary = {
  id: string;
  title: string;
  subtitle: string;
  keys: readonly string[];
  tuning: string[];
  /** How many notes no tine plays. */
  skipped: number;
};
export const summaryOf = (s: Song): SongSummary => ({
  id: s.id,
  title: s.title,
  subtitle: subtitleOf(s),
  keys: keysUsedOf(s),
  tuning: s.tuning,
  skipped: s.skipped,
});

export const songCount = (n: number) => `${n} song${n === 1 ? "" : "s"}`;
export const tineCount = (n: number) => `${n} tine${n === 1 ? "" : "s"}`;

/** Traditional painted/marked guide tines on a 17-key kalimba. */
export const GUIDE_TINES = new Set(["2°°", "5°", "6", "1", "7", "6°", "3°°"]);

const SHARP = "♯";
/** The main tine under a key: "4♯" of a chromatic kalimba is above "4". */
export const baseOf = (key: string) => key.replace(SHARP, "");

/** A tine's name for a screen reader. */
export const sayTine = (label: string) => {
  const base = baseOf(label);
  const tine = base.includes("\u0323") ? `low ${base[0]}` : `${base[0]}${" dot".repeat(base.length - 1)}`;
  return base === label ? tine : `${tine} sharp`;
};

/** Every main tine a kalimba can have, from low to high. A dot below is an octave down. */
const SCALE = [
  ..."34567".split("").map((n) => n + "\u0323"),
  ...["", "°", "°°"].flatMap((dots) => "1234567".split("").map((n) => n + dots)),
];

/** 34 and 42 are chromatic: a 17 or 21-key row, and a second row above it with the sharps. */
export type KeyCount = 17 | 21 | 34 | 42;

/** What tine 1 can play, in half steps above middle C: E3 to G4. */
export const TINE_ONES = Array.from({ length: 16 }, (_, i) => i - 8);

export const isChromatic = (keyCount: KeyCount) => keyCount > 21;

/** `longest`: the number on the longest tine. `tineOne`: what tine 1 plays, in half steps above middle C. */
export type Kalimba = { keyCount: KeyCount; longest: string; tineOne: number };

/** Whether the key of a kalimba is written with flats: in F, tine 4 is B♭ and not A♯. */
export const usesFlats = (tineOne: number) =>
  ["F", "B♭", "E♭", "A♭", "D♭"].includes(noteName(tineOne, true));

/** What the longest tine can be. The rest of the row follows from it. */
export const LONGEST = SCALE.slice(0, 6);
export const standardLongest = (keyCount: KeyCount) =>
  keyCount === 17 || keyCount === 34 ? "1" : "4\u0323";

/** The main row from left to right: up the scale from the longest tine, by turns left and right of it. */
export function tinesOf({ keyCount, longest }: Kalimba): readonly string[] {
  const from = SCALE.indexOf(longest);
  const row: string[] = [];
  SCALE.slice(from, from + (isChromatic(keyCount) ? keyCount / 2 : keyCount)).forEach((tine, i) =>
    i % 2 ? row.unshift(tine) : row.push(tine),
  );
  return row;
}

/** A standard 17-key kalimba, from left to right. */
export const KALIMBA_TINES = tinesOf({ keyCount: 17, longest: "1", tineOne: 0 });

const pitchesCache = new WeakMap<Kalimba, Map<number, string>>();
/**
 * The key for each pitch a kalimba has, in half steps above middle C. Where an upper tine
 * sounds like a main one (above 3 and 7), the main one is kept.
 */
export function pitchesOf(kalimba: Kalimba): Map<number, string> {
  // Kept: retuned songs in a long list each ask for it.
  const cached = pitchesCache.get(kalimba);
  if (cached) return cached;
  const main = tinesOf(kalimba);
  const keys = isChromatic(kalimba.keyCount) ? [...main, ...main.map((t) => t + SHARP)] : main;
  const pitches = new Map<number, string>();
  for (const key of keys) {
    if (!pitches.has(semitone(key))) pitches.set(semitone(key), key);
  }
  pitchesCache.set(kalimba, pitches);
  return pitches;
}

/** Normalized relative height (0..1) so center tines are tallest in a V shape. */
export function tineHeight(index: number, count: number): number {
  const center = (count - 1) / 2;
  const dist = Math.abs(index - center);
  return 1 - (dist / center) * 0.544;
}

export type TuningChange = {
  raw: string;
  label: string;
  from: string;
  to: string;
  direction: "sharp" | "flat";
  /** How many half steps the tine moves. */
  semitones: number;
};

/** The half steps of a note name such as "F♯", above C: a letter's place in the string is its half steps. */
const halfSteps = (name: string) =>
  "C D EF G A B".indexOf(name[0]) + (name[1] === "♯" ? 1 : name[1] === "♭" ? -1 : 0);

/** `parseLibrary` has checked the form: "4: F → F♯". */
export const parseTuning = (tuning: string[]): TuningChange[] =>
  tuning.map((raw) => {
    const [label, from, to] = raw.split(/: | → /);
    // The names have no octave, so the smallest move is the one the player makes.
    const semitones = ((halfSteps(to) - halfSteps(from) + 18) % 12) - 6;
    return { raw, label, from, to, direction: semitones < 0 ? "flat" : "sharp", semitones };
  });

const PITCH_ORDER = SCALE.flatMap((key) => [key, key + SHARP]);

// Keyed by song object: a lowered song shares its id with the original.
const usedTinesCache = new WeakMap<Song, Set<string>>();
export function usedTines(song: Song): Set<string> {
  const cached = usedTinesCache.get(song);
  if (cached) return cached;
  const used = new Set<string>();
  for (const line of song.lines) {
    if (!line.notes) continue;
    for (const token of tokenizeNoteLine(line.text)) {
      if (token.type === "note") used.add(token.value);
    }
  }
  usedTinesCache.set(song, used);
  return used;
}

const keysUsedCache = new WeakMap<Song, string[]>();
/** Distinct tines used in a song, ordered from lowest pitch to highest (3°°). */
export function keysUsedOf(song: Song): readonly string[] {
  const cached = keysUsedCache.get(song);
  if (cached) return cached;
  const used = usedTines(song);
  const keys = PITCH_ORDER.filter((k) => used.has(k));
  keysUsedCache.set(song, keys);
  return keys;
}

/** Half steps above middle C, on a kalimba in C. */
export const semitone = (key: string) => {
  const base = baseOf(key);
  const octave = base.endsWith("\u0323") ? -1 : base.length - 1;
  // A digit's place in the string is its half steps above tine 1.
  return "1 2 34 5 6 7".indexOf(key[0]) + (key.endsWith(SHARP) ? 1 : 0) + 12 * octave;
};

const renameNotes = (lines: Song["lines"], rename: (key: string) => string) =>
  lines.map((line) =>
    line.notes
      ? {
          ...line,
          text: tokenizeNoteLine(line.text)
            .map((t) => (t.type === "note" ? rename(t.value) : t.value))
            .join(""),
        }
      : line,
  );

/** Names the notes of a retuning as they sound on a kalimba in another key. */
const tuningIn = (tuning: string[], tineOne: number) =>
  tineOne === 0 || tuning.length === 0
    ? tuning
    : parseTuning(tuning).map(({ label, from, to }) => {
        const [was, is] = [from, to].map((name) => noteName(halfSteps(name) + tineOne, usesFlats(tineOne)));
        return `${label}: ${was} → ${is}`;
      });

/** `moved`: the key that plays a retuned tine's notes instead. `left`: what still needs retuning, named in the kalimba's key. */
function retune(tuning: string[], kalimba: Kalimba) {
  const moved = new Map<string, string>();
  if (!isChromatic(kalimba.keyCount) || tuning.length === 0) return { moved, left: tuningIn(tuning, kalimba.tineOne) };
  const pitches = pitchesOf(kalimba);
  const changes = parseTuning(tuning);
  for (const { label, semitones } of changes) {
    const key = pitches.get(semitone(label) + semitones);
    if (key) moved.set(label, key);
  }
  const taken = (key: string) => changes.some((t) => t.label === key && !moved.has(key));
  for (let again = true; again; ) {
    again = false;
    for (const [label, key] of moved) {
      if (key !== label && taken(key)) again = moved.delete(label);
    }
  }
  const left = tuning.filter((_, i) => !moved.has(changes[i].label));
  return { moved, left: tuningIn(left, kalimba.tineOne) };
}

/**
 * The song as played on a kalimba: the same object unless its upper row saves retuning, or the
 * notes to retune have other names in its key.
 */
export function songFor(song: Song, kalimba: Kalimba): Song {
  const { moved, left } = retune(song.tuning, kalimba);
  if (moved.size === 0) return left === song.tuning ? song : { ...song, tuning: left };
  return { ...song, tuning: left, lines: renameNotes(song.lines, (k) => moved.get(k) ?? k) };
}

/** `songFor` for the lists, which only have the summary. */
export function summaryFor(s: SongSummary, kalimba: Kalimba): SongSummary {
  const { moved, left } = retune(s.tuning, kalimba);
  if (moved.size === 0) return left === s.tuning ? s : { ...s, tuning: left };
  const keys = new Set(s.keys.map((k) => moved.get(k) ?? k));
  return { ...s, tuning: left, keys: PITCH_ORDER.filter((k) => keys.has(k)) };
}

/** The song moved down as far as the tines allow without extra retuning, or null if it can't move. */
export function lowerOf(
  song: Song,
  kalimba: Kalimba,
): { song: Song; octave: boolean } | null {
  const used = keysUsedOf(song);
  const tines = tinesOf(kalimba);

  for (let drop = 12; drop > 0; drop--) {
    // Less than an octave would land retuned notes on different tines.
    if (drop < 12 && song.tuning.length > 0) return null;
    const lowered = new Map(
      used.map((k) => [
        k,
        tines.find((t) => semitone(t) === semitone(k) - drop),
      ]),
    );
    if ([...lowered.values()].includes(undefined)) continue;
    const tuning = song.tuning.map((t) => t.replace(/^[^:]+/, (k) => lowered.get(k) ?? k));
    // An upper row may have the sharp up here but not down there.
    if (retune(tuning, kalimba).left.length > retune(song.tuning, kalimba).left.length) continue;
    return {
      octave: drop === 12,
      song: { ...song, tuning, lines: renameNotes(song.lines, (k) => lowered.get(k)!) },
    };
  }
  return null;
}

export const FILTERS = {
  all: (_s: SongSummary) => true,
  ready: (s: SongSummary) => s.tuning.length === 0,
  tuned: (s: SongSummary) => s.tuning.length > 0,
};

export type FilterKey = keyof typeof FILTERS | "saved";

/** What search looks through: title, credits, lyrics and notes. */
export const searchTextOf = (s: Song) =>
  (s.title + "\n" + s.lines.map((l) => l.text).join("\n")).toLowerCase();

/**
 * Songs matching a search. Titles match on every query word in any order and come first;
 * lyrics and credits need the exact phrase, or common words would match hundreds of songs.
 */
export function searchSongs(
  songs: SongSummary[],
  query: string,
  findPhrase: (phrase: string) => Set<string>,
): SongSummary[] {
  const phrase = query.trim().toLowerCase();
  const words = phrase.split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean);
  const found = findPhrase(phrase);
  const inTitle: SongSummary[] = [];
  const elsewhere: SongSummary[] = [];
  songs.forEach((s) => {
    const title = s.title.toLowerCase();
    if (words.length > 0 && words.every((w) => title.includes(w))) inTitle.push(s);
    else if (found.has(s.id)) elsewhere.push(s);
  });
  return [...inTitle, ...elsewhere];
}

/** One-line "what you must do before playing this" (used for accessibility & summaries). */
export const needs = (s: SongSummary) =>
  s.tuning.length ? `Tune ${s.tuning.join(", ")}` : "Standard tuning";

const CREDIT = /^(singers?|lyrics|music|movie|film|album|source)\s*:?$/i;
const HEADING = /^[A-Z][A-Z0-9 ]*:$/;
export const isHeading = (t: string) =>
  HEADING.test(t.trim().replace(/\s+:$/, ":"));

const BOILERPLATE_INTRO =
  /^sargam\s+(for|of|notations?\s+for)\b/i;

export type SongBlock =
  | { type: "heading"; text: string }
  | { type: "phrase"; lyric?: string; notes: string; ticks?: number[]; suspect?: boolean }
  | { type: "text"; text: string };

/** Splits the header ("Singer:", "Lata", ...) from the playable body. */
export function parseSong(s: Song): {
  credits: [string, string][];
  body: Line[];
} {
  const credits: [string, string][] = [];
  let i = 0;
  for (; i < s.lines.length; i++) {
    const l = s.lines[i];
    const t = l.text.trim();
    if (l.notes || isHeading(t) || s.lines[i + 1]?.notes) break;
    if (CREDIT.test(t) && s.lines[i + 1]) {
      const key = t.replace(/\s*:$/, "").trim();
      const normalized =
        key.charAt(0).toUpperCase() + key.slice(1).toLowerCase();
      credits.push([normalized, s.lines[++i].text.trim()]);
    }
  }
  return { credits, body: s.lines.slice(i) };
}

/** Groups parsed song lines into headings, paired lyric+tab phrases, and prose notes. */
export function parseSongBlocks(s: Song): {
  credits: [string, string][];
  blocks: SongBlock[];
} {
  const { credits, body } = parseSong(s);
  const blocks: SongBlock[] = [];
  let pendingLyric: string | undefined;

  for (let i = 0; i < body.length; i++) {
    const line = body[i];
    const trimmed = line.text.trim();
    if (!trimmed) continue;

    if (line.notes) {
      blocks.push({
        type: "phrase",
        lyric: pendingLyric,
        notes: line.text,
        ticks: line.ticks,
        suspect: line.suspect,
      });
      pendingLyric = undefined;
      continue;
    }

    if (isHeading(trimmed)) {
      if (pendingLyric) {
        blocks.push({ type: "text", text: pendingLyric });
        pendingLyric = undefined;
      }
      blocks.push({
        type: "heading",
        text: trimmed.replace(/\s*:$/, ""),
      });
      continue;
    }

    // Flush any previous pending non-note text before buffering the next line.
    if (pendingLyric) {
      blocks.push({ type: "text", text: pendingLyric });
      pendingLyric = undefined;
    }

    const next = body[i + 1];
    if (next?.notes) {
      pendingLyric = trimmed;
    } else if (i === 0 && BOILERPLATE_INTRO.test(trimmed) && credits.length > 0) {
      continue;
    } else {
      blocks.push({ type: "text", text: trimmed });
    }
  }

  if (pendingLyric) {
    blocks.push({ type: "text", text: pendingLyric });
  }

  return { credits, blocks };
}

const metaCache = new WeakMap<
  Song,
  { movie?: string; singer?: string; music?: string; year?: string }
>();

export function metaOf(s: Song) {
  const cached = metaCache.get(s);
  if (cached) return cached;

  const { credits } = parseSong(s);
  const movie = credits.find(([k]) => /movie|film|album/i.test(k))?.[1];
  const singer = credits.find(([k]) => /singer/i.test(k))?.[1];
  const music = credits.find(([k]) => /music/i.test(k))?.[1];
  const yearMatch = movie?.match(/\b(19|20)\d{2}\b/);
  const result = {
    movie: movie?.replace(/\s*\((?:19|20)\d{2}\)\s*$/, "").trim(),
    year: yearMatch?.[0],
    singer,
    music,
  };
  metaCache.set(s, result);
  return result;
}

export function subtitleOf(s: Song): string {
  const m = metaOf(s);
  if (m.movie && m.year) return `${m.movie} · ${m.year}`;
  if (m.movie) return m.movie;
  if (m.singer) return m.singer;
  if (m.music) return m.music;
  return "";
}

export type NoteTokenType = "note" | "skip" | "repeat" | "bar" | "hold" | "other";
export type NoteToken = { type: NoteTokenType; value: string };

/**
 * Tokenizes a converted tab line so unplayable skips (×), repeats ((x2)),
 * bar lines (|), and holds (…) can be styled distinctly from playable digits.
 */
export function tokenizeNoteLine(line: string): NoteToken[] {
  const tokens: NoteToken[] = [];
  let i = 0;

  const push = (type: NoteTokenType, value: string) => {
    if (!value) return;
    const prev = tokens[tokens.length - 1];
    if (type === "other" && prev?.type === "other") {
      prev.value += value;
    } else {
      tokens.push({ type, value });
    }
  };

  while (i < line.length) {
    const ch = line[i];

    // Parenthesized repeat marker like (x2), (x 3), (×2)
    if (ch === "(") {
      const m = line.slice(i).match(/^\(\s*[x×]\s*\d+\s*\)/i);
      if (m) {
        push("repeat", m[0]);
        i += m[0].length;
        continue;
      }
    }

    // ASCII repeat marker like x2, x3, x 9
    if (
      (ch === "x" || ch === "X") &&
      (i === 0 || /[\s|।)}\]]/.test(line[i - 1]))
    ) {
      const m = line.slice(i).match(/^[xX]\s*\d+(?![°\d])/);
      if (m) {
        push("repeat", m[0]);
        i += m[0].length;
        continue;
      }
    }

    // Rare `{...}×3` repeat marker right after a closing bracket
    if (ch === "×" && i > 0 && (line[i - 1] === "}" || line[i - 1] === ")")) {
      const m = line.slice(i).match(/^×\s*\d+(?![°\d])/);
      if (m) {
        push("repeat", m[0]);
        i += m[0].length;
        continue;
      }
    }

    // Unplayable note placeholder
    if (ch === "×") {
      push("skip", ch);
      i += 1;
      continue;
    }

    // Bar divider
    if (ch === "|" || ch === "।") {
      push("bar", ch);
      i += 1;
      continue;
    }

    // Hold / sustain / slide
    if (ch === "…" || ch === "~") {
      const m = line.slice(i).match(/^[…~]+/);
      const val = m ? m[0] : ch;
      push("hold", val);
      i += val.length;
      continue;
    }
    if (ch === "." && line[i + 1] === ".") {
      const m = line.slice(i).match(/^\.{2,}/);
      const val = m ? m[0] : "..";
      push("hold", val);
      i += val.length;
      continue;
    }

    // Playable tine number 1-7 with optional octave dots (° / °°, or one below), and ♯ for
    // the upper row of a chromatic kalimba
    if (ch >= "1" && ch <= "7") {
      let end = i + 1;
      while (line[end] === "°" || line[end] === "\u0323") end += 1;
      if (line[end] === SHARP) end += 1;
      push("note", line.slice(i, end));
      i = end;
      continue;
    }

    push("other", ch);
    i += 1;
  }

  return tokens;
}

/**
 * Tokens for display: neighboring notes and the spaces after them share one token,
 * because each token becomes a nested Text and a song has hundreds of notes.
 */
export function noteRuns(line: string): NoteToken[] {
  const runs: NoteToken[] = [];
  for (const { type, value } of tokenizeNoteLine(line)) {
    const prev = runs[runs.length - 1];
    const joins =
      type === "note"
        ? prev?.type === "note"
        : type === "other" &&
          !value.trim() &&
          (prev?.type === "note" || prev?.type === "bar" || prev?.type === "hold");
    if (joins) prev.value += value;
    else runs.push({ type, value });
  }
  return runs;
}

type TimedNote = { at: number; ticks: number; tine: string };
type TimedLine = { at: number; end: number; lyric?: string };

/**
 * When each note and each line of a timed song is played, in ticks from the start of its first
 * cycle. `skips` are the notes no tine plays. Null without timing or notes to play.
 */
export function timelineOf(song: Song) {
  const { timing } = song;
  if (!timing) return null;
  const notes: TimedNote[] = [];
  const skips: number[] = [];
  const lines: TimedLine[] = [];
  let at = timing.start;
  for (const block of parseSongBlocks(song).blocks) {
    if (block.type !== "phrase") continue;
    const start = at;
    tokenizeNoteLine(block.notes)
      .filter((t) => t.type === "note" || t.type === "skip")
      .forEach((t, i) => {
        const ticks = block.ticks![i];
        if (t.type === "note") notes.push({ at, ticks, tine: t.value });
        else skips.push(at);
        at += ticks;
      });
    lines.push({ at: start, end: at, lyric: block.lyric });
  }
  if (notes.length === 0) return null;
  const cycleTicks = TICKS_PER_BEAT * timing.cycle.reduce((a, b) => a + b, 0);
  return { timing, notes, skips, lines, cycleTicks, end: at };
}

/** The line that is played at a tick. The first one during the count-in. */
export const lineAt = (lines: TimedLine[], at: number) =>
  Math.max(0, lines.findLastIndex((l) => l.at <= at));

/** Where to start counting in to a line: a whole cycle before the song, less inside it. */
export const countInOf = (lines: TimedLine[], line: number, cycleTicks: number) =>
  lines[line].at - (line === 0 ? cycleTicks : Math.min(cycleTicks, 4 * TICKS_PER_BEAT));

/** Counts how many playable note lines appear in a song. */
const noteCountCache = new WeakMap<Song, number>();
export function phraseCountOf(s: Song): number {
  const cached = noteCountCache.get(s);
  if (cached !== undefined) return cached;
  const count = s.lines.reduce((acc, l) => acc + (l.notes ? 1 : 0), 0);
  noteCountCache.set(s, count);
  return count;
}
