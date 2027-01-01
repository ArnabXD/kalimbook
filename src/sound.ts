import {
  type AudioBuffer,
  type AudioContext,
  AudioManager,
  type BaseAudioContext,
  OfflineAudioContext,
} from "react-native-audio-api";

import { semitone } from "./songs";

function tone(ctx: BaseAudioContext, freq: number, level: number, at: number, seconds: number) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(level, at + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  gain.connect(ctx.destination);
  const wave = ctx.createOscillator();
  wave.frequency.value = freq;
  wave.connect(gain);
  wave.start(at);
  wave.stop(at + seconds);
}

const plucks = new Map<number, Promise<AudioBuffer>>();

/**
 * The sound of a tine, made once and kept: making it live for each note takes most of a slow
 * phone's processor and the sound breaks up. `bend` is how many half steps the tine is off from
 * a kalimba in C.
 */
export function pluckOf(tine: string, bend: number): Promise<AudioBuffer> {
  const steps = semitone(tine) + bend;
  let sound = plucks.get(steps);
  if (!sound) {
    const rate = AudioManager.getDevicePreferredSampleRate();
    const seconds = 2.6 - steps / 20;
    const ctx = new OfflineAudioContext(1, Math.ceil(seconds * rate), rate);
    const freq = 261.63 * 2 ** (steps / 12);
    // The same tine sound as on the landing page, in site/kalimba.js.
    tone(ctx, freq, 0.3, 0, seconds);
    tone(ctx, freq * 2, 0.03, 0, 0.9);
    tone(ctx, freq * 6.27, 0.03, 0, 0.12);
    sound = ctx.startRendering();
    sound.catch(() => plucks.delete(steps));
    plucks.set(steps, sound);
  }
  return sound;
}

export function play(ctx: AudioContext, sound: AudioBuffer, at: number) {
  const source = ctx.createBufferSource();
  source.buffer = sound;
  source.connect(ctx.destination);
  source.start(at);
}

export const click = (ctx: AudioContext, strong: boolean, at: number) =>
  tone(ctx, strong ? 1600 : 1100, 0.15, at, 0.05);
