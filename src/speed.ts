import { TICKS_PER_BEAT } from "./library";

/** Play along speeds, in percent. The middle of the slider is the song's own speed. */
const SLOWEST = 25;
const FASTEST = 200;
export const SPEED_STEP = 5;

export const clampSpeed = (speed: number) => Math.min(FASTEST, Math.max(SLOWEST, speed));

/** The speed at a place on the slider, from 0 to 1. */
export function speedAt(place: number): number {
  const speed =
    place < 0.5
      ? SLOWEST + (100 - SLOWEST) * 2 * place
      : 100 + (FASTEST - 100) * (2 * place - 1);
  return clampSpeed(Math.round(speed / SPEED_STEP) * SPEED_STEP);
}

/** The place of a speed on the slider, from 0 to 1. */
export const placeOf = (speed: number) =>
  speed < 100
    ? (speed - SLOWEST) / (100 - SLOWEST) / 2
    : 0.5 + (speed - 100) / (FASTEST - 100) / 2;

/** The spacing of the notes and the sound both go by this. `speed` is in percent. */
export const ticksPerSecond = (bpm: number, speed: number) =>
  (bpm * (speed / 100) * TICKS_PER_BEAT) / 60;

/** Seconds of notes to see ahead of the line, whatever the tempo and the height of the screen. */
const SEEN_AHEAD = 2.5;
const MAX_PX_PER_TICK = 3;

/** How far apart the falling notes are drawn. */
export const scaleOf = (height: number, perSecond: number) =>
  Math.min(MAX_PX_PER_TICK, height / (SEEN_AHEAD * perSecond));
