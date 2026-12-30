import { fromPiano, toTab } from "../skills/kalimba-library/scripts/convert";
import { MAX_TICKS, type Song, TICKS_PER_BEAT, type Timing } from "../skills/kalimba-library/scripts/library";
import { parseTuning, semitone, tokenizeNoteLine } from "../src/songs";

type Note = { at: number; end: number; pitch: number };
export type Part = { name: string; notes: Note[]; sung: boolean };
type Meter = { at: number; beats: number; unit: number };
export type Midi = {
  /** MIDI ticks in a quarter note. */
  quarter: number;
  parts: Part[];
  tempos: { at: number; micros: number }[];
  meters: Meter[];
  lyrics: { at: number; text: string }[];
};

// Looser than for the skill: the page shows what each song needs, and people choose.
const MAX_RETUNED = 4;
const MAX_SKIPPED = 0.05;

// What the library format allows.
const MIN_BPM = 20;
const MAX_BPM = 400;

const DRUMS = 9;
const ON = 0x90;
const OFF = 0x80;

function decode(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Reads a MIDI file. Each channel of each track is a part, without the drums. */
export function readMidi(bytes: Uint8Array): Midi {
  try {
    return read(bytes);
  } catch (e) {
    // DataView throws this when the file ends too early.
    if (e instanceof RangeError) throw new Error("This MIDI file is damaged.");
    throw e;
  }
}

function read(bytes: Uint8Array): Midi {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 14 || view.getUint32(0) !== 0x4d546864) throw new Error("This is not a MIDI file.");
  if (view.getUint16(8) === 2) throw new Error("This MIDI file holds separate patterns, not one song.");
  const quarter = view.getUint16(12);
  if (quarter === 0 || quarter & 0x8000) throw new Error("This MIDI file counts in seconds, not beats.");

  const midi: Midi = { quarter, parts: [], tempos: [], meters: [], lyrics: [] };
  const texts: Midi["lyrics"] = [];
  let pos = 8 + view.getUint32(4);

  const varLength = () => {
    let value = 0;
    for (let i = 0; i < 4; i++) {
      const byte = view.getUint8(pos++);
      value = value * 128 + (byte & 0x7f);
      if (byte < 0x80) return value;
    }
    throw new RangeError();
  };

  for (let track = 1; pos + 8 <= bytes.length; ) {
    const isTrack = view.getUint32(pos) === 0x4d54726b;
    const end = pos + 8 + view.getUint32(pos + 4);
    pos += 8;
    if (!isTrack) {
      pos = end;
      continue;
    }
    if (end > bytes.length) throw new RangeError();

    let at = 0;
    let status = 0;
    let name = "";
    let sung = false;
    const channels = new Map<number, Note[]>();
    const sounding = new Map<number, Note>();
    while (pos < end) {
      at += varLength();
      if (view.getUint8(pos) >= 0x80) status = view.getUint8(pos++);
      if (status === 0xff) {
        const type = view.getUint8(pos++);
        const length = varLength();
        const data = bytes.subarray(pos, pos + length);
        pos += length;
        if (type === 0x01) texts.push({ at, text: decode(data) });
        else if (type === 0x03) name ||= decode(data).replace(/\0/g, "").trim();
        else if (type === 0x05) {
          midi.lyrics.push({ at, text: decode(data) });
          sung = true;
        } else if (type === 0x51 && length === 3) {
          midi.tempos.push({ at, micros: (data[0] << 16) | (data[1] << 8) | data[2] });
        } else if (type === 0x58 && length >= 2) midi.meters.push({ at, beats: data[0], unit: 2 ** data[1] });
        else if (type === 0x2f) break;
      } else if (status >= 0xf0) {
        // Not `pos += varLength()`: that adds to where the length started.
        const length = varLength();
        pos += length;
      } else if (status >= 0x80) {
        const kind = status & 0xf0;
        const channel = status & 0x0f;
        const pitch = view.getUint8(pos++);
        if (kind === 0xc0 || kind === 0xd0) continue;
        const velocity = view.getUint8(pos++);
        if ((kind !== ON && kind !== OFF) || channel === DRUMS) continue;
        const key = channel * 128 + pitch;
        const old = sounding.get(key);
        if (old) old.end = at;
        sounding.delete(key);
        if (kind === ON && velocity > 0) {
          const note = { at, end: at, pitch };
          sounding.set(key, note);
          if (!channels.has(channel)) channels.set(channel, []);
          channels.get(channel)!.push(note);
        }
      } else throw new RangeError();
    }
    for (const note of sounding.values()) note.end = at;
    pos = end;
    for (const [channel, notes] of channels) {
      const label = name || `Track ${track}`;
      midi.parts.push({ name: channels.size > 1 ? `${label}, channel ${channel + 1}` : label, notes, sung });
    }
    track++;
  }
  if (midi.parts.length === 0) throw new Error("This MIDI file has no notes, or only drums.");
  // Karaoke files (.kar) keep the lyrics in plain texts, and mark theirs with "@" texts.
  if (midi.lyrics.length === 0 && texts.some((t) => t.text.startsWith("@"))) {
    midi.lyrics = texts.filter((t) => !t.text.startsWith("@"));
  }
  for (const list of [midi.tempos, midi.meters, midi.lyrics]) list.sort((a, b) => a.at - b.at);
  return midi;
}

/** The tune of a part: the top note of a chord, without the notes that play under a longer, higher one. */
function melodyOf(part: Part, quarter: number, scale: number): Note[] {
  const ends = new Array<number>(128).fill(-1);
  const tune: Note[] = [];
  for (const n of [...part.notes].sort((a, b) => a.at - b.at || b.pitch - a.pitch)) {
    ends[n.pitch] = Math.max(ends[n.pitch], n.end);
    if (ends.some((end, pitch) => pitch > n.pitch && end >= n.end && end > n.at)) continue;
    const last = tune.at(-1);
    // Notes this close are one chord, played by hand, if they also sound together. If not, they are a fast run.
    const together =
      last &&
      (n.at === last.at ||
        (n.at - last.at < quarter / 8 &&
          2 * (Math.min(last.end, n.end) - n.at) > Math.min(last.end - last.at, n.end - n.at)));
    if (!together) tune.push({ ...n });
    else if (n.pitch > last.pitch) tune[tune.length - 1] = { ...n, at: last.at };
  }
  let before = -Infinity;
  return tune.map((n) => {
    // Very fast notes can round to the same tick, and each needs its own.
    before = Math.max(Math.round(n.at * scale), before + 1);
    return { pitch: n.pitch, at: before, end: Math.round(n.end * scale) };
  });
}

/** The meter of the whole song. `changes` if it has more than one. */
function meterOf(midi: Midi, notes: Note[]): Meter & { changes: boolean } {
  const end = notes.reduce((last, n) => Math.max(last, n.at + 1, n.end), 0);
  const usable = midi.meters.filter((m) => m.at < end && m.beats > 0 && m.beats <= 64 && m.unit <= 32);
  // A MIDI file is in 4/4 until it sets a meter.
  usable.unshift({ at: 0, beats: 4, unit: 4 });
  // Without the ones that end before the first note.
  const meters = usable.filter((_, i) => !(usable[i + 1]?.at <= notes[0].at));
  const barOf = (m: Meter) => (m.beats * 4 * midi.quarter) / m.unit;
  // Notation programs write a pickup as a short first bar with its own meter: three beats before 4/4 are a bar of 3/4.
  // A real bar of 3/4 looks the same, and is right as a pickup too: every later bar starts where it should.
  if (meters.length > 1) {
    const length = meters[1].at - meters[0].at;
    if (length <= barOf(meters[0]) && length < barOf(meters[1])) meters.shift();
  }
  const [first] = meters;
  return { ...first, changes: meters.some((m) => m.beats !== first.beats || m.unit !== first.unit) };
}

/** The beats of a bar, and how many of the meter's beats each one is: 1, unless the app cannot play that tempo. */
function beatsOf({ beats, unit }: Meter, bpm: number) {
  const inThrees = beats > 3 && beats % 3 === 0 && unit >= 8;
  // Too fast: count several beats as one, such as 6/8 in two.
  for (let size = 2; bpm > MAX_BPM && size <= beats; size++) {
    if (beats % size === 0 && (!inThrees || size % 3 === 0) && bpm / size <= MAX_BPM) {
      return { size, cycle: [beats / size] };
    }
  }
  // Too slow: split each beat.
  let split = 1;
  while (bpm * split < MIN_BPM && beats * split <= 64) split *= 2;
  return { size: 1 / split, cycle: inThrees ? new Array(beats / 3).fill(3 * split) : [beats * split] };
}

/** The lyric at each note, and whether a new line of lyrics starts there. */
function lyricsAt(midi: Midi, tune: Note[], scale: number) {
  const at = tune.map(() => ({ text: "", newLine: false }));
  const spaced = midi.lyrics.some((l) => /\S\s|\s\S/.test(l.text));
  let i = 0;
  let newLine = false;
  for (const l of midi.lyrics) {
    newLine ||= /^[/\\\r\n]/.test(l.text);
    const text = l.text.replace(/^[/\\]|[\r\n\0]/g, "");
    if (text.trim()) {
      const time = l.at * scale;
      while (i + 1 < tune.length && Math.abs(tune[i + 1].at - time) <= Math.abs(tune[i].at - time)) i++;
      at[i].text += /-\s*$/.test(text) ? text.replace(/-\s*$/, "") : spaced ? text : `${text} `;
      at[i].newLine ||= newLine;
      newLine = false;
    }
    newLine ||= /[\r\n]$/.test(l.text);
  }
  return at;
}

const LETTERS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const letter = (pitch: number) => `${LETTERS[pitch % 12]}${Math.floor(pitch / 12) - 1}`;

/** One part as a song without title and id, or null if it fits neither 17 nor 21 keys. */
export function toSong(midi: Midi, part: Part): Pick<Song, "tuning" | "skipped" | "timing" | "lines"> | null {
  const meter = meterOf(midi, part.notes);
  // A MIDI file plays at 120 until it sets a tempo.
  const micros = midi.tempos.findLast((t) => t.at <= part.notes[0].at)?.micros || 500_000;
  const meterBpm = (60e6 / micros) * (meter.unit / 4);
  const { size, cycle } = beatsOf(meter, meterBpm);
  const scale = (TICKS_PER_BEAT * meter.unit) / 4 / midi.quarter / size;
  const tune = melodyOf(part, midi.quarter, scale);
  const lyrics = lyricsAt(midi, tune, scale);
  const barTicks = (meter.beats / size) * TICKS_PER_BEAT;
  const origin = Math.round(meter.at * scale);
  const bar = (n: Note) => Math.floor((n.at - origin) / barTicks);

  // A line follows the lyrics, or ends with a bar.
  const enough = lyrics.some((l) => l.newLine) ? 16 : 8;
  const lines: number[][] = [];
  tune.forEach((n, i) => {
    const line = lines.at(-1);
    const newBar = i > 0 && bar(n) !== bar(tune[i - 1]);
    if (!line || lyrics[i].newLine || (newBar && line.length >= enough) || line.length >= 2 * enough) lines.push([i]);
    else line.push(i);
  });

  const notes = lines.map((line) =>
    line.map((i, k) => (k > 0 && bar(tune[i]) !== bar(tune[i - 1]) ? "| " : "") + letter(tune[i].pitch)).join(" "),
  );
  const sargam = notes.map(fromPiano);
  // Only pitches far below hearing have no octave digit.
  const tab = sargam.includes(null)
    ? null
    : (toTab(sargam as string[], MAX_RETUNED, MAX_SKIPPED) ?? toTab(sargam as string[], MAX_RETUNED, MAX_SKIPPED, 21));
  if (!tab) return null;

  const timing: Timing | undefined = meter.changes
    ? undefined
    : {
        bpm: Math.min(Math.max(Math.round(meterBpm / size), MIN_BPM), MAX_BPM),
        ...(!midi.tempos.length && { bpmUnsure: true }),
        cycle,
        start: (((tune[0].at - origin) % barTicks) + barTicks) % barTicks,
      };
  const lasts = (i: number) => {
    const ticks = (tune[i + 1]?.at ?? tune[i].end) - tune[i].at;
    return Math.min(Math.max(ticks, 1), MAX_TICKS);
  };
  return {
    tuning: tab.tuning,
    skipped: tab.skipped,
    ...(timing && { timing }),
    lines: lines.flatMap((line, i) => {
      const lyric = line.map((k) => lyrics[k].text).join("").replace(/\s+/g, " ").trim();
      return [
        ...(lyric ? [{ text: lyric }] : []),
        { text: tab.lines[i].text, notes: true as const, ...(timing && { ticks: line.map(lasts) }) },
      ];
    }),
  };
}

export type Keys = 17 | 21 | 34 | 42;

// In half steps above middle C. Makers of chromatic kalimbas differ, so these are only the notes all should have:
// every half step in the range of 17 or 21 keys.
const HIGHEST = 28;
const lowestOf = (keys: Keys) => (keys === 21 || keys === 42 ? -7 : 0);

/** Whether this kalimba plays every note of the tab, after the retuning it asks for. A chromatic one is not retuned: it has those notes in its other rows. */
export function fits({ tuning, skipped, lines }: Pick<Song, "tuning" | "skipped" | "lines">, keys: Keys): boolean {
  if (skipped) return false;
  const moved = new Map(parseTuning(keys < 34 ? [] : tuning).map((t) => [t.label, t.semitones]));
  return lines.every((line) => !line.notes || tokenizeNoteLine(line.text).every(({ type, value }) => {
    if (type !== "note") return type !== "skip";
    const pitch = semitone(value) + (moved.get(value) ?? 0);
    return pitch >= lowestOf(keys) && pitch <= HIGHEST;
  }));
}

/** The smallest chromatic kalimba that has every note of a part, in some key. */
export function chromaticFor(midi: Midi, part: Part): Keys | undefined {
  const pitches = melodyOf(part, midi.quarter, 1).map((n) => n.pitch);
  const range = Math.max(...pitches) - Math.min(...pitches);
  return ([34, 42] as const).find((keys) => range <= HIGHEST - lowestOf(keys));
}

/** The part that is most likely the melody: named so, or with the lyrics, or else the first that fits. */
export function likelyMelody(midi: Midi): number {
  const score = (p: Part) => (/melod|vocal|voice|lead|sing/i.test(p.name) ? 2 : 0) + (p.sung ? 1 : 0);
  const best = midi.parts.map((_, i) => i).sort((a, b) => score(midi.parts[b]) - score(midi.parts[a]));
  // Converting is slow, so it stops at the first part that fits.
  return best.find((i) => toSong(midi, midi.parts[i])) ?? best[0];
}

/** A song title from a file name. Downloads can hold the extension twice: "Song.mid.mid", "Song.mid (1).mid". */
export const titleOf = (fileName: string) =>
  fileName.replace(/_/g, " ").replace(/\.(midi?|kar)(?![\p{L}\p{N}])/giu, "").trim() || "Untitled";
