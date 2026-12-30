// Run: bun convert.ts western song.txt   (or: sargam song.txt)   -> prints the song's tab as JSON
import { readFileSync } from 'node:fs';

import type { Tab } from './library';

// Sargam text -> 17-key C kalimba tab. Pitches are semitones; tines are MIDI numbers.
const SEMITONE: Record<string, number> = { S: 0, s: 0, r: 1, R: 2, g: 3, G: 4, M: 5, P: 7, p: 7, d: 8, D: 9, n: 10, N: 11 };
// The first four are the low tines of a 21-key kalimba.
const TINES = [53, 55, 57, 59, 60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83, 84, 86, 88];
const LOW_TINES = 4;
const LETTERS = 'FGABCDE'; // from the lowest tine up
const MAX_RETUNED = 2;
const MAX_SKIPPED = 0.02; // share of notes that may be unplayable

// A lone "." or "," touching the next note means low octave; ".." is a hold.
const NOTE = /((?:,|(?<!\.)\.)*)([SsRrGgMPpDdNn])(#|\^)?(['’‘′`]*)(#|\^)?/g;
const REPEAT = /\(?\s*[x×]\s*\d\s*\)?|\(\d\)/gi;
const SEPARATORS = /[\s|।~….,(){}\[\]–—\-:/]/g;

const pitch = (m: string[]) =>
  SEMITONE[m[2]] + (m[3] || m[5] ? 1 : 0) + 12 * (m[4].length - m[1].length);

const leftover = (s: string) => s.replace(REPEAT, '').replace(NOTE, '').replace(SEPARATORS, '');

export const isNotes = (line: string) => /[SRGMPDNrgdn]/.test(line) && leftover(line) === '';

const pitches = (line: string) => [...line.replace(REPEAT, '').matchAll(NOTE)].map(pitch);

/** Why a song's notation can't be trusted, or null. Guessing would yield wrong tunes. */
export function problem(lines: string[]): string | null {
  const notes = lines.filter(isNotes);
  if (notes.length < 4) return 'fewer than 4 lines of sargam';
  let western = 0;
  for (const line of lines) {
    if (/^[A-G#b\s|.…,\-–]+$/.test(line) && /[ABCEF]/.test(line) && line.match(/[A-G]/g)!.length > 3) western++;
    if (isNotes(line) || /(^|[\s(.])[A-Z][a-z]{3,}/.test(line)) continue; // "R D Burman" is a credit
    const words = line.replace(REPEAT, '').split(/[\s|।]+/).filter(Boolean);
    const good = words.filter(isNotes).length;
    if (good >= 2 && good >= words.length / 2) return `unclear line: ${line}`;
    // Whole lines in other notations: "m" (shuddh or tivra?), Carnatic "R1", "S+".
    if (good && words.length > 1 && /^[SRGMPDNsrgmpdn\d+'’‘′`#^\s|।~….,(){}–—-]+$/.test(line)) return `unclear line: ${line}`;
  }
  if (western > 1) return 'western letters';
  return null;
}

type Fit = { skipped: number; retuned: number; tines: (number | null)[] };

/** A tine for each pitch (ascending), moved at most a semitone and used for one pitch. Null for a pitch given up: as few notes as possible, then as few moved tines. */
function assign(pitches: number[], times: number[], maxRetuned: number, first: number): Fit {
  const known = new Map<number, Fit>();
  const from = (i: number, tine: number, moves: number): Fit => {
    if (i === pitches.length) return { skipped: 0, retuned: 0, tines: [] };
    // Tines too low for this pitch are too low for the rest: skip them, so the memo is shared.
    while (TINES[tine] < pitches[i] - 1) tine++;
    const key = (i * 100 + tine) * 100 + moves;
    const old = known.get(key);
    if (old) return old;
    const rest = from(i + 1, tine, moves);
    let best: Fit = { ...rest, skipped: rest.skipped + times[i], tines: [null, ...rest.tines] };
    for (let t = tine; t < TINES.length && TINES[t] <= pitches[i] + 1; t++) {
      const move = TINES[t] === pitches[i] ? 0 : 1;
      if (TINES[t] < pitches[i] - 1 || move > moves) continue;
      const next = from(i + 1, t + 1, moves - move);
      const retuned = next.retuned + move;
      if (next.skipped < best.skipped || (next.skipped === best.skipped && retuned < best.retuned))
        best = { skipped: next.skipped, retuned, tines: [t, ...next.tines] };
    }
    known.set(key, best);
    return best;
  };
  return from(0, first, maxRetuned);
}

const label = (t: number) =>
  t < LOW_TINES ? `${t + 4}\u0323` : `${((t - LOW_TINES) % 7) + 1}${'°'.repeat(Math.floor((t - LOW_TINES) / 7))}`;

// A leap over an octave usually means the source dropped an octave mark.
const leaps = (line: string) => pitches(line).some((x, i, p) => i > 0 && Math.abs(x - p[i - 1]) > 12);

// With no marks at all, "S N" (one step down) reads as a leap up of 11 semitones; real tunes rarely leap over 7.
const marksMissing = (lines: string[]) => {
  const notes = lines.filter(isNotes).flatMap((l) => [...l.replace(REPEAT, '').matchAll(NOTE)]);
  const leaping = notes.filter((m, i) => i > 0 && Math.abs(pitch(m) - pitch(notes[i - 1])) > 7).length;
  return notes.every((m) => !m[1] && !m[4]) && leaping >= 0.03 * notes.length;
};

/** The key that gives up fewest notes, then retunes fewest tines, then is the most centred. */
function fit(used: number[], times: number[], maxRetuned: number, maxSkipped: number, first: number) {
  const [low, high] = [used[0], used[used.length - 1]];
  const [bottom, top] = [TINES[first] - 1, TINES[TINES.length - 1] + 1];
  let best: (Fit & { shift: number; off: number }) | null = null;
  for (let shift = bottom - high; shift <= top - low; shift++) {
    // Solving is slow: skip keys that lose too many notes.
    const outside = times.reduce((sum, n, i) => (used[i] + shift < bottom || used[i] + shift > top ? sum + n : sum), 0);
    if (outside > (best?.skipped ?? maxSkipped)) continue;
    const now = assign(used.map((x) => x + shift), times, maxRetuned, first);
    const off = Math.abs((low + high) / 2 + shift - (TINES[first] + 88) / 2);
    if (!best || (now.skipped - best.skipped || now.retuned - best.retuned || off - best.off) < 0)
      best = { ...now, shift, off };
  }
  return best;
}

/** Fits the song on 17 keys, or 21, giving up pitches (shown as ×) only if it must. */
export function toTab(lines: string[], maxRetuned = MAX_RETUNED, maxSkipped = MAX_SKIPPED, keys: 17 | 21 = 17): Tab | null {
  const all = lines.filter(isNotes).flatMap(pitches);
  const count = new Map<number, number>();
  for (const p of all) count.set(p, (count.get(p) ?? 0) + 1);
  const used = [...count.keys()].sort((a, b) => a - b);
  const best = fit(used, used.map((p) => count.get(p)!), maxRetuned, maxSkipped * all.length, keys === 21 ? 0 : LOW_TINES);
  if (!best || best.skipped > maxSkipped * all.length) return null;
  const { shift, tines, skipped } = best;
  const tab = new Map(used.flatMap((p, i) => (tines[i] === null ? [] : [[p, label(tines[i])] as const])));
  return {
    skipped,
    ...(marksMissing(lines) && { octavesUnsure: true }),
    tuning: tines.flatMap((t, i) => {
      if (t === null) return [];
      const diff = used[i] + shift - TINES[t];
      const name = LETTERS[t % 7];
      return diff ? [`${label(t)}: ${name} → ${name}${diff > 0 ? '♯' : '♭'}`] : [];
    }),
    lines: lines.map((line) => {
      if (!isNotes(line)) return { text: line };
      const repeats = line.match(REPEAT) ?? [];
      const text = line
        .replace(REPEAT, '\0')
        .replace(NOTE, (...m) => tab.get(pitch(m as string[])) ?? '×')
        // The app reads a bare "(2)" as tine 2, so every repeat becomes "(x2)".
        .replace(/\0/g, () => repeats.shift()!.replace(/\S.*\S/, (r) => `(x${r.match(/\d/)![0]})`));
      return { text, notes: true, ...(leaps(line) && { suspect: true }) };
    }),
  };
}

const SARGAM = ['S', 'r', 'R', 'g', 'G', 'M', 'M#', 'P', 'd', 'D', 'n', 'N'];
const PIANO = /([A-G])([#b]?)(\d)/g;
const PIANO_ONLY = /[\s|.…,()–—\-\0]/g;

/** "A4 C#5" -> sargam text with C4 as Sa; null if the line is not purely piano notes. */
export function fromPiano(line: string): string | null {
  const reps = line.match(REPEAT) ?? [];
  const core = line.replace(REPEAT, '\0');
  if (!/[A-G][#b]?\d/.test(core) || core.replace(PIANO, '').replace(PIANO_ONLY, '')) return null;
  // , and . beside a note would read as low-octave marks in sargam, so they become spaces
  return core.replace(/[,.]/g, ' ').replace(PIANO, (_, letter: string, acc: string, oct: string) => {
    const rel = 12 * (Number(oct) + 1) + LETTERS_SEMI[letter] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0) - 60;
    const o = Math.floor(rel / 12);
    return (o < 0 ? ','.repeat(-o) : '') + SARGAM[((rel % 12) + 12) % 12] + (o > 0 ? "'".repeat(o) : '');
  }).replace(/\0/g, () => reps.shift()!);
}
const LETTERS_SEMI: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Letters with octave marks, "B-DC#+" (- low, + high octave) -> sargam text; null if the line is not purely notes. */
export function fromLetters(line: string): string | null {
  const reps = line.match(REPEAT) ?? [];
  const core = line.replace(REPEAT, '\0');
  if (/[A-G][#b]?\d/.test(core)) return null;
  const piano = core.replace(/([A-G])([#b]?)([+–-]*)/g, (_, letter, acc, marks) =>
    `${letter}${acc}${4 + [...marks].reduce((o, m) => o + (m === '+' ? 1 : -1), 0)}`);
  return fromPiano(piano.replace(/\0/g, () => reps.shift()!));
}

/** A word that is, or is meant to be, western notes: "C#4", "c", "CDE", "C4q", "B-". */
const WESTERN_WORD = /^(?:[A-G][#b]?[+–-]*)+$|^[a-g][#b]?$|^[A-Ga-g][#b]?\d/;

/** Western notes and lyrics -> tab. Throws on a line that looks like notes but can't be read, so none turns into a lyric. */
export function fromWestern(text: string): Tab | null {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const sargam = lines.map((line) => {
    const plain = line.replace(/♯/g, '#').replace(/♭/g, 'b');
    const fail = (why: string): never => { throw new Error(`"${line}": ${why}`); };
    if (/(?:(?<![A-Z])[A-G][#b]?[-–]){2,}[A-G][#b]?(?![#b+–-])/.test(plain))
      fail('a hyphen after a note means low octave. Put spaces between notes, or write octaves as in A3 B3 C4.');
    const notes = fromPiano(plain) ?? fromLetters(plain);
    if (notes) return notes;
    const words = plain.replace(REPEAT, ' ').split(/[\s|,.…()~–—/]+/).filter(Boolean);
    const good = words.filter((w) => WESTERN_WORD.test(w)).length;
    if (good >= 2 && good >= words.length / 2)
      fail('unclear notes. Use capitals, one note at a time, and an octave number on every note or on none.');
    return null;
  });
  if (!sargam.some(Boolean)) throw new Error('No western notes found.');
  // Only the notes go through toTab, which would read a lyric like "MGM" as sargam.
  const tab = toTab(sargam.filter((l) => l !== null));
  if (!tab) return null;
  // Octave numbers leave nothing unsure, however far the tune leaps.
  if (lines.every((l, i) => sargam[i] === null || /[A-G][#b♯♭]?\d/.test(l))) delete tab.octavesUnsure;
  const converted = tab.lines.values();
  return { ...tab, lines: sargam.map((l, i) => (l === null ? { text: lines[i] } : converted.next().value!)) };
}

function fromSargam(text: string): Tab | null {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const why = problem(lines);
  if (why) throw new Error(why);
  return toTab(lines);
}

if (import.meta.main) {
  const [notation, file] = process.argv.slice(2);
  const read = { western: fromWestern, sargam: fromSargam }[notation];
  try {
    if (!read || !file) throw new Error('Use: bun convert.ts <western|sargam> <file>');
    const tab = read(readFileSync(file, 'utf8'));
    if (!tab) throw new Error('This song does not fit 17 keys, even with two tines retuned.');
    if (tab.skipped) console.error(`${tab.skipped} notes do not fit and became ×. The app marks them.`);
    if (tab.octavesUnsure) console.error('Some octave marks seem to be missing. Check the song by ear.');
    console.log(JSON.stringify(tab, null, 2));
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
