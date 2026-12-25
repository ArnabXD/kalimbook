// The state of one song's page and editor, outside React so that a tap redraws only what reads what
// it changed. Actions read the state when they are called, so what calls them never goes stale.

import {
  addLine,
  addNote,
  chipsOf,
  emptyLine,
  firstBlock,
  lyricRow,
  nudge,
  putNote,
  remember,
  removeChip,
  splitLine,
  withCredit,
  withLyric,
  withoutBlock,
} from "./editing";
import type { Line, Song } from "./library";
import { type Pluck, parseSongBlocks, plucksOf, spokenToken, tokenizeNoteLine } from "./songs";

// Ids for lines, only in memory: never saved. An edited line takes over the id of the one it came from,
// so that its block stays the same block on the page.
const ids = new WeakMap<Line, number>();
let lastId = 0;
export function idOf(line: Line): number {
  let id = ids.get(line);
  if (id === undefined) ids.set(line, (id = ++lastId));
  return id;
}
export const inherit = (next: Line, from: Line) => void ids.set(next, idOf(from));

/** The chosen block and chip, and whether tapped tines go in after the chip. */
export type Choice = { id: number | null; chip: number; insert: boolean };
const NOTHING: Choice = { id: null, chip: -1, insert: false };

type Text = { title: string; lines: Line[] };
export type Draft = Text & {
  // What undo goes back to, newest last. `field` is the box whose typing made the step.
  history: (Text & { choice: Choice; field?: string })[];
  // How many undos there were: boxes that keep their own text start again after each.
  undos: number;
};

export type State = {
  /** The song while it is being edited. */
  draft: Draft | null;
  choice: Choice;
  /** Why saving failed. */
  failed: string | null;
  /** Whether the title and credits are boxes to type in. */
  details: boolean;
  /** How fast a block plays while it is edited. */
  rate: number;
  playing: "no" | "loading" | "yes";
  /** How much of the page the keyboard covers. */
  keyboard: number;
  // Auto-scroll and the volume panel, while reading.
  scrolling: boolean;
  speed: number;
  mix: boolean;
};

const sameLine = (a: Line, b: Line) =>
  a === b ||
  (a.text === b.text && a.notes === b.notes && a.suspect === b.suspect && a.times?.join() === b.times?.join());
const sameLines = (a: Line[], b: Line[]) =>
  a === b || (a.length === b.length && a.every((line, i) => sameLine(line, b[i])));
const written = (lines: Line[]) => lines.filter((l) => l.text.trim());

/** Whether saving would write something else: `isChanged`, without writing both songs out. */
export const isDirty = (draft: Text, original: Text) =>
  draft.title !== original.title || !sameLines(written(draft.lines), written(original.lines));

/** Ends the typing steps: what is typed next is a new one. */
const sealed = (history: Draft["history"]) => history.map((step) => ({ ...step, field: undefined }));

/** The tines the song uses. */
const tinesCache = new WeakMap<Line, string[]>();
export function tinesIn(line: Line): string[] {
  let tines = tinesCache.get(line);
  if (!tines) {
    tines = line.notes
      ? tokenizeNoteLine(line.text).flatMap((t) => (t.type === "note" ? [t.value] : []))
      : [];
    tinesCache.set(line, tines);
  }
  return tines;
}

/** The notes of one line by themselves, to loop while they are found. */
export function blockTune(line: Line | undefined, tuning: string[], shift: number): Pluck[] {
  if (!line) return [];
  // A line without timings plays evenly, to hear what is written.
  const times = line.times ?? tinesIn(line).map((_, i) => i * 0.4);
  return plucksOf([{ type: "phrase", line: 0, notes: line.text, times }], tuning, false, shift);
}

export type BlockView =
  | { type: "heading"; text: string }
  | { type: "text"; text: string }
  | {
      type: "phrase";
      notes: string;
      lyric?: string;
      suspect?: boolean;
      /** Seconds without singing before it, when worth saying. */
      silence?: number;
      /** For a timed line: how long each note lasts. */
      lengths?: number[];
    };
export type BlockKey = number | string;
export type View = { keys: BlockKey[]; blocks: Map<BlockKey, BlockView> };

const sameView = (a: BlockView, b: BlockView) =>
  (Object.keys({ ...a, ...b }) as string[]).every((key) => {
    const x = a[key as keyof BlockView] as unknown;
    const y = b[key as keyof BlockView] as unknown;
    return key === "lengths" ? String(x) === String(y) : x === y;
  });

/**
 * The page's blocks by key. Kept from one call to the next: a block, and the list of keys, stay the
 * same object until what they show changes. With `cut` there is no recording, as in `plucksOf`,
 * whose note lengths these are, worked out from the times alone.
 */
export function createViews(cut: boolean): (lines: Line[]) => View {
  let from: Line[] | undefined;
  let last: View = { keys: [], blocks: new Map() };
  return (lines) => {
    if (lines === from) return last;
    from = lines;
    const { blocks } = parseSongBlocks({ lines } as Song); // only the lines are read
    const timed = blocks.map((b) => {
      if (b.type !== "phrase" || !b.times || !b.times.length) return undefined;
      return tinesIn(lines[b.line]).length === b.times.length ? b.times : undefined;
    });
    const next: View = { keys: [], blocks: new Map() };
    const seen = new Map<string, number>();
    // The last note before the block being looked at.
    let before: number | undefined;
    blocks.forEach((b, i) => {
      let key: BlockKey;
      let view: BlockView;
      if (b.type !== "phrase") {
        const name = `${b.type}:${b.text}`;
        const n = seen.get(name) ?? 0;
        seen.set(name, n + 1);
        key = `${name}:${n}`;
        view = { type: b.type, text: b.text };
      } else {
        key = idOf(lines[b.line]);
        view = { type: "phrase", notes: b.notes, lyric: b.lyric, suspect: b.suspect };
        const times = timed[i];
        if (times) {
          let after: number | undefined;
          for (let j = i + 1; j < timed.length && after === undefined; j++) after = timed[j]?.[0];
          view.lengths = times.map((time, n) => {
            const following = times[n + 1] ?? after;
            if (following === undefined) return 1;
            const apart = following - time;
            return Math.min(1.5, cut ? Math.max(0, apart) : apart);
          });
          const gap =
            before === undefined ? times[0] : times[0] - before - Math.min(1.5, times[0] - before);
          if (!cut && gap >= 5) view.silence = Math.round(gap);
          before = times[times.length - 1];
        }
      }
      const old = last.blocks.get(key);
      next.keys.push(key);
      next.blocks.set(key, old && sameView(old, view) ? old : view);
    });
    if (next.keys.length === last.keys.length && next.keys.every((key, i) => key === last.keys[i]))
      next.keys = last.keys;
    return (last = next);
  };
}

/** What the editing tools show of the open block and chosen chip. */
function toolsOf({ lines }: Draft, choice: Choice) {
  const row = lines.findIndex((l) => l.notes && idOf(l) === choice.id);
  const open = lines[row];
  const chips = open ? chipsOf(open.text) : [];
  const chosen = chips[choice.chip];
  return {
    row,
    open,
    chips,
    chosen,
    insert: choice.insert,
    noBlocks: !lines.some((l) => l.notes),
    canSplit: chosen !== undefined && splitLine(lines, row, choice.chip).length === 2,
    // Whether there is anything to loop.
    playable: blockTune(open, [], 0).length > 0,
  };
}

export type Editor = ReturnType<typeof createEditor>;

export function createEditor(
  fx: {
    /** Stops what plays. */
    pause: () => void;
    /** For a screen reader. */
    say: (text: string) => void;
  },
  /** A song not saved yet opens being written, on one empty block. */
  isNew = false,
) {
  const first = isNew ? emptyLine() : null;
  let state: State = {
    draft: first && { title: "", lines: [first], history: [], undos: 0 },
    choice: first ? { ...NOTHING, id: idOf(first) } : NOTHING,
    failed: null,
    details: false,
    rate: 1,
    playing: "no",
    keyboard: 0,
    scrolling: false,
    speed: 1,
    mix: false,
  };
  const listeners = new Set<() => void>();
  const set = (patch: Partial<State>) => {
    if ((Object.keys(patch) as (keyof State)[]).every((key) => Object.is(state[key], patch[key]))) return;
    state = { ...state, ...patch };
    listeners.forEach((tell) => tell());
  };

  let seen: [Line[], Choice] | undefined;
  let tools: ReturnType<typeof toolsOf> | null = null;
  /** The same object until the lines or the choice change. */
  const getTools = () => {
    const { draft, choice } = state;
    if (!draft) return null;
    if (seen?.[0] !== draft.lines || seen[1] !== choice) {
      seen = [draft.lines, choice];
      tools = toolsOf(draft, choice);
    }
    return tools;
  };

  /** Every change to the draft goes through here, so that it can be undone. */
  const change = (next: Partial<Text>, choice = state.choice, field?: string) => {
    const { draft } = state;
    if (!draft) return;
    const after = { ...draft, ...next };
    // Not isDirty: it passes over empty lines, and adding or deleting an empty block is a step too.
    const changed = draft.title !== after.title || !sameLines(draft.lines, after.lines);
    if (changed) {
      const { title, lines } = draft;
      after.history = remember(draft.history, { title, lines, choice: state.choice, field });
    }
    set({ draft: after, choice, ...(changed && { failed: null }) });
  };

  /** Puts `next` in place of the open line, then chooses a line, counted in the new lines, and a chip. */
  const swap = (next: Line[], toRow: number, chip: number, insert = false) => {
    const t = getTools()!;
    const { lines } = state.draft!;
    if (next[0] !== t.open) inherit(next[0], t.open!);
    const after = [...lines.slice(0, t.row), ...next, ...lines.slice(t.row + 1)];
    change({ lines: after }, { id: idOf(after[toRow]), chip, insert });
  };

  /** Takes out a block, and its words. The open block closes. */
  const drop = (id: number) => {
    const { draft } = state;
    if (!draft) return;
    const row = draft.lines.findIndex((l) => idOf(l) === id);
    if (row < 0) return;
    change({ lines: withoutBlock(draft.lines, row) }, NOTHING);
    fx.say("Block deleted");
  };

  return {
    get: () => state,
    set,
    subscribe: (tell: () => void) => {
      listeners.add(tell);
      return () => void listeners.delete(tell);
    },
    tools: getTools,
    drop,
    /** Opens the editor, or stays in it, on this block. */
    open(song: Song, id: number | null) {
      set({
        draft: state.draft ?? { title: song.title, lines: song.lines, history: [], undos: 0 },
        choice: { ...NOTHING, id },
        failed: null,
      });
    },
    close: () => set({ draft: null, choice: NOTHING, details: false }),
    setTitle: (title: string) => change({ title }, state.choice, "title"),
    setCredit(name: string, text: string) {
      if (state.draft) change({ lines: withCredit(state.draft.lines, name, text) }, state.choice, name);
    },
    /** The words over the open block. */
    words() {
      const t = getTools();
      return (t && state.draft!.lines[lyricRow(state.draft!.lines, t.row)]?.text) ?? "";
    },
    setWords(text: string) {
      const t = getTools();
      if (t?.open) change({ lines: withLyric(state.draft!.lines, t.row, text).lines }, state.choice, "words");
    },
    /** A box taking the focus: typing in it from now is its own undo step. */
    focusBox() {
      const { draft } = state;
      if (draft) set({ draft: { ...draft, history: sealed(draft.history) } });
    },
    undo() {
      const { draft, choice } = state;
      const step = draft?.history[draft.history.length - 1];
      if (!draft || !step) return;
      // The block that was playing is not the open one after this.
      if (step.choice.id !== choice.id) fx.pause();
      set({
        draft: {
          title: step.title,
          lines: step.lines,
          history: sealed(draft.history.slice(0, -1)),
          undos: draft.undos + 1,
        },
        choice: step.choice,
        failed: null,
      });
      fx.say("Undone");
    },
    /** A tap on a chip. Sounding it is left to what was tapped, as for a tine. */
    choose(chip: number) {
      const t = getTools();
      if (!t?.open) return;
      set({ choice: { id: state.choice.id, chip, insert: false } });
    },
    insert: () => set({ choice: { ...state.choice, insert: true } }),
    /** A tap on the kalimba: written as the chosen note or after it. */
    tine(tine: string) {
      const t = getTools();
      if (t?.open) {
        const { lines } = state.draft!;
        const { chip } = state.choice;
        if (t.chosen && !t.insert) swap(putNote(lines, t.row, chip, tine), t.row, chip);
        else {
          const after = t.chosen ? chip : t.chips.length - 1;
          swap(addNote(lines, t.row, after, tine), t.row, after + 1, true);
        }
      }
    },
    move(by: number) {
      const t = getTools();
      if (!t?.open) return;
      const next = nudge(state.draft!.lines, t.row, state.choice.chip, by);
      // At the note before or after, it stays.
      if (next[0].times?.join() === t.open.times?.join()) return;
      swap(next, t.row, state.choice.chip, t.insert);
      fx.say(by < 0 ? "Moved earlier" : "Moved later");
    },
    remove() {
      const t = getTools();
      if (!t?.open || !t.chosen) return;
      const { lines } = state.draft!;
      const { chip } = state.choice;
      const left = removeChip(lines, t.row, chip);
      const said = `Removed ${spokenToken(t.chosen)}`;
      if (!left.length) {
        // The only block stays, empty, rather than leave a page with nothing.
        if (lines.filter((l) => l.notes).length === 1) {
          swap([emptyLine(t.open)], t.row, -1);
          return fx.say(said);
        }
        // The last note: the block goes, and its words with it.
        return drop(state.choice.id!);
      }
      const stays = left[0] === t.open;
      // Like a backspace: the note before is chosen next. A chip the line needs stays chosen.
      swap(left, t.row, stays ? chip : Math.max(0, chip - 1), t.insert);
      if (!stays) fx.say(said);
    },
    split() {
      const t = getTools();
      if (!t?.canSplit) return;
      swap(splitLine(state.draft!.lines, t.row, state.choice.chip), t.row + 1, 0);
      fx.say("Block split");
    },
    newBlock() {
      const t = getTools();
      if (!t?.open) return;
      swap(addLine(state.draft!.lines, t.row), t.row + 1, -1);
      fx.say("Block added");
    },
    /** A first block for a song that has none left. */
    addFirst() {
      if (!state.draft) return;
      const lines = firstBlock(state.draft.lines);
      change({ lines }, { ...NOTHING, id: idOf(lines[lines.length - 1]) });
      fx.say("Block added");
    },
  };
}
