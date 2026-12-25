// Where the tune is, and what plays it. Neither is any component's state, or every note would redraw
// every block of the song, and the page would show it late.

import type { File } from "expo-file-system";
import { useSyncExternalStore } from "react";
import type { AudioBuffer } from "react-native-audio-api";

import type { Editor } from "../../editor";
import { type Range, type Tune, type Volumes, decodeRecording, play } from "../../playback";
import type { Pluck } from "../../songs";

/** The tune's seconds, and which note sounded last. */
export const START = { time: 0, index: -1 };
export let tuneAt = START;
const watchers = new Set<() => void>();
export const setTuneAt = (next: typeof START) => {
  tuneAt = next;
  watchers.forEach((tell) => tell());
};
export const watchTune = (tell: () => void) => {
  watchers.add(tell);
  return () => void watchers.delete(tell);
};
/** Something read from where the tune is. Redraws only when that something changes, so pick a plain value. */
export const useTuneAt = <T,>(pick: (at: typeof START) => T): T =>
  useSyncExternalStore(watchTune, () => pick(tuneAt));

export const NO_TUNE: Pluck[] = [];
export const VOLUMES: Volumes = { song: 0.6, kalimba: 1, room: 0.35 };

/** The recording a song can be played over. */
export type Source = { id: string; file: File | null; hasRecording: boolean };

export function createPlayer(editor: Editor) {
  let tune: Tune | null = null;
  let decoded: { id: string; buffer: AudioBuffer } | null = null;
  // Goes up at each play and pause, so a recording that loads late knows it is not wanted.
  let run = 0;
  // Not state: a slider being dragged must not redraw the song.
  let volumes = VOLUMES;
  const pause = () => {
    run += 1;
    tune?.stop();
    tune = null;
    editor.set({ playing: "no" });
  };
  return {
    pause,
    setVolumes(next: Volumes) {
      volumes = next;
      tune?.setVolumes(next);
    },
    /** Plays these notes from `from`, over the recording when the phone has it. */
    async play(source: Source, list: Pluck[], from: number, range: Range, onEnd: () => void) {
      if (!list.length) return;
      pause();
      const mine = run;
      editor.set({ scrolling: false });
      if (source.hasRecording && decoded?.id !== source.id) {
        editor.set({ playing: "loading" });
        try {
          const buffer = await decodeRecording(await source.file!.arrayBuffer());
          decoded = { id: source.id, buffer };
        } catch {
          // The notes still play, without the song under them.
        }
        if (mine !== run) return;
      }
      editor.set({ playing: "yes" });
      setTuneAt({ time: from, index: -1 });
      tune = play(
        list,
        from,
        decoded?.id === source.id ? decoded.buffer : null,
        volumes,
        (time, index) => setTuneAt({ time, index }),
        onEnd,
        // A call or an alarm.
        pause,
        range,
      );
    },
  };
}
export type Player = ReturnType<typeof createPlayer>;
