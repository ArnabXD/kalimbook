import {
  type ComponentRef,
  type RefObject,
  createContext,
  use,
  useSyncExternalStore,
} from "react";
import type { TextInput } from "react-native";

import type { BlockKey, Editor, State, View } from "../../editor";
import type { Line, Song } from "../../library";
import type { Pluck } from "../../songs";
import type { Page } from "./page";
import type { Player, Source } from "./player";

/** What stays the same while the song is open: nothing is redrawn for it. */
export type Screen = {
  original: Song;
  editor: Editor;
  player: Player;
  source: Source;
  page: Page;
  /** The box for the open block's words. */
  wordsRef: RefObject<ComponentRef<typeof TextInput> | null>;
  /** Opens the editor on this block, null for none. */
  startEdit: (id: number | null) => void;
  /** Sounds a tine as this song has it. */
  sound: (tine: string) => void;
  /** How many semitones the notes are moved to sound over the recording. */
  shift: number;
  views: (lines: Line[]) => View;
};

/** The song as it is read: as written, or an octave down. */
export type Reading = {
  shown: Song;
  plucks: Pluck[];
  /** When each timed block starts. */
  starts: Map<BlockKey, number>;
  /** The key of each of `parseSongBlocks`' blocks, to find where a pluck is. */
  keys: (BlockKey | undefined)[];
};

export const ScreenContext = createContext<Screen | null>(null);
export const ReadingContext = createContext<Reading | null>(null);
export const useScreen = () => use(ScreenContext)!;
export const useReading = () => use(ReadingContext)!;

/** Something read from the editor. Redraws only when it changes, so pick a plain or a kept value. */
export function useEditor<T>(pick: (state: State) => T): T {
  const { editor } = useScreen();
  return useSyncExternalStore(editor.subscribe, () => pick(editor.get()));
}
