// The library file format. The app uses this file too, and the skill is installed on its own, so it imports nothing.

/** `times`: when each note starts, in seconds. */
export type Line = { text: string; notes?: true; suspect?: true; times?: number[] };
/** `octavesUnsure`: the source left out octave marks, so notes may be an octave off. */
export type Tab = { tuning: string[]; skipped: number; octavesUnsure?: true; lines: Line[] };
export type Song = Tab & { id: string; title: string; url?: string };
export type LibraryFile = { name: string; songs: Song[] };

const TUNING = /^[1-7]°{0,2}: [A-G] → [A-G][♯♭]$/;
// The highest tine of a 17-key kalimba is 3°°. A dot below is a low key only 21-key kalimbas have.
const OFF_THE_KEYS = /[4-7]°°|°°°|\u0323/;

// What the app's tokenizer reads as a repeat, whose digits are not notes.
const REPEATS = /\(\s*[x×]\s*\d+\s*\)|(?<![^\s|।)}\]])x\s*\d+(?![°\d])|(?<=[})])×\s*\d+(?![°\d])/gi;
const noteCount = (text: string) => text.replace(REPEATS, " ").match(/[1-7]/g)?.length ?? 0;
const isTimes = (x: unknown, count: number): x is number[] =>
  Array.isArray(x) && x.length === count && x.every((t, i) => Number.isFinite(t) && t >= (i ? x[i - 1] : 0));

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
    if (!Array.isArray(s.lines) || !s.lines.some((l: any) => l?.notes === true)) {
      fail('"lines" needs at least one line with "notes": true.');
    }
    const lines = s.lines.map((l: any, n: number): Line => {
      if (typeof l?.text !== "string") fail(`line ${n + 1} needs a "text".`);
      if (l.notes !== true) return { text: l.text };
      if (!/[1-7×]/.test(l.text)) fail(`line ${n + 1} has no notes 1 to 7.`);
      const off = l.text.match(OFF_THE_KEYS);
      if (off) fail(`line ${n + 1}: ${off[0]} is not on a 17-key kalimba.`);
      if (l.times !== undefined && !isTimes(l.times, noteCount(l.text))) {
        fail(`line ${n + 1}: "times" needs one start time in seconds for each note, in order.`);
      }
      return {
        text: l.text,
        notes: true,
        ...(l.suspect === true && { suspect: true }),
        ...(l.times !== undefined && { times: l.times }),
      };
    });
    return {
      id,
      title: s.title,
      ...(s.url && { url: s.url }),
      skipped,
      tuning,
      ...(s.octavesUnsure === true && { octavesUnsure: true }),
      lines,
    };
  });
  return { name: data.name.trim(), songs };
}
