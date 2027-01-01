const MIN_HZ = 160;
const MAX_HZ = 2000;
// shortcut: thresholds set from synthetic tones and one phone's mic (silent room: 0.00004 RMS), adjust if real tines are missed or noise shows a note.
const MIN_RMS = 0.0003;
const MIN_TONALITY = 0.02;
const MIN_PEAK = 0.1;

const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const FLAT_NAMES = ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"];

/** The name of a note, in half steps above any C. */
export const noteName = (steps: number, flats = false) =>
  (flats ? FLAT_NAMES : NAMES)[((steps % 12) + 12) % 12];

/** Text with note names, for a screen reader. */
export const saySigns = (text: string) => text.replaceAll("♯", " sharp").replaceAll("♭", " flat");

/** A note for a screen reader. */
export const sayNote = (name: string, octave: number) => `${saySigns(name)} ${octave}`;

/**
 * Frequency in Hz of the plucked tine, or null for silence and noise.
 * `lowest` and `highest` are the kalimba's own tines: they widen the range, and never narrow it.
 * Uses the spectrum because tine overtones are not whole multiples of the note, which breaks autocorrelation.
 */
export function detectPitch(
  samples: Float32Array,
  sampleRate: number,
  lowest = Infinity,
  highest = 0,
): number | null {
  const n = samples.length;
  const windowed = new Float32Array(n);
  let energy = 0;
  for (let i = 0; i < n; i++) {
    energy += samples[i] * samples[i];
    windowed[i] = samples[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
  }
  if (!(Math.sqrt(energy / n) >= MIN_RMS)) return null;

  // Goertzel: the power of each frequency bin in range.
  const firstBin = Math.floor((Math.min(MIN_HZ, lowest * 0.92) * n) / sampleRate);
  const lastBin = Math.ceil((Math.max(MAX_HZ, highest * 1.09) * n) / sampleRate);
  const power: number[] = [];
  let max = 0;
  for (let bin = firstBin; bin <= lastBin; bin++) {
    const coeff = 2 * Math.cos((2 * Math.PI * bin) / n);
    let s1 = 0;
    let s2 = 0;
    for (let i = 0; i < n; i++) {
      const s = windowed[i] + coeff * s1 - s2;
      s2 = s1;
      s1 = s;
    }
    const p = s1 * s1 + s2 * s2 - coeff * s1 * s2;
    power.push(p);
    if (p > max) max = p;
  }
  if (max < MIN_TONALITY * energy * n) return null;

  // The lowest strong peak is the note; a louder overtone sits above it.
  for (let i = 1; i < power.length - 1; i++) {
    if (
      power[i] > max * MIN_PEAK &&
      power[i] >= power[i - 1] &&
      power[i] > power[i + 1]
    ) {
      const a = Math.log(power[i - 1]);
      const b = Math.log(power[i]);
      const c = Math.log(power[i + 1]);
      const offset = (a - c) / (2 * (a - 2 * b + c));
      return ((firstBin + i + offset) * sampleRate) / n;
    }
  }
  return null;
}

/** Loudness (RMS) of a mic buffer. */
export function loudness(samples: Float32Array): number {
  let energy = 0;
  for (const s of samples) energy += s * s;
  return Math.sqrt(energy / samples.length);
}

const PLUCK_RISE = 1.5;
const PLUCK_READINGS = 6;
const SAME_NOTE_CENTS = 50;

const sameNote = (a: number, b: number) =>
  Math.abs(1200 * Math.log2(a / b)) < SAME_NOTE_CENTS;

/**
 * Follows one plucked note through a stream of readings and drops the rest.
 * A fading tine cannot change note, so a different pitch counts only just after a jump in loudness;
 * otherwise it is room noise showing through. Each reading is held until the next one agrees,
 * because a muted tine cuts its last reading short, which skews it.
 */
export function trackNote() {
  let note: number | null = null;
  let previous: number | null = null;
  let lastLevel = Infinity;
  // Readings left in which a new note may start. Open at first, for a tine that is already ringing.
  let open = PLUCK_READINGS;

  return (freq: number | null, level: number): number | null => {
    open = level > lastLevel * PLUCK_RISE ? PLUCK_READINGS : open - 1;
    lastLevel = level;

    const allowed =
      freq !== null && (open > 0 || (note !== null && sameNote(freq, note)));
    const settled =
      allowed && previous !== null && sameNote(freq, previous)
        ? previous
        : null;
    previous = allowed ? freq : null;
    if (settled !== null) {
      // Once a new note has settled, only another pluck can change it.
      if (note === null || !sameNote(settled, note)) open = 0;
      note = settled;
    }
    return settled;
  };
}

/** Nearest equal-tempered note (A4 = 440 Hz) and how far off it is, in cents. */
export function nearestNote(freq: number, flats = false) {
  const exact = 69 + 12 * Math.log2(freq / 440);
  const midi = Math.round(exact);
  return {
    name: noteName(midi, flats),
    octave: Math.floor(midi / 12) - 1,
    cents: Math.round((exact - midi) * 100),
  };
}
