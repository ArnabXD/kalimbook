import {
  type AudioBuffer,
  AudioContext,
  type GainNode,
  AudioManager,
  decodeAudioData,
} from "react-native-audio-api";
import { Platform } from "react-native";

import type { Pluck } from "./songs";
import { RING, room, tine } from "./tine";

// Half the usual rate: a whole song is held in memory, and this is only to play along with.
const RATE = 24000;

// Leaves sound alone up to 70% of full volume, and bends anything louder to stay under 100%.
const LIMIT = Float32Array.from({ length: 2049 }, (_, i) => {
  const x = (i / 1024 - 1) * 2;
  const loud = Math.abs(x);
  return loud <= 0.7
    ? x
    : Math.sign(x) * (0.7 + 0.3 * Math.tanh((loud - 0.7) / 0.3));
});

// One sound for each pitch, made once and kept for the next song.
const tines = new Map<number, AudioBuffer>();
// Made ahead, before there is an output to give it to.
const made = new Map<number, Float32Array<ArrayBuffer>>();
/** Makes a pitch's sound ahead of its first tap, without opening the sound output. */
export function warm(hz: number): void {
  if (!tines.has(hz) && !made.has(hz)) made.set(hz, tine(hz, RATE));
}
function tineOf(ctx: AudioContext, hz: number): AudioBuffer {
  let buffer = tines.get(hz);
  if (!buffer) {
    const samples = made.get(hz) ?? tine(hz, RATE);
    made.delete(hz);
    buffer = ctx.createBuffer(1, samples.length, RATE);
    buffer.copyToChannel(samples, 0);
    tines.set(hz, buffer);
  }
  return buffer;
}

// The room the kalimba is heard in, made at the first play.
let echoes: AudioBuffer | undefined;
function roomOf(ctx: AudioContext): AudioBuffer {
  if (!echoes) {
    const samples = room(RATE);
    echoes = ctx.createBuffer(1, samples.length, RATE);
    echoes.copyToChannel(samples, 0);
  }
  return echoes;
}

/** Each from 0 to 1. `room` is how much reverb the kalimba gets. */
export type Volumes = { song: number; kalimba: number; room: number };
/** `until`: where to stop, in seconds of the tune. `rate`: the speed, 1 as recorded. */
export type Range = { until?: number; rate?: number };

// How long a volume takes to reach zero, so that stopping does not click.
const FADE = 0.03;

// One output for the app: plays, loops and single notes. Suspended when nothing sounds, as an
// output that stays running keeps a thread busy.
let output: { ctx: AudioContext; limiter: ReturnType<AudioContext["createWaveShaper"]> } | undefined;
let idle: ReturnType<typeof setTimeout> | undefined;
// When the last single note will have rung out.
let rung = 0;
// The tune being played. Single notes go through it, to sound as its own notes do.
let live: { out: GainNode; interrupt: () => void } | undefined;
// Where single notes go while no tune plays.
let finger: GainNode | undefined;
// Whether the app has asked to be told of calls and alarms. On Android that takes the audio focus.
let focused = false;

/** The output, ready to sound. */
function wake() {
  // The tuner leaves iOS set up for recording, which plays nothing.
  AudioManager.setSystemOptions({
    ios: { category: "playback", mode: "default", options: [] },
  });
  if (!output) {
    const ctx = new AudioContext({ sampleRate: RATE });
    const limiter = ctx.createWaveShaper();
    limiter.curve = LIMIT;
    limiter.connect(ctx.destination);
    output = { ctx, limiter };
    // A call or an alarm: stop, and do not start again by itself.
    AudioManager.addSystemEventListener("interruption", (event) => {
      if (event.type === "began") live?.interrupt();
    });
  }
  clearTimeout(idle);
  // A first sound should start the output by itself, but did not when a block was played.
  output.ctx.resume().catch(() => {});
  return output;
}

/** Suspends the output once nothing is left to sound. */
function doze(): void {
  clearTimeout(idle);
  idle = setTimeout(
    () => {
      if (live) return;
      if (focused) AudioManager.observeAudioInterruptions(false);
      focused = false;
      output?.ctx.suspend().catch(() => {});
    },
    Math.max(300, rung - Date.now()),
  );
}

/** Ramps a gain to nothing, then takes it out of the output. */
function fadeOut(ctx: AudioContext, gain: GainNode): void {
  const now = ctx.currentTime;
  gain.gain.setValueAtTime(gain.gain.value, now);
  gain.gain.linearRampToValueAtTime(0, now + FADE);
  // Well after the ramp: the audio clock runs a little behind this one.
  setTimeout(() => gain.disconnect(), 200);
}

/** Sounds one tine, as a tap on the kalimba in the editor. */
export function pluck(hz: number): void {
  // Making a sound takes a while: the tap is shown first.
  if (tines.has(hz) || made.has(hz)) sound(hz);
  else setTimeout(() => sound(hz));
}

function sound(hz: number): void {
  const { ctx } = wake();
  const source = ctx.createBufferSource();
  source.buffer = tineOf(ctx, hz);
  if (live) source.connect(live.out);
  else {
    if (!finger) {
      finger = ctx.createGain();
      finger.gain.value = 0.4;
      finger.connect(ctx.destination);
    }
    source.connect(finger);
    rung = Date.now() + (RING + 1) * 1000;
    doze();
  }
  source.start();
}

/** Stops the single notes still ringing. */
export function rest(): void {
  if (finger && output) fadeOut(output.ctx, finger);
  finger = undefined;
  rung = 0;
  if (output && !live) doze();
}

export type Tune = { stop: () => void; setVolumes: (volumes: Volumes) => void };

export const decodeRecording = (bytes: ArrayBuffer) =>
  decodeAudioData(bytes, RATE);

/**
 * Plays the notes from `from` seconds, over the recording if there is one. `onTick` gets
 * the time and the index of the last note sounded (-1 before the first), each time the
 * note or the second changes. `onEnd` is called when the tune is over.
 */
export function play(
  plucks: Pluck[],
  from: number,
  recording: AudioBuffer | null,
  volumes: Volumes,
  onTick: (time: number, index: number) => void,
  onEnd: () => void,
  onInterrupt: () => void,
  { until = Infinity, rate = 1 }: Range = {},
): Tune {
  rest();
  const { ctx, limiter } = wake();
  if (!focused) {
    AudioManager.observeAudioInterruptions(Platform.OS === "android" ? "gainTransient" : true);
    focused = true;
  }
  // What this play has started, to stop with it.
  const sources: ReturnType<AudioContext["createBufferSource"]>[] = [];
  const song = ctx.createGain();
  const kalimba = ctx.createGain();
  // The song and several ringing notes together go past full volume, which crackles.
  // Everything is halved on the way in, so the limiter sees peaks up to twice full volume.
  const mix = ctx.createGain();
  mix.gain.value = 0.5;
  song.connect(mix);
  kalimba.connect(mix);
  mix.connect(limiter);
  // When the tune's zero is, on the audio clock.
  const start = ctx.currentTime + 0.2 - from / rate;
  if (recording && from < recording.duration) {
    // Slowed down, the song keeps its pitch, to find its notes on a kalimba.
    const source =
      rate === 1 ? ctx.createBufferSource() : ctx.createBufferSource({ pitchCorrection: true });
    source.buffer = recording;
    source.playbackRate.value = rate;
    source.connect(song);
    source.start(start + from / rate, from);
    sources.push(source);
  }

  // Under the gain the user sets, so chords of ringing notes stay clear of the limit.
  const level = ctx.createGain();
  level.gain.value = 0.25;
  level.connect(kalimba);
  const mine = { out: level, interrupt: onInterrupt };
  live = mine;
  // The room: the same notes again as a soft tail of echoes.
  const reverb = ctx.createConvolver();
  reverb.normalize = false;
  reverb.buffer = roomOf(ctx);
  const wet = ctx.createGain();
  song.gain.value = volumes.song;
  kalimba.gain.value = volumes.kalimba;
  wet.gain.value = volumes.room * 0.8;
  const setVolumes = (v: Volumes) => {
    // Eased in, or each step of a slider clicks.
    const now = ctx.currentTime;
    song.gain.setTargetAtTime(v.song, now, FADE / 2);
    kalimba.gain.setTargetAtTime(v.kalimba, now, FADE / 2);
    wet.gain.setTargetAtTime(v.room * 0.8, now, FADE / 2);
  };
  level.connect(reverb);
  reverb.connect(wet);
  wet.connect(kalimba);

  const end = Math.min(until, plucks[plucks.length - 1].at + RING);
  let queued = plucks.findIndex((p) => p.at >= from);
  if (queued < 0) queued = plucks.length;
  let heard = -2;
  let second = -1;
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (live === mine) live = undefined;
    clearInterval(timer);
    fadeOut(ctx, mix);
    // Those not yet started never do.
    sources.forEach((source) => source.stop(ctx.currentTime + FADE));
    doze();
  };
  const timer = setInterval(() => {
    // In the tune's own seconds, which pass slower than the clock's at a slow speed.
    const now = (ctx.currentTime - start) * rate;
    // Handed to the audio clock half a second early, so a late timer cannot delay a note.
    for (; queued < plucks.length; queued++) {
      const { at, hz } = plucks[queued];
      if (at >= until || at >= now + 0.5 * rate) break;
      const source = ctx.createBufferSource();
      source.buffer = tineOf(ctx, hz);
      source.connect(level);
      source.start(start + at / rate);
      sources.push(source);
      // The older ones have rung out.
      if (sources.length > 64) sources.splice(1, 1);
    }
    // The phone plays a sound a little after the audio clock says, so the page waits too.
    const shown = now - (ctx.outputLatency || 0) * rate;
    let i = Math.max(heard, -1);
    while (i + 1 < plucks.length && plucks[i + 1].at <= shown) i++;
    if (i !== heard || Math.floor(shown) !== second) {
      heard = i;
      second = Math.floor(shown);
      onTick(Math.max(from, shown), i);
    }
    if (now > end) {
      stop();
      onEnd();
    }
  }, 20);
  return { stop, setVolumes };
}
