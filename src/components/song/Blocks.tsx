import { useNavigation } from "@react-navigation/native";
import { type ReactNode, memo, startTransition, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Dimensions, Keyboard, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";

import { type BlockKey, blockTune } from "../../editor";
import { spokenLine } from "../../songs";
import { FONTS, type Palette } from "../../theme";
import { Icon } from "../Icon";
import { NoteChips } from "../NoteEditor";
import { NoteLine } from "../NoteLine";
import { Text } from "../Text";
import { TimedLine } from "../TimedLine";
import { GAP, boxHeight, boxWidth, lineWidth, rowStarts } from "../rows";
import { useEditor, useReading, useScreen } from "./context";
import { NO_TUNE, useTuneAt } from "./player";
import { clock, usePlayFrom } from "./ReadDock";
import { HeldInput } from "./TitleBlock";

type Look = { notesOnly: boolean; size: number; c: Palette };

// Blocks drawn with the page, about a screenful, and then at a time.
const FIRST = 6;
const STEP = 4;
// Up to this many notes on the first screen are drawn with the page. More would hold it back, so
// their rows are shown as bars until it is there.
const AT_ONCE = 24;

/** The song's sections and phrases. Redraws when a block comes or goes, and each block by itself. */
export function BlockList(look: Look) {
  const { page, views } = useScreen();
  const { shown } = useReading();
  const keys = useEditor((s) => views(s.draft?.lines ?? shown.lines).keys);
  // A long song takes seconds to draw: the first screenful opens it, and the rest follows a few at a
  // time, so that taps get in between. All stay drawn: scrolling to a block needs to know where it is.
  const [drawn, setDrawn] = useState(FIRST);
  // The rows of each timed line to draw before the page is laid out: about a screenful in all.
  const [atOpen] = useState(() => {
    const screen = Dimensions.get("window");
    const step = boxHeight(look.size) + GAP;
    const rows = new Map<BlockKey, number>();
    let notes = 0;
    const { blocks } = views(shown.lines);
    // Roughly where the first block starts, and what each has besides its notes.
    let y = 220;
    for (const key of keys) {
      const block = blocks.get(key);
      if (block?.type !== "phrase" || !block.lengths) {
        y += 50;
        continue;
      }
      y += 60;
      const starts = rowStarts(block.lengths.map((l) => boxWidth(l, look.size)), lineWidth(screen.width));
      const shownRows = Math.max(0, Math.min(starts.length, Math.ceil((screen.height - y) / step)));
      rows.set(key, shownRows);
      notes += starts[shownRows] ?? block.lengths.length;
      y += starts.length * step;
    }
    if (notes <= AT_ONCE) page.start();
    return rows;
  });
  // The notes and the rest of the blocks wait for the page to have slid in: drawn during the slide,
  // they stall it.
  const navigation = useNavigation();
  const [started, setStarted] = useState(false);
  useEffect(() => {
    const start = () => {
      page.start();
      setStarted(true);
    };
    // Not every way here slides: a link that opens the app.
    const late = setTimeout(start, 1500);
    const stop = navigation.addListener("transitionEnd" as never, start);
    return () => {
      clearTimeout(late);
      stop();
    };
  }, [page, navigation]);
  const all = drawn >= keys.length;
  useEffect(() => {
    if (!started) return;
    // Once there, a block added later shows at once.
    const idle = requestIdleCallback(() =>
      startTransition(() => setDrawn(all ? Infinity : drawn + STEP)),
    );
    return () => cancelIdleCallback(idle);
  }, [started, drawn, all]);
  return (
    <View style={styles.sheet} onLayout={(e) => page.placeSheet(e.nativeEvent.layout.y)}>
      {keys.slice(0, drawn).map((key, i) => (
        // `first` only for a heading, which alone uses it: a new top block is not redrawn for it.
        <Block
          key={key}
          id={key}
          first={i === 0 && typeof key === "string"}
          atOpen={atOpen.get(key) ?? 0}
          {...look}
        />
      ))}
    </View>
  );
}

/** One block of the song. Memo: the list above is redrawn without it. */
const Block = memo(function Block({
  id,
  first,
  atOpen,
  notesOnly,
  size,
  c,
}: Look & { id: BlockKey; first: boolean; atOpen: number }) {
  const { editor, page, views } = useScreen();
  const { shown, plucks, keys } = useReading();
  const block = useEditor((s) => views(s.draft?.lines ?? shown.lines).blocks.get(id));
  const open = useEditor((s) => s.draft !== null && s.choice.id === id);
  // Not while editing: the loop's plucks are the open block's own.
  const sounding = useTuneAt((at) => !editor.get().draft && keys[plucks[at.index]?.block] === id);

  if (!block) return null;
  if (block.type === "heading") {
    return (
      <View style={[styles.sectionHeader, first && styles.firstSectionHeader]}>
        <Text accessibilityRole="header" style={[styles.sectionTitle, { color: c.accent }]}>
          {block.text}
        </Text>
        <View style={[styles.sectionRule, { backgroundColor: c.border }]} />
      </View>
    );
  }
  if (block.type === "text") {
    if (notesOnly) return null;
    return <Text style={[styles.prose, { color: c.muted }]}>{block.text}</Text>;
  }

  const { notes, lyric, suspect, lengths } = block;
  const key = id as number;
  return (
    <>
      {block.silence !== undefined && (
        <Text style={[styles.gap, { color: c.subtle }]}>No singing for {block.silence} seconds</Text>
      )}
      <View onLayout={(e) => page.place(id, e.nativeEvent.layout)}>
        <Card
          id={key}
          open={open}
          notes={notes}
          lyric={notesOnly ? undefined : lyric}
          suspect={suspect}
          border={open || suspect || sounding ? c.accent : c.border}
          c={c}
        >
          <Stamp id={key} c={c} />
          {open ? (
            <Words c={c} />
          ) : (
            !notesOnly && lyric && <Text style={[styles.lyric, { color: c.muted }]}>{lyric}</Text>
          )}
          {open ? (
            <Chips text={notes} lengths={lengths} c={c} />
          ) : !notes ? (
            <Text style={[styles.lyric, { color: c.muted }]}>Empty block</Text>
          ) : lengths ? (
            <HeardLine
              id={id}
              atOpen={atOpen}
              text={notes}
              lengths={lengths}
              size={size}
              c={c}
              sounding={sounding}
            />
          ) : (
            <NoteLine text={notes} size={size} c={c} />
          )}
          {suspect && (
            <View style={[styles.suspectPill, { backgroundColor: c.accentSoft }]}>
              <Icon name="triangle-alert" size={13} color={c.accent} />
              <Text style={[styles.suspectText, { color: c.accent }]}>Check octave by ear</Text>
            </View>
          )}
        </Card>
        <Corner id={key} lyric={lyric} notes={notes} c={c} />
      </View>
    </>
  );
});

// Card, Stamp and Corner are all that changes when the editor opens or closes, so they read that
// themselves and the notes are not redrawn.

/** The block itself: a button while it waits to be edited. */
function Card(p: {
  id: number;
  open: boolean;
  notes: string;
  lyric?: string;
  suspect?: boolean;
  border: string;
  c: Palette;
  children: ReactNode;
}) {
  const { startEdit } = useScreen();
  const editing = useEditor((s) => s.draft !== null);
  const stamped = useReading().starts.has(p.id);
  const button = editing && !p.open;
  return (
    <Pressable
      // A button only while it waits to be edited: otherwise what is in it is what to reach.
      accessible={button}
      accessibilityRole="button"
      // Or its notes are read as they are written, "one degree".
      accessibilityLabel={
        button
          ? [p.lyric, spokenLine(p.notes) || "Empty block", p.suspect && "Check octave by ear"]
              .filter(Boolean)
              .join(". ")
          : undefined
      }
      accessibilityHint="Edits this line"
      onLongPress={() => startEdit(p.id)}
      onPress={button ? () => startEdit(p.id) : undefined}
      style={[
        styles.phraseCard,
        // Only while editing: the pencil is small, and room for it would push centred lines aside.
        // Under a time stamp the notes are already clear of the bin, so they do not wrap anew.
        editing && !stamped && styles.binRoom,
        { backgroundColor: p.c.card, borderColor: p.border },
      ]}
    >
      {p.children}
    </Pressable>
  );
}

/** Plays a timed block from its start. */
function Stamp({ id, c }: { id: number; c: Palette }) {
  const at = useReading().starts.get(id);
  const editing = useEditor((s) => s.draft !== null);
  const playFrom = usePlayFrom();
  if (at === undefined) return null;
  // Stays while editing, so that the card keeps its size. The whole card is the button then.
  return (
    <Pressable
      accessible={!editing}
      accessibilityElementsHidden={editing}
      importantForAccessibility={editing ? "no-hide-descendants" : "auto"}
      pointerEvents={editing ? "none" : "auto"}
      accessibilityRole="button"
      accessibilityLabel={`Play from ${clock(at)}`}
      hitSlop={12}
      onPress={() => playFrom(at)}
      style={({ pressed }) => [
        styles.stamp,
        { backgroundColor: c.accentSoft, opacity: editing ? 0.5 : pressed ? 0.6 : 1 },
      ]}
    >
      <Icon name="play" filled size={10} color={c.accent} />
      <Text style={[styles.stampText, { color: c.accent }]}>{clock(at)}</Text>
    </Pressable>
  );
}

// Beside the block, not in it: a block that waits to be edited is one button to a screen reader.
function Corner({ id, lyric, notes, c }: { id: number; lyric?: string; notes: string; c: Palette }) {
  const { editor, page, startEdit } = useScreen();
  const editing = useEditor((s) => s.draft !== null);
  const stamped = useReading().starts.has(id);
  // An icon only near the screen: far ones take as long to swap, and are not seen.
  const near = useSyncExternalStore(page.watch, () => page.near(id));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${editing ? "Delete" : "Edit"} ${lyric || notes ? `block ${lyric || spokenLine(notes)}` : "empty block"}`}
      // Not downward over the notes, which run under it below a stamp.
      hitSlop={stamped ? { top: 6, left: 6, right: 6 } : 6}
      onPress={() => (editing ? editor.drop(id) : startEdit(id))}
      style={({ pressed }) => [styles.bin, { opacity: pressed ? 0.5 : 1 }]}
    >
      {!near ? null : editing ? (
        <Icon name="trash" size={18} color={c.warn} />
      ) : (
        <Icon name="pencil" size={15} color={c.subtle} />
      )}
    </Pressable>
  );
}

/** The words over the open block. */
function Words({ c }: { c: Palette }) {
  const { editor, wordsRef } = useScreen();
  // The box keeps its own text, so it starts again after an undo.
  const undos = useEditor((s) => s.draft?.undos);
  // On a phone on its side the keyboard leaves one line, which must fit.
  const short = useWindowDimensions().height < 500;
  return (
    <HeldInput
      key={undos}
      ref={wordsRef}
      maxFontSizeMultiplier={short ? 1.4 : undefined}
      accessibilityLabel="Words"
      placeholder="Words"
      placeholderTextColor={c.muted}
      value={editor.words()}
      onChangeText={editor.setWords}
      onFocus={editor.focusBox}
      style={[
        styles.lyric,
        styles.field,
        { color: c.text, backgroundColor: c.well },
        // iOS sizes the box by the line height, which the cap does not reach.
        short && styles.ownLineHeight,
      ]}
    />
  );
}

/** The notes of the open block, to choose one. */
function Chips({ text, lengths, c }: { text: string; lengths?: number[]; c: Palette }) {
  const { editor, original, sound, shift } = useScreen();
  const chosen = useEditor((s) => s.choice.chip);
  const inserting = useEditor((s) => s.choice.insert);
  const playing = useEditor((s) => s.playing === "yes");
  const line = useEditor(() => editor.tools()?.open);
  const tune = useMemo(
    () => (playing ? blockTune(line, original.tuning, shift) : NO_TUNE),
    [playing, line, original, shift],
  );
  const note = useTuneAt((at) => tune[at.index]?.note);
  return (
    <NoteChips
      text={text}
      chosen={chosen}
      inserting={inserting}
      lengths={lengths}
      sounding={note}
      c={c}
      onChoose={(n) => {
        Keyboard.dismiss();
        const picked = editor.tools()?.chips[n];
        editor.choose(n);
        if (picked?.type === "note") sound(picked.value);
      }}
      onInsert={editor.insert}
    />
  );
}

/** A timed line that shows which of its notes sounds. */
function HeardLine({
  id,
  atOpen,
  sounding,
  ...line
}: {
  id: BlockKey;
  atOpen: number;
  text: string;
  lengths: number[];
  size: number;
  c: Palette;
  sounding: boolean;
}) {
  const { page } = useScreen();
  const { plucks } = useReading();
  const active = useTuneAt((at) => (sounding ? plucks[at.index]?.note : undefined));
  const near = { watch: page.watch, span: (rows: number, step: number) => page.span(id, rows, step, atOpen) };
  return <TimedLine {...line} active={active} near={near} />;
}

const styles = StyleSheet.create({
  sheet: {
    marginTop: 8,
    gap: 8,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 16,
    marginBottom: 4,
  },
  firstSectionHeader: {
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  sectionRule: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  prose: {
    fontSize: 14,
    lineHeight: 20,
    fontStyle: "italic",
    paddingHorizontal: 4,
    marginTop: 4,
  },
  // Clear of the pencil or bin in the corner.
  binRoom: { paddingRight: 40 },
  bin: {
    position: "absolute",
    top: 2,
    right: 2,
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
  },
  phraseCard: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 13,
    paddingVertical: 11,
    gap: 6,
  },
  lyric: {
    fontSize: 14,
    lineHeight: 19,
  },
  ownLineHeight: { lineHeight: undefined },
  suspectPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    marginTop: 2,
  },
  suspectText: {
    fontSize: 12,
    fontWeight: "600",
  },
  gap: {
    fontSize: 12,
    textAlign: "center",
    paddingVertical: 4,
  },
  stamp: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  stampText: {
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  field: {
    fontFamily: FONTS.text,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
});
