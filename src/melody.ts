// Sung audio -> the notes of a kalimba tab, using the RMVPE pitch model. Ported from a Python prototype checked by ear.
import { fromWestern } from "../skills/kalimba-library/scripts/tab";
import type { Tab } from "./library";
import { plucksOf } from "./songs";

export const SAMPLE_RATE = 16000;
const HOP = 160; // 10 ms per frame
const CHUNK = 30 * SAMPLE_RATE;
const N_FFT = 1024;
const N_MELS = 128;
const BINS = 360;
const THRESHOLD = 0.4; // confidence below this = nobody singing
// The settings below were picked against singing written down by hand (Vocadito) and timed lyrics (JamendoLyrics).
const SURE = 0.6; // below this a note is more often an instrument than the singer
const CHANGE = 8; // how far off, in semitones times frames, the voice must be to count as a new note
const APART = 15; // frames between two notes: faster is hard to play
const LOWEST = 23; // MIDI, just under the lowest pitch the model hears
const PITCHES = 76;
const MIN_NOTE = 9; // frames
const DIP = 2; // frames a voice leaves its note between two syllables
const HELD = 25; // frames until a tine has faded enough to be played again for a smaller dip
const MERGE_GAP = 5;
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MAX_LEAD = 20;
const PHRASE_GAP = 60;
const SPAN = 28; // semitones from the lowest to the highest tine of 17 keys

/** `start` and `end` are frames. */
export type Note = { start: number; end: number; midi: number };
/** For each frame, the Hz sung, 0 where nobody sings, and how sure the model is, 0 to 1. */
export type Track = { f0: number[]; sure: number[] };

const WINDOW = Float64Array.from(
  { length: N_FFT },
  (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N_FFT),
);
const COS = Float64Array.from({ length: N_FFT / 2 }, (_, i) =>
  Math.cos((-2 * Math.PI * i) / N_FFT),
);
const SIN = Float64Array.from({ length: N_FFT / 2 }, (_, i) =>
  Math.sin((-2 * Math.PI * i) / N_FFT),
);
const REVERSED = Uint16Array.from({ length: N_FFT }, (_, i) => {
  let r = 0;
  for (let b = 1; b < N_FFT; b <<= 1) r = (r << 1) | (i & b ? 1 : 0);
  return r;
});

/** librosa's HTK mel filters with Slaney normalisation, each kept from its first non-zero FFT bin. */
const FILTERS = (() => {
  const mel = (hz: number) => 2595 * Math.log10(1 + hz / 700);
  const [low, high] = [mel(30), mel(8000)];
  const edges = Array.from(
    { length: N_MELS + 2 },
    (_, i) =>
      700 * (10 ** ((low + ((high - low) * i) / (N_MELS + 1)) / 2595) - 1),
  );
  return Array.from({ length: N_MELS }, (_, m) => {
    const [a, b, c] = edges.slice(m, m + 3);
    const weights: number[] = [];
    let from = 0;
    for (let k = 0; k <= N_FFT / 2; k++) {
      const hz = (k * SAMPLE_RATE) / N_FFT;
      const w = Math.min((hz - a) / (b - a), (c - hz) / (c - b));
      if (w <= 0) continue;
      if (!weights.length) from = k;
      weights.push((w * 2) / (c - a));
    }
    return { from, weights };
  });
})();

/** In-place radix-2 FFT of N_FFT points, already in bit-reversed order. */
function fft(re: Float64Array, im: Float64Array): void {
  for (let size = 2; size <= N_FFT; size *= 2) {
    const half = size / 2;
    const step = N_FFT / size;
    for (let start = 0; start < N_FFT; start += size) {
      for (let k = 0; k < half; k++) {
        const i = start + k;
        const j = i + half;
        const r = re[j] * COS[k * step] - im[j] * SIN[k * step];
        const m = re[j] * SIN[k * step] + im[j] * COS[k * step];
        re[j] = re[i] - r;
        im[j] = im[i] - m;
        re[i] += r;
        im[i] += m;
      }
    }
  }
}

/** Log-mel [128, frames] row by row, zero-padded to a multiple of 32 frames as the model needs. */
export async function melSpectrogram(
  audio: Float32Array,
  pause?: () => Promise<void>,
) {
  let x = audio;
  if (x.length < N_FFT) (x = new Float32Array(N_FFT)).set(audio);
  const count = Math.floor(x.length / HOP) + 1;
  const frames = Math.ceil(count / 32) * 32;
  const data = new Float32Array(N_MELS * frames);
  const re = new Float64Array(N_FFT);
  const im = new Float64Array(N_FFT);
  const magnitude = new Float64Array(N_FFT / 2 + 1);
  for (let t = 0; t < count; t++) {
    if (pause && t % 50 === 0) await pause();
    for (let i = 0; i < N_FFT; i++) {
      // Centred frames, mirrored at both ends.
      let j = t * HOP + i - N_FFT / 2;
      if (j < 0) j = -j;
      else if (j >= x.length) j = 2 * x.length - 2 - j;
      re[REVERSED[i]] = x[j] * WINDOW[i];
    }
    im.fill(0);
    fft(re, im);
    for (let k = 0; k < magnitude.length; k++)
      magnitude[k] = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
    for (let m = 0; m < N_MELS; m++) {
      const { from, weights } = FILTERS[m];
      let sum = 0;
      for (let k = 0; k < weights.length; k++)
        sum += weights[k] * magnitude[from + k];
      data[m * frames + t] = Math.log(Math.max(sum, 1e-5));
    }
  }
  return { data, frames };
}

/** The model's [frames, 360] salience -> the pitch of each frame. */
export function decodeSalience(
  salience: Float32Array,
  frames: number,
): Track {
  const sure: number[] = [];
  const f0 = Array.from({ length: frames }, (_, t) => {
    const row = salience.subarray(t * BINS, (t + 1) * BINS);
    let peak = 0;
    for (let i = 1; i < BINS; i++) if (row[i] > row[peak]) peak = i;
    sure.push(row[peak]);
    if (row[peak] <= THRESHOLD) return 0;
    let sum = 0;
    let total = 0;
    for (
      let i = Math.max(0, peak - 4);
      i <= Math.min(BINS - 1, peak + 4);
      i++
    ) {
      sum += row[i] * (20 * i + 1997.3794084376191);
      total += row[i];
    }
    return 10 * 2 ** (sum / total / 1200);
  });
  return { f0, sure };
}

/** The pitch per 10 ms of the whole song, running the model on one 30 s chunk at a time. */
export async function f0Track(
  audio: Float32Array,
  runModel: (mel: Float32Array, frames: number) => Promise<Float32Array>,
  onProgress?: (done: number) => void,
  pause?: () => Promise<void>,
): Promise<Track> {
  const track: Track = { f0: [], sure: [] };
  for (let a = 0; a < audio.length; a += CHUNK) {
    onProgress?.(a / audio.length);
    const part = audio.subarray(a, a + CHUNK);
    const count =
      a + CHUNK >= audio.length
        ? Math.floor(part.length / HOP) + 1
        : CHUNK / HOP;
    const mel = await melSpectrogram(part, pause);
    const { f0, sure } = decodeSalience(
      await runModel(mel.data, mel.frames),
      count,
    );
    for (const hz of f0) track.f0.push(hz);
    for (const x of sure) track.sure.push(x);
  }
  onProgress?.(1);
  return track;
}

const sorted = (values: number[]) => [...values].sort((a, b) => a - b);

/** The steadiest tune that stays near the sung pitches: a change of note costs `CHANGE`, being off costs by how far. */
function steady(pitches: number[], sure: number[]): number[] {
  let cost = new Float64Array(PITCHES);
  const from = pitches.map((pitch, t) => {
    let best = 0;
    for (let p = 1; p < PITCHES; p++) if (cost[p] < cost[best]) best = p;
    const back = new Uint8Array(PITCHES);
    const next = new Float64Array(PITCHES);
    for (let p = 0; p < PITCHES; p++) {
      const moves = cost[best] + CHANGE < cost[p];
      back[p] = moves ? best : p;
      // Two semitones off is as wrong as any more, so that a slip of an octave costs no extra.
      next[p] =
        (moves ? cost[best] + CHANGE : cost[p]) +
        sure[t] * Math.min(2, Math.abs(pitch - LOWEST - p));
    }
    cost = next;
    return back;
  });
  let p = cost.indexOf(Math.min(...cost));
  const path = new Array<number>(pitches.length);
  for (let t = pitches.length - 1; t >= 0; t--) {
    path[t] = LOWEST + p;
    p = from[t][p];
  }
  return path;
}

/** Adds a note, or makes the last one longer if this is the same note going on. */
function join(notes: Note[], note: Note): void {
  const last = notes[notes.length - 1];
  if (last?.midi === note.midi && note.start - last.end < MERGE_GAP)
    last.end = note.end;
  else notes.push(note);
}

/** A note played again where the voice dips from it and comes back: a tine fades, so one long note sounds empty. */
function syllables(note: Note, pitches: number[]): Note[] {
  const out = [{ ...note }];
  // Not yet on the note: the slide into it is no dip.
  let away = -Infinity;
  for (let t = note.start; t < note.end; t++) {
    const last = out[out.length - 1];
    if (Math.abs(pitches[t] - note.midi) > (t - last.start < HELD ? 1 : 0.5)) {
      away++;
      continue;
    }
    if (away >= DIP && t - last.start >= APART && note.end - t >= MIN_NOTE) {
      last.end = t;
      out.push({ ...note, start: t });
    }
    away = 0;
  }
  return out;
}

export function toNotes({ f0, sure }: Track): Note[] {
  const midi = f0.map((hz) => (hz > 0 ? 69 + 12 * Math.log2(hz / 440) : 0));
  const off = sorted(midi.filter((m) => m > 0).map((m) => m - Math.round(m)));
  if (!off.length) return [];
  // shortcut: a plain median wraps when a song sits ~50 cents off, use a circular mean if that shows up
  const tuning = (off[(off.length - 1) >> 1] + off[off.length >> 1]) / 2;

  const pitches = midi.map((m) => m - tuning);
  const sung: Note[] = [];
  for (let a = 0; a < f0.length; a++) {
    if (!f0[a]) continue;
    let b = a;
    while (b < f0.length && f0[b]) b++;
    steady(pitches.slice(a, b), sure.slice(a, b)).forEach((pitch, i) =>
      join(sung, { start: a + i, end: a + i + 1, midi: pitch }),
    );
    a = b;
  }

  const held = sung.filter((n) => n.end - n.start >= MIN_NOTE);
  // A singer slides into a note, and the slide was dropped above as a blip: the note
  // starts where the slide did, or the kalimba plays after the voice.
  held.forEach((note, i) => {
    const floor = Math.max(held[i - 1]?.end ?? 0, note.start - MAX_LEAD);
    while (note.start > floor && f0[note.start - 1]) note.start--;
  });

  const notes: Note[] = [];
  for (const note of held) {
    if (sorted(sure.slice(note.start, note.end))[(note.end - note.start) >> 1] < SURE)
      continue;
    // Of two notes too close to play, the longer is the tune and the other is on the way to it.
    const last = notes[notes.length - 1];
    if (last && note.start - last.start < APART) {
      if (note.end - note.start <= last.end - last.start) continue;
      note.start = last.start;
      notes.pop();
    }
    join(notes, note);
  }
  return notes.flatMap((note) => syllables(note, pitches));
}

/** A new line after 0.6 s without singing. */
export function toPhrases(notes: Note[], f0: number[]): Note[][] {
  const out: Note[][] = [];
  for (const note of notes) {
    const line = out[out.length - 1];
    let silent = 0;
    let longest = 0;
    for (
      let t = line?.[line.length - 1].end ?? note.start;
      t < note.start;
      t++
    ) {
      silent = f0[t] ? 0 : silent + 1;
      longest = Math.max(longest, silent);
    }
    if (!line || longest > PHRASE_GAP) out.push([note]);
    else line.push(note);
  }
  return out;
}

/**
 * Keeps the notes of the one major scale that holds most of them, so the tab plays on a
 * kalimba as it is, with no tine to retune, and folds leaps back towards the note before.
 * Lines left with fewer than 3 notes are dropped: they are mostly noise.
 */
export function clean(phrases: Note[][]): Note[][] {
  const all = phrases.flat().map((n) => n.midi);
  const count = new Map<number, number>();
  for (const m of all) count.set(m % 12, (count.get(m % 12) ?? 0) + 1);
  const scales = Array.from(
    { length: 12 },
    (_, root) => new Set(MAJOR.map((step) => (root + step) % 12)),
  );
  const held = (scale: Set<number>) =>
    [...count].reduce((sum, [pc, n]) => sum + (scale.has(pc) ? n : 0), 0);
  const scale = scales.reduce((best, s) => (held(s) > held(best) ? s : best));
  // The median, so a stray first note can't set the octave.
  let prev = sorted(all)[all.length >> 1];
  return phrases.flatMap((line) => {
    const kept = line.flatMap((note) => {
      let { midi } = note;
      if (!scale.has(midi % 12)) return [];
      while (midi - prev > 9) midi -= 12;
      while (prev - midi > 9) midi += 12;
      prev = midi;
      return [{ ...note, midi }];
    });
    return kept.length >= 3 ? [kept] : [];
  });
}

/** Moves notes outside the `SPAN` semitones from `low` into them by octaves. */
export const fold = (phrases: Note[][], low: number): Note[][] =>
  phrases.map((line) =>
    line.map((note) => {
      let { midi } = note;
      while (midi < low) midi += 12;
      while (midi > low + SPAN) midi -= 12;
      return { ...note, midi };
    }),
  );

/** Where a 17-key range can start, the one holding the most notes first. */
export function windows(phrases: Note[][]): number[] {
  const all = phrases.flat().map((n) => n.midi);
  if (!all.length) return [];
  const [min, max] = [Math.min(...all), Math.max(...all)];
  const held = (low: number) =>
    all.filter((m) => m >= low && m <= low + SPAN).length;
  return Array.from({ length: max - min + SPAN + 1 }, (_, i) => min - SPAN + i)
    .map((low) => [low, held(low)])
    .sort((a, b) => b[1] - a[1])
    .map(([low]) => low);
}

const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
export const noteName = (midi: number) =>
  `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;

/**
 * The tab of cleaned phrases, with each note's start time. Null if the tune does not fit 17 keys.
 * `shift`: how many semitones the tab is above the singing, as it is moved to a key that fits.
 */
export function toSongTab(phrases: Note[][]): (Tab & { shift: number }) | null {
  const tried = new Set<string>();
  // The fullest window may not line up with any key, so try the next ones.
  for (const low of windows(phrases)) {
    const folded = fold(phrases, low);
    const text = folded
      .map((line) => line.map((n) => noteName(n.midi)).join(" "))
      .join("\n");
    if (tried.has(text)) continue;
    tried.add(text);
    const tab = fromWestern(text);
    // The app hides songs with skipped notes, and nobody retunes for a first try, so those don't count as fitting.
    if (!tab || tab.skipped || tab.tuning.length) continue;
    const lines = tab.lines.map((l, i) => ({
      ...l,
      times: phrases[i].map((n) => (n.start * HOP) / SAMPLE_RATE),
    }));
    // The first note as the app will sound it, against the same note as it was sung.
    const [first] = plucksOf(
      [{ type: "phrase", line: 0, notes: lines[0].text, times: lines[0].times }],
      tab.tuning,
      false,
    );
    const shift = Math.round(60 + 12 * Math.log2(first.hz / 261.63)) - folded[0][0].midi;
    return { ...tab, lines, shift };
  }
  return null;
}
