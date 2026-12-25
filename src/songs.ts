import type { Line, Song } from "./library";

export type { Song };

/** The part of a song the list on Home shows. The rest is read when the song is opened. */
export type SongSummary = {
  id: string;
  title: string;
  subtitle: string;
  keys: readonly string[];
  tuning: string[];
};
export const summaryOf = (s: Song): SongSummary => ({
  id: s.id,
  title: s.title,
  subtitle: subtitleOf(s),
  keys: keysUsedOf(s),
  tuning: s.tuning,
});

/** Standard 17-key C kalimba tines laid out physically from left to right. */
export const KALIMBA_TINES = [
  "2°°",
  "7°",
  "5°",
  "3°",
  "1°",
  "6",
  "4",
  "2",
  "1",
  "3",
  "5",
  "7",
  "2°",
  "4°",
  "6°",
  "1°°",
  "3°°",
] as const;

export const TINE_LETTER: Record<string, string> = {
  "1": "C",
  "2": "D",
  "3": "E",
  "4": "F",
  "5": "G",
  "6": "A",
  "7": "B",
};

/** Traditional painted/marked guide tines on a 17-key kalimba. */
export const GUIDE_TINES = new Set(["2°°", "5°", "6", "1", "7", "6°", "3°°"]);

export function tineLetter(label: string): string {
  return TINE_LETTER[label[0]] ?? "";
}

/** The four extra low tines of a 21-key kalimba, with the dot below as printed on the keys. */
const LOW_TINES = ["4\u0323", "5\u0323", "6\u0323", "7\u0323"];

export type KeyCount = 17 | 21;

/** Tines from left to right. A 21-key kalimba has its low tines in the middle, around low 4. */
export const tinesOf = (keyCount: KeyCount): readonly string[] =>
  keyCount === 17
    ? KALIMBA_TINES
    : [
        ...KALIMBA_TINES.slice(0, 8),
        "7\u0323",
        "5\u0323",
        "4\u0323",
        "6\u0323",
        ...KALIMBA_TINES.slice(8),
      ];

/** The C kalimba tine that plays this note ("C", 5 is "1°"), if there is one. */
export const tineFor = (name: string, octave: number): string | undefined =>
  octave === 3
    ? LOW_TINES.find((label) => tineLetter(label) === name)
    : KALIMBA_TINES.find(
        (label) =>
          tineLetter(label) === name && label.length - 1 === octave - 4,
      );

/** Normalized relative height (0..1) so center tines are tallest in a V shape. */
export function tineHeight(index: number, keyCount: KeyCount): number {
  const center = (keyCount - 1) / 2;
  const dist = Math.abs(index - center);
  return 1 - (dist / center) * 0.544;
}

export type TuningChange = {
  raw: string;
  label: string;
  from: string;
  to: string;
  direction: "sharp" | "flat";
};

export function parseTuning(tuning: string[]): TuningChange[] {
  return tuning.map((raw) => {
    const m = raw.match(/^([^:]+):\s*([A-G])\s*→\s*([A-G][♯♭#b]?)$/);
    if (!m) {
      return {
        raw,
        label: raw,
        from: "",
        to: raw,
        direction: raw.includes("♭") ? "flat" : "sharp",
      };
    }
    return {
      raw,
      label: m[1].trim(),
      from: m[2],
      to: m[3],
      direction: m[3].includes("♭") || m[3].includes("b") ? "flat" : "sharp",
    };
  });
}

const PITCH_ORDER = [
  ...LOW_TINES,
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "1°",
  "2°",
  "3°",
  "4°",
  "5°",
  "6°",
  "7°",
  "1°°",
  "2°°",
  "3°°",
];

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

const semitone = (key: string) =>
  [0, 2, 4, 5, 7, 9, 11][Number(key[0]) - 1] +
  12 * (LOW_TINES.includes(key) ? -1 : key.length - 1);

/** The song moved down as far as the tines allow without extra retuning, or null if it can't move. */
export function lowerOf(
  song: Song,
  keyCount: KeyCount,
): { song: Song; octave: boolean } | null {
  const used = keysUsedOf(song);
  const tines = tinesOf(keyCount);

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
    return {
      octave: drop === 12,
      song: {
        ...song,
        tuning: song.tuning.map((t) =>
          t.replace(/^[^:]+/, (k) => lowered.get(k) ?? k),
        ),
        lines: song.lines.map((line) =>
          line.notes
            ? {
                ...line,
                text: tokenizeNoteLine(line.text)
                  .map((t) =>
                    t.type === "note" ? lowered.get(t.value) : t.value,
                  )
                  .join(""),
              }
            : line,
        ),
      },
    };
  }
  return null;
}

// Songs that skip notes never get here; see `readSummaries` in database.ts.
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
    if (words.length > 0 && words.every((w) => title.includes(w)))
      inTitle.push(s);
    else if (found.has(s.id)) elsewhere.push(s);
  });
  return [...inTitle, ...elsewhere];
}

/** One-line "what you must do before playing this" (used for accessibility & summaries). */
export const needs = (s: SongSummary) =>
  s.tuning.length ? `Tune ${s.tuning.join(", ")}` : "Standard C tuning";

const CREDIT = /^(singers?|lyrics|music|movie|film|album)\s*:?$/i;
const HEADING = /^[A-Z][A-Z0-9 ]*:$/;
export const isHeading = (t: string) =>
  HEADING.test(t.trim().replace(/\s+:$/, ":"));

const BOILERPLATE_INTRO = /^sargam\s+(for|of|notations?\s+for)\b/i;

export type SongBlock =
  | { type: "heading"; text: string }
  // `line`: where the notes are in the song's lines.
  | {
      type: "phrase";
      line: number;
      lyric?: string;
      notes: string;
      suspect?: boolean;
      times?: number[];
    }
  | { type: "text"; text: string };

/** Splits the header ("Singer:", "Lata", ...) from the playable body. */
export function parseSong(s: Pick<Song, "lines">): {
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
    // An empty notes line is a block still being written.
    if (!trimmed && !line.notes) continue;

    if (line.notes) {
      blocks.push({
        type: "phrase",
        line: s.lines.length - body.length + i,
        lyric: pendingLyric,
        notes: line.text,
        suspect: line.suspect,
        times: line.times,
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
    } else if (
      i === 0 &&
      BOILERPLATE_INTRO.test(trimmed) &&
      credits.length > 0
    ) {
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

export type NoteTokenType =
  "note" | "skip" | "repeat" | "bar" | "hold" | "other";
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

    // Playable tine number 1-7 with optional octave dots (° / °°, or one below)
    if (ch >= "1" && ch <= "7") {
      let end = i + 1;
      while (line[end] === "°" || line[end] === "\u0323") end += 1;
      push("note", line.slice(i, end));
      i = end;
      continue;
    }

    push("other", ch);
    i += 1;
  }

  return tokens;
}

/** A note or mark in words, for a screen reader, which reads "1°" as "one degree". */
export function spokenToken({ type, value }: NoteToken): string {
  if (type === "note") {
    const up = value.split("°").length - 1;
    if (up) return `${value[0]}, ${up > 1 ? "two octaves" : "one octave"} up`;
    return value.includes("\u0323") ? `${value[0]}, one octave down` : value;
  }
  if (type === "skip") return "Unplayable note";
  if (type === "repeat") return `Repeat ${value.replace(/\D/g, "")} times`;
  if (type === "bar") return "Bar";
  if (type === "hold") return "Hold or slide";
  return value
    .replace(/[([{]/g, " opening bracket ")
    .replace(/[)\]}]/g, " closing bracket ")
    .replace(/\s+/g, " ")
    .trim();
}

/** A whole line in words, octaves cut short: "1 high, 5 low, Bar". "one octave up" at every note tires. */
export function spokenLine(line: string): string {
  return tokenizeNoteLine(line)
    .map((token) => {
      if (token.type !== "note") return spokenToken(token);
      const up = token.value.split("°").length - 1;
      const octave = up > 1 ? " very high" : up ? " high" : token.value.includes("\u0323") ? " low" : "";
      return token.value[0] + octave;
    })
    .filter(Boolean)
    .join(", ");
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
          (prev?.type === "note" ||
            prev?.type === "bar" ||
            prev?.type === "hold");
    if (joins) prev.value += value;
    else runs.push({ type, value });
  }
  return runs;
}

/** Counts how many playable note lines appear in a song. */
const noteCountCache = new WeakMap<Song, number>();
export function phraseCountOf(s: Song): number {
  const cached = noteCountCache.get(s);
  if (cached !== undefined) return cached;
  const count = s.lines.reduce((acc, l) => acc + (l.notes ? 1 : 0), 0);
  noteCountCache.set(s, count);
  return count;
}

/** How many semitones each retuned tine is moved. */
const retunedBy = (tuning: string[]) =>
  new Map(parseTuning(tuning).map((t) => [t.label, t.direction === "sharp" ? 1 : -1]));
const hzOf = (label: string, retuned: Map<string, number>, shift: number) =>
  261.63 * 2 ** ((semitone(label) + (retuned.get(label) ?? 0) - shift) / 12);

/** The pitch of a tine in a song with this tuning, `shift` semitones down. */
export const tineHz = (label: string, tuning: string[], shift = 0) =>
  hzOf(label, retunedBy(tuning), shift);

/** One note to sound: when, until the next one, at what pitch, and where it is on the page. */
export type Pluck = {
  at: number;
  length: number;
  hz: number;
  block: number;
  note: number;
};

/**
 * The notes of the lines that have timings, in order. With `cut`, a silence longer than
 * two seconds is cut to two: without the recording there is nothing to hear in it.
 * `shift` semitones are taken off each pitch: a tab is moved to a key that fits the kalimba,
 * and over the recording the notes have to sound in the singer's key.
 */
export function plucksOf(
  blocks: SongBlock[],
  tuning: string[],
  cut: boolean,
  shift = 0,
): Pluck[] {
  const retuned = retunedBy(tuning);
  const plucks: Pluck[] = [];
  let at = 0;
  let last = 0;
  blocks.forEach((b, block) => {
    if (b.type !== "phrase" || !b.times) return;
    const notes = tokenizeNoteLine(b.notes).filter((t) => t.type === "note");
    if (notes.length !== b.times.length) return;
    notes.forEach(({ value }, note) => {
      const time = b.times![note];
      if (!cut) at = time;
      else if (plucks.length) at += Math.min(2, Math.max(0, time - last));
      last = time;
      plucks.push({
        at,
        length: 1,
        hz: hzOf(value, retuned, shift),
        block,
        note,
      });
    });
  });
  // The time to the next pluck is what a player needs: a kalimba note cannot be held.
  plucks.forEach((p, i) => {
    if (plucks[i + 1]) p.length = Math.min(1.5, plucks[i + 1].at - p.at);
  });
  return plucks;
}
