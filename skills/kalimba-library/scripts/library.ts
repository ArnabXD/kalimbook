// The library file format. The app uses this file too, and the skill is installed on its own, so it imports nothing.

/** `ticks`: for each note of the line, the time until the next one. */
export type Line = { text: string; notes?: true; suspect?: true; ticks?: number[] };
/** `cycle`: beats in each group of a bar or taal, [4] or [3, 3]. `start`: ticks into the cycle where the first note falls. `bpmUnsure`: the source gives no tempo, so `bpm` is a guess. */
export type Timing = { bpm: number; bpmUnsure?: true; cycle: number[]; start: number };
export const TICKS_PER_BEAT = 24;
/** `octavesUnsure`: the source left out octave marks, so notes may be an octave off. */
export type Tab = { tuning: string[]; skipped: number; octavesUnsure?: true; lines: Line[] };
export type Song = Tab & { id: string; title: string; url?: string; timing?: Timing };
export type LibraryFile = { name: string; songs: Song[] };

const TUNING = /^[1-7](°{0,2}|\u0323): [A-G] → [A-G][♯♭]?$/;
// The highest tine of a 17-key kalimba is 3°°. A dot below is a low tine, which only a
// 21-key kalimba has.
const OFF_THE_KEYS = /[4-7]°°|°°°/;

// Repeats would leave it open which ticks belong to which note.
const REPEAT = /x|[({})]\s*×/i;

/** Far above any real song. Without limits, one wrong number would freeze the app. */
const MAX_CYCLE_BEATS = 128;
export const MAX_TICKS = 100 * TICKS_PER_BEAT;

const isCount = (x: unknown): x is number => Number.isInteger(x) && (x as number) > 0;
const isText = (x: unknown): x is string => typeof x === "string" && x.trim() !== "";

/** Reads a library file made by anyone, or throws an Error that says what to fix. */
export function parseLibrary(json: string): LibraryFile {
  let data;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error("This is not a library file (invalid JSON).");
  }
  if (!isText(data?.name) || !Array.isArray(data.songs) || data.songs.length === 0) {
    throw new Error('A library file needs a "name" and a list of "songs".');
  }

  const ids = new Set<string>();
  const songs = data.songs.map((s: any, i: number): Song => {
    const fail = (why: string): never => {
      throw new Error(`Song ${i + 1}${isText(s?.title) ? ` (${s.title})` : ""}: ${why}`);
    };
    if (!isText(s?.title)) fail('needs a "title".');
    if (!isText(s.id) && !Number.isInteger(s.id)) fail('needs an "id".');
    const id = String(s.id);
    if (ids.has(id)) fail(`id ${id} is used twice.`);
    ids.add(id);
    // The app opens this address, so no other schemes.
    if (s.url !== undefined && !(isText(s.url) && /^https?:\/\//i.test(s.url))) {
      fail('"url" must start with https://');
    }
    const tuning = s.tuning ?? [];
    if (!Array.isArray(tuning) || !tuning.every((t) => isText(t) && TUNING.test(t))) {
      fail('"tuning" entries must look like "4: F → F♯".');
    }
    const skipped = s.skipped ?? 0;
    if (!Number.isInteger(skipped) || skipped < 0) fail('"skipped" must be a count of notes.');
    const timing = s.timing && {
      bpm: s.timing.bpm,
      ...(s.timing.bpmUnsure === true && { bpmUnsure: true }),
      cycle: s.timing.cycle,
      start: s.timing.start ?? 0,
    };
    if (timing) {
      const { bpm, cycle, start } = timing;
      if (!(typeof bpm === "number" && bpm >= 20 && bpm <= 400)) fail('"timing" needs a "bpm" from 20 to 400.');
      if (!Array.isArray(cycle) || cycle.length === 0 || !cycle.every(isCount)) {
        fail('"timing" needs a "cycle" of beats, such as [4] or [3, 3].');
      }
      const ticks = TICKS_PER_BEAT * cycle.reduce((a: number, b: number) => a + b, 0);
      if (ticks > MAX_CYCLE_BEATS * TICKS_PER_BEAT) fail(`"cycle" is longer than ${MAX_CYCLE_BEATS} beats.`);
      if (!Number.isInteger(start) || start < 0 || start >= ticks) fail('"start" must fall inside the cycle.');
    }
    if (!Array.isArray(s.lines) || !s.lines.some((l: any) => l?.notes === true)) {
      fail('"lines" needs at least one line with "notes": true.');
    }
    const lines = s.lines.map((l: any, n: number): Line => {
      if (typeof l?.text !== "string") fail(`line ${n + 1} needs a "text".`);
      if (l.notes !== true) return { text: l.text };
      if (!/[1-7×]/.test(l.text)) fail(`line ${n + 1} has no notes 1 to 7.`);
      const off = l.text.match(OFF_THE_KEYS);
      if (off) fail(`line ${n + 1}: ${off[0]} is not on a 17-key kalimba.`);
      const low = l.text.match(/[1-3]\u0323/);
      if (low) fail(`line ${n + 1}: ${low[0]} is not a tine. The low tines are 4\u0323 to 7\u0323.`);
      const sharp = l.text.match(/[1-7][°\u0323]*♯/);
      if (sharp) fail(`line ${n + 1}: write ${sharp[0]} without the ♯, and retune the tine in "tuning".`);
      if (timing) {
        if (REPEAT.test(l.text)) fail(`line ${n + 1}: write repeats out in a song with "timing".`);
        const count = l.text.match(/[1-7×]/g)!.length;
        if (!Array.isArray(l.ticks) || l.ticks.length !== count || !l.ticks.every(isCount)) {
          fail(`line ${n + 1} needs "ticks" with ${count} whole numbers, one for each note.`);
        }
        if (l.ticks.some((t: number) => t > MAX_TICKS)) fail(`line ${n + 1}: a note may last at most ${MAX_TICKS} ticks.`);
      }
      return {
        text: l.text,
        notes: true,
        ...(l.suspect === true && { suspect: true }),
        ...(timing && { ticks: l.ticks }),
      };
    });
    return {
      id,
      title: s.title,
      ...(s.url && { url: s.url }),
      skipped,
      tuning,
      ...(timing && { timing }),
      ...(s.octavesUnsure === true && { octavesUnsure: true }),
      lines,
    };
  });
  return { name: data.name.trim(), songs };
}
