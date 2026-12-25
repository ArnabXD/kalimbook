import {
  type AudioBuffer,
  AudioContext,
  type GainNode,
  AudioManager,
  decodeAudioData,
} from "react-native-audio-api";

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

// One sound for each pitch, made the first time it is played and kept for the next song.
const tines = new Map<number, AudioBuffer>();
function tineOf(ctx: AudioContext, hz: number): AudioBuffer {
  let buffer = tines.get(hz);
  if (!buffer) {
    const samples = tine(hz, RATE);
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

function open(): AudioContext {
  // The tuner leaves iOS set up for recording, which plays nothing.
  AudioManager.setSystemOptions({
    ios: { category: "playback", mode: "default", options: [] },
  });
  const ctx = new AudioContext({ sampleRate: RATE });
  // A first sound should start the output by itself, but did not when a block was played.
  ctx.resume().catch(() => {});
  return ctx;
}

// For single notes while no tune plays, kept open between them.
let finger: AudioContext | undefined;
// The tune being played. Single notes go through it, to sound as its own notes do and to open no second output.
let live: { ctx: AudioContext; out: GainNode } | undefined;

/** Sounds one tine now, as a tap on the kalimba in the editor. */
export function pluck(hz: number): void {
  const ctx = live?.ctx ?? (finger ??= open());
  const source = ctx.createBufferSource();
  source.buffer = tineOf(ctx, hz);
  if (live) source.connect(live.out);
  else {
    const level = ctx.createGain();
    level.gain.value = 0.4;
    source.connect(level);
    level.connect(ctx.destination);
  }
  source.start();
}

/** Lets go of the sound output that `pluck` holds. */
export function rest(): void {
  void finger?.close();
  finger = undefined;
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
  { until = Infinity, rate = 1 }: Range = {},
): Tune {
  rest();
  const ctx = open();
  const song = ctx.createGain();
  const kalimba = ctx.createGain();
  // The song and several ringing notes together go past full volume, which crackles.
  // Everything is halved on the way in, so the limiter sees peaks up to twice full volume.
  const mix = ctx.createGain();
  mix.gain.value = 0.5;
  const limiter = ctx.createWaveShaper();
  limiter.curve = LIMIT;
  song.connect(mix);
  kalimba.connect(mix);
  mix.connect(limiter);
  limiter.connect(ctx.destination);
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
  }

  // Under the gain the user sets, so chords of ringing notes stay clear of the limit.
  const level = ctx.createGain();
  level.gain.value = 0.25;
  level.connect(kalimba);
  const mine = { ctx, out: level };
  live = mine;
  // The room: the same notes again as a soft tail of echoes.
  const reverb = ctx.createConvolver();
  reverb.normalize = false;
  reverb.buffer = roomOf(ctx);
  const wet = ctx.createGain();
  const setVolumes = (v: Volumes) => {
    song.gain.value = v.song;
    kalimba.gain.value = v.kalimba;
    wet.gain.value = v.room * 0.8;
  };
  setVolumes(volumes);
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
    void ctx.close();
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
