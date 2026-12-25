import {
  type AudioBuffer,
  AudioContext,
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
): Tune {
  // The tuner leaves iOS set up for recording, which plays nothing.
  AudioManager.setSystemOptions({
    ios: { category: "playback", mode: "default", options: [] },
  });
  const ctx = new AudioContext({ sampleRate: RATE });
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
  const start = ctx.currentTime + 0.2 - from;
  if (recording && from < recording.duration) {
    const source = ctx.createBufferSource();
    source.buffer = recording;
    source.connect(song);
    source.start(start + from, from);
  }

  // Under the gain the user sets, so chords of ringing notes stay clear of the limit.
  const level = ctx.createGain();
  level.gain.value = 0.25;
  level.connect(kalimba);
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

  const end = plucks[plucks.length - 1].at + RING;
  let queued = plucks.findIndex((p) => p.at >= from);
  if (queued < 0) queued = plucks.length;
  let heard = -2;
  let second = -1;
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    void ctx.close();
  };
  const timer = setInterval(() => {
    const now = ctx.currentTime - start;
    // Handed to the audio clock half a second early, so a late timer cannot delay a note.
    for (; queued < plucks.length && plucks[queued].at < now + 0.5; queued++) {
      const { at, hz } = plucks[queued];
      const source = ctx.createBufferSource();
      source.buffer = tineOf(ctx, hz);
      source.connect(level);
      source.start(start + at);
    }
    // The phone plays a sound a little after the audio clock says, so the page waits too.
    const shown = now - (ctx.outputLatency || 0);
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
