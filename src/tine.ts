/**
 * The sound of one kalimba tine, as samples from -1.5 to 1.5: the note, the out-of-tune
 * overtones of a clamped metal bar, the nail leaving the tine and the knock of the box.
 */
/** The longest a tine sounds, in seconds. */
export const RING = 2.5;

export function tine(hz: number, rate: number): Float32Array<ArrayBuffer> {
  // Low tines ring longer.
  const ring = Math.max(0.35, Math.min(2.4, 1.15 * (440 / hz) ** 0.55));
  const out = new Float32Array(Math.round(Math.min(RING, ring * 3) * rate));
  // Each overtone: pitch, level and ring, all relative to the note.
  for (const [ratio, level, decay] of [
    [1, 1, 1],
    [2, 0.09, 0.45],
    [3.01, 0.03, 0.25],
    [5.42, 0.16, 0.13],
    [9.1, 0.035, 0.05],
    [14.8, 0.03, 0.028],
  ]) {
    const f = hz * ratio;
    if (f > rate * 0.45) continue;
    const phase = Math.random() * 0.3;
    // Seven time constants down is silence, so the short overtones cost little.
    const n = Math.min(out.length, Math.round(7 * ring * decay * rate));
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      out[i] +=
        level *
        Math.exp(-t / (ring * decay)) *
        Math.sin(2 * Math.PI * f * t + phase);
    }
  }
  const beat = Math.random() * 6;
  const rise = Math.round(0.0012 * rate);
  const fade = Math.round(0.05 * rate);
  let nail = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    // The slow beat between the tine and the box.
    out[i] *=
      1 + 0.05 * Math.sin(2 * Math.PI * 4.6 * t + beat) * Math.exp(-t / 1.5);
    if (t < 0.2) {
      // Noise through a small filter, so the nail is a tick and not a hiss.
      nail += ((Math.random() * 2 - 1) * Math.exp(-t / 0.0022) - nail) / 3;
      out[i] +=
        0.25 * nail +
        0.13 * Math.exp(-t / 0.022) * Math.sin(2 * Math.PI * 185 * t);
    }
    if (i < rise) out[i] *= i / rise;
    if (i >= out.length - fade) out[i] *= (out.length - i) / fade;
  }
  return out;
}

/** What one click sounds like in a small room: a fading wash of echoes, for the reverb. */
export function room(rate: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.round(1.2 * rate));
  let smooth = 0;
  let energy = 0;
  // The first echo takes a moment to come back from the wall.
  for (let i = Math.round(0.016 * rate); i < out.length; i++) {
    smooth +=
      ((Math.random() * 2 - 1) * Math.exp(-i / rate / 0.4) - smooth) / 3;
    out[i] = smooth;
    energy += smooth * smooth;
  }
  // The same loudness whatever the noise came out as.
  const scale = 1 / Math.sqrt(energy);
  for (let i = 0; i < out.length; i++) out[i] *= scale;
  return out;
}
