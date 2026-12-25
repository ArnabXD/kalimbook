import {
  type StaticScreenProps,
  useNavigation,
} from "@react-navigation/native";
import {
  Fragment,
  type ReactNode,
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Keyboard,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from "react-native";
import { useKeepAwake } from "expo-keep-awake";
import Animated, {
  type FrameInfo,
  scrollTo,
  useAnimatedRef,
  useFrameCallback,
  useScrollOffset,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { HeaderButton, Icon } from "../components/Icon";
import { KalimbaDiagram } from "../components/KalimbaDiagram";
import { NotationGuideModal } from "../components/NotationGuideModal";
import { NoteChips, NoteTools } from "../components/NoteEditor";
import { NoteLine } from "../components/NoteLine";
import { Slider } from "../components/Slider";
import { TimedLine } from "../components/TimedLine";
import type { AudioBuffer } from "react-native-audio-api";

import {
  addLine,
  addNote,
  lyricRow,
  putNote,
  removeChip,
  skippedIn,
  splitLine,
  withLyric,
  withoutBlock,
} from "../editing";
import type { Line } from "../library";
import { type Tune, type Volumes, decodeRecording, play } from "../playback";
import {
  lowerOf,
  parseSongBlocks,
  plucksOf,
  parseTuning,
  usedTines,
} from "../songs";
import {
  getNoteSizeIdx,
  getNotesOnly,
  getSong,
  isOwnSong,
  recordLastSong,
  recordingOf,
  recordingShift,
  saveOwnCopy,
  setNoteSizeIdx,
  setNotesOnly as persistNotesOnly,
  useLibraryState,
} from "../storage";
import { FONTS, NOTE_SIZES, usePalette } from "../theme";
import { Text } from "../components/Text";

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

const SCROLL_SPEEDS = [
  { label: "Slow", pxPerSec: 18 },
  { label: "Medium", pxPerSec: 30 },
  { label: "Fast", pxPerSec: 48 },
] as const;

export default function SongScreen({
  route,
}: StaticScreenProps<{ id: string }>) {
  useKeepAwake();
  const navigation = useNavigation();
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { isFavorite, toggleFavorite, keyCount } = useLibraryState();
  // The whole params: saving an edit sets them again, and an edited song keeps its id.
  const original = useMemo(() => getSong(route.params.id), [route.params]);
  const lower = useMemo(
    () => (original ? lowerOf(original, keyCount) : null),
    [original, keyCount],
  );
  const [playLower, setPlayLower] = useState(false);
  // The song while it is being edited, in its own key, and the line and chip chosen (-1 for none).
  const [drafted, setDraft] = useState<{
    id: string;
    title: string;
    lines: Line[];
  } | null>(null);
  // Only for the song it was started on: the page can be given another song.
  const draft = drafted && drafted.id === original?.id ? drafted : null;
  const [choice, setChoice] = useState({ row: -1, chip: -1 });
  const [failed, setFailed] = useState<string | null>(null);
  const song = useMemo(
    () =>
      original && draft
        ? { ...original, title: draft.title, lines: draft.lines }
        : playLower && lower
          ? lower.song
          : original,
    [original, draft, playLower, lower],
  );

  const [sizeIdx, setSizeIdx] = useState(() =>
    getNoteSizeIdx(2, NOTE_SIZES.length - 1),
  );
  const [notesOnly, setNotesOnly] = useState(() => getNotesOnly());
  const [toggledTinesFor, setToggledTinesFor] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [textOptionsOpen, setTextOptionsOpen] = useState(false);

  // Hands-free auto-scroll state
  const [scrolling, setScrolling] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(1);
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const offset = useScrollOffset(scrollRef);
  // Where auto-scroll is, or -1 before its first frame. The real offset is rounded to
  // pixels, which would stall the slow speed.
  const autoY = useSharedValue(-1);
  const contentHeight = useSharedValue(0);
  const layoutHeight = useSharedValue(0);

  const saved = song ? isFavorite(song.id) : false;
  const defaultShowTines = Boolean(song && song.tuning.length > 0);
  const showTines =
    song && toggledTinesFor === song.id ? !defaultShowTines : defaultShowTines;

  // By id: the song is a new object at each edit.
  const songId = song?.id;
  useEffect(() => {
    if (songId) recordLastSong(songId);
  }, [songId]);

  const changeSize = (delta: number) => {
    setSizeIdx((prev) => {
      const next = Math.max(0, Math.min(NOTE_SIZES.length - 1, prev + delta));
      setNoteSizeIdx(next);
      return next;
    });
  };

  const toggleLyricsMode = () => {
    setNotesOnly((prev) => {
      const next = !prev;
      persistNotesOnly(next);
      return next;
    });
  };

  const cycleSpeed = () => {
    setSpeedIdx((prev) => (prev + 1) % SCROLL_SPEEDS.length);
  };

  const toggleTines = () => {
    if (!song) return;
    setToggledTinesFor((prev) => (prev === song.id ? null : song.id));
  };

  const pxPerSec = SCROLL_SPEEDS[speedIdx].pxPerSec;
  // The same function between renders, or each render registers it again.
  const step = useCallback(
    ({ timeSincePreviousFrame }: FrameInfo) => {
      "worklet";
      const max = contentHeight.get() - layoutHeight.get();
      if (max <= 0) return;
      const from = autoY.get() < 0 ? offset.get() : autoY.get();
      const dt = Math.min((timeSincePreviousFrame ?? 0) / 1000, 0.1);
      const next = Math.min(max, from + pxPerSec * dt);
      autoY.set(next);
      if (from < max) scrollTo(scrollRef, 0, next, false);
      if (next >= max) scheduleOnRN(setScrolling, false);
    },
    [pxPerSec, autoY, offset, contentHeight, layoutHeight, scrollRef],
  );
  const autoScroll = useFrameCallback(step, false);

  useEffect(() => {
    autoY.set(-1);
    autoScroll.setActive(scrolling);
  }, [scrolling, autoScroll, autoY]);

  const handleScrollBeginDrag = () => {
    if (scrolling) setScrolling(false);
  };

  const { credits, blocks } = useMemo(
    () => (song ? parseSongBlocks(song) : { credits: [], blocks: [] }),
    [song],
  );
  // The first render draws only about a screenful so the song opens fast; the rest follows.
  const blockCount = useDeferredValue(blocks.length, 10);
  const tuningChanges = useMemo(
    () => (song ? parseTuning(song.tuning) : []),
    [song],
  );
  const activeTines = useMemo(
    () => (song ? usedTines(song) : undefined),
    [song],
  );

  // A tab made from a recording has a time for each note, so it can be played, over
  // the recording when this phone still has it.
  const recordingFile = useMemo(
    () => (original ? recordingOf(original.id) : null),
    [original],
  );
  // Asked once: it reads the disk.
  const hasRecording = useMemo(
    () => Boolean(recordingFile?.exists),
    [recordingFile],
  );
  const plucks = useMemo(
    () =>
      song && original
        ? plucksOf(
            blocks,
            song.tuning,
            !hasRecording,
            hasRecording ? recordingShift(original.id) : 0,
          )
        : [],
    [blocks, song, original, hasRecording],
  );
  // For each timed line: its start, the silence before it, and how long each note lasts.
  const timed = useMemo(() => {
    const lines = new Map<
      number,
      { at: number; gap: number; lengths: number[] }
    >();
    plucks.forEach((p, i) => {
      const line = lines.get(p.block);
      if (line) line.lengths.push(p.length);
      else {
        const before = plucks[i - 1];
        const gap = p.at - (before ? before.at + before.length : 0);
        lines.set(p.block, { at: p.at, gap, lengths: [p.length] });
      }
    });
    return lines;
  }, [plucks]);
  const [playing, setPlaying] = useState<"no" | "loading" | "yes">("no");
  const [tuneAt, setTuneAt] = useState({ time: 0, index: -1 });
  const [volumes, setVolumes] = useState<Volumes>({
    song: 0.6,
    kalimba: 1,
    room: 0.35,
  });
  const [mixOpen, setMixOpen] = useState(false);
  const tune = useRef<Tune | null>(null);
  const decoded = useRef<{ id: string; buffer: AudioBuffer } | null>(null);
  // Goes up at each play and pause, so a recording that loads late knows it is not wanted.
  const run = useRef(0);
  const sheetY = useRef(0);
  const cardY = useRef<number[]>([]);
  const sounding = plucks[tuneAt.index];
  const soundingBlock = sounding?.block;

  const pauseTune = useCallback(() => {
    run.current += 1;
    tune.current?.stop();
    tune.current = null;
    setPlaying("no");
  }, []);
  const playFrom = async (from: number) => {
    if (!original || !recordingFile) return;
    pauseTune();
    const mine = run.current;
    setScrolling(false);
    if (hasRecording && decoded.current?.id !== original.id) {
      setPlaying("loading");
      try {
        const buffer = await decodeRecording(await recordingFile.arrayBuffer());
        decoded.current = { id: original.id, buffer };
      } catch {
        // The notes still play, without the song under them.
      }
      if (mine !== run.current) return;
    }
    setPlaying("yes");
    setTuneAt({ time: from, index: -1 });
    tune.current = play(
      plucks,
      from,
      decoded.current?.id === original.id ? decoded.current.buffer : null,
      volumes,
      (time, index) => setTuneAt({ time, index }),
      () => {
        pauseTune();
        setTuneAt({ time: 0, index: -1 });
      },
    );
  };
  const changeVolumes = (next: Volumes) => {
    setVolumes(next);
    tune.current?.setVolumes(next);
  };
  // Leaving the song, or switching it to the lower key, stops the tune.
  useEffect(() => pauseTune, [song, pauseTune]);
  /** Brings a block near the top of the page, clear of the dock. */
  const showBlock = useCallback(
    (block: number) => {
      const y = sheetY.current + (cardY.current[block] ?? 0) - 160;
      scrollRef.current?.scrollTo({ y: Math.max(0, y), animated: true });
    },
    [scrollRef],
  );
  useEffect(() => {
    if (soundingBlock !== undefined) showBlock(soundingBlock);
  }, [soundingBlock, showBlock]);

  const startEdit = useCallback(
    (row: number) => {
      if (!original) return;
      setScrolling(false);
      setFailed(null);
      setTuneAt({ time: 0, index: -1 });
      // Edits are made to the song as it is written, not an octave down.
      setPlayLower(false);
      setDraft((d) =>
        d?.id === original.id
          ? d
          : { id: original.id, title: original.title, lines: original.lines },
      );
      setChoice({ row, chip: -1 });
    },
    [original],
  );

  useLayoutEffect(() => {
    if (!song) return;
    navigation.setOptions({
      title: "",
      headerRight: () => (
        <View style={styles.headerActions}>
          <HeaderButton
            icon="text-size"
            label="Note size and lyrics"
            c={c}
            onPress={() => setTextOptionsOpen(true)}
          />
          <HeaderButton
            icon="pencil"
            label="Edit song"
            c={c}
            onPress={() => startEdit(-1)}
          />
          <HeaderButton
            icon="star"
            label={saved ? "Remove from saved songs" : "Save song"}
            c={c}
            active={saved}
            onPress={() => toggleFavorite(song.id)}
          />
          <HeaderButton
            icon="help"
            label="How to read kalimba tabs"
            c={c}
            onPress={() => setGuideOpen(true)}
          />
        </View>
      ),
    });
  }, [navigation, song, saved, toggleFavorite, c, startEdit]);

  if (!song) {
    return (
      <View style={[styles.missing, { backgroundColor: c.bg }]}>
        <Text style={[styles.missingText, { color: c.text }]}>
          Song not found.
        </Text>
      </View>
    );
  }

  const lines = draft?.lines ?? [];
  const withLines = (next: Line[]) =>
    draft && setDraft({ ...draft, lines: next });
  /** Puts `next` in place of the chosen line, then chooses a line and a chip. */
  const { row, chip } = choice;
  const swap = (next: Line[], toRow: number, toChip: number) => {
    withLines([...lines.slice(0, row), ...next, ...lines.slice(row + 1)]);
    setChoice({ row: toRow, chip: toChip });
  };
  const setLyric = (text: string) => {
    const next = withLyric(lines, row, text);
    withLines(next.lines);
    setChoice({ row: next.row, chip });
  };
  const actions: [string, boolean, () => void][] = [
    ["Add note", true, () => swap(addNote(lines, row, chip), row, chip + 1)],
    [
      "Remove",
      true,
      () => {
        const left = removeChip(lines, row, chip);
        if (left.length) return swap(left, row, -1);
        // The last note: the line goes, and its words with it.
        withLines(withoutBlock(lines, row));
        setChoice({ row: -1, chip: -1 });
      },
    ],
    [
      "Split here",
      chip >= 0 && splitLine(lines, row, chip).length === 2,
      () => swap(splitLine(lines, row, chip), row + 1, 0),
    ],
    ["New line", true, () => swap(addLine(lines, row), row + 1, 0)],
    [
      "Delete line",
      true,
      () => {
        withLines(withoutBlock(lines, row));
        setChoice({ row: -1, chip: -1 });
      },
    ],
  ];
  /** Edits a block, moved up the page to clear the tools at the bottom. */
  const openBlock = (block: number, line: number) => {
    startEdit(line);
    showBlock(block);
  };
  const stopEdit = () => {
    setDraft(null);
    setChoice({ row: -1, chip: -1 });
  };
  const saveEdit = () => {
    if (!original || !draft) return;
    try {
      const kept = lines.filter((l) => l.text.trim());
      const id = saveOwnCopy({
        ...original,
        title: draft.title,
        lines: kept,
        skipped: skippedIn(kept),
      });
      stopEdit();
      // A song from another library is saved as a copy, which this page now shows.
      navigation.setParams({ id });
    } catch (e) {
      setFailed(e instanceof Error ? e.message : String(e));
    }
  };

  const dockColors = {
    backgroundColor: c.card,
    borderColor: c.borderStrong,
    shadowColor: c.shadow,
  };
  const noteSize = NOTE_SIZES[sizeIdx];
  const needsRetune = tuningChanges.length > 0;
  const hasSkipped = song.skipped > 0;
  const dockBottomPad = Math.max(insets.bottom, 12);
  const leftPad = Math.max(16, insets.left);
  const rightPad = Math.max(16, insets.right);

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <Animated.ScrollView
        ref={scrollRef}
        style={{ backgroundColor: c.bg }}
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        onScrollBeginDrag={handleScrollBeginDrag}
        onLayout={(e) => {
          layoutHeight.set(e.nativeEvent.layout.height);
        }}
        onContentSizeChange={(_w, h) => {
          contentHeight.set(h);
        }}
        contentContainerStyle={[
          styles.page,
          {
            paddingLeft: leftPad,
            paddingRight: rightPad,
            // The editing tools are taller than the dock.
            paddingBottom: (draft ? 340 : 120) + dockBottomPad,
          },
        ]}
      >
        {/* Editorial Title & Credits */}
        <View style={styles.titleBlock}>
          {draft ? (
            <TextInput
              accessibilityLabel="Title"
              placeholder="Title"
              placeholderTextColor={c.subtle}
              value={draft.title}
              onChangeText={(title) => setDraft({ ...draft, title })}
              style={[
                styles.title,
                styles.field,
                { color: c.text, backgroundColor: c.well },
              ]}
            />
          ) : (
            <Text
              accessibilityRole="header"
              style={[styles.title, { color: c.text }]}
            >
              {song.title}
            </Text>
          )}

          {credits.length > 0 && (
            <View style={styles.creditsWrap}>
              {credits.map(([k, v]) => (
                <View
                  key={`${k}:${v}`}
                  style={[
                    styles.creditChip,
                    { backgroundColor: c.well, borderColor: c.border },
                  ]}
                >
                  <Text style={[styles.creditKey, { color: c.subtle }]}>
                    {k}
                  </Text>
                  <Text
                    style={[styles.creditVal, { color: c.text }]}
                    numberOfLines={1}
                  >
                    {v}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Tuning & Diagram Card */}
        <View
          style={[
            styles.tuningCard,
            {
              backgroundColor: c.card,
              borderColor: needsRetune ? c.accent : c.border,
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showTines }}
            onPress={toggleTines}
            style={styles.tuningHeader}
          >
            <View style={styles.tuningHeaderLeft}>
              <View
                style={[
                  styles.tuningPill,
                  {
                    backgroundColor: needsRetune ? c.accentSoft : c.okSoft,
                  },
                ]}
              >
                <View
                  style={[
                    styles.tuningDot,
                    { backgroundColor: needsRetune ? c.accent : c.ok },
                  ]}
                />
                <Text
                  style={[
                    styles.tuningPillText,
                    { color: needsRetune ? c.accent : c.ok },
                  ]}
                >
                  {needsRetune
                    ? `Retune ${tuningChanges.length} tine${tuningChanges.length > 1 ? "s" : ""}`
                    : "Standard C tuning"}
                </Text>
              </View>

              {needsRetune && (
                <View style={styles.changeRow}>
                  {tuningChanges.map((t) => (
                    <View
                      key={t.raw}
                      style={[
                        styles.changeChip,
                        { backgroundColor: c.well, borderColor: c.border },
                      ]}
                    >
                      <Text style={[styles.changeTine, { color: c.accent }]}>
                        {t.label}
                      </Text>
                      <Text style={[styles.changeNotes, { color: c.text }]}>
                        {t.from} → {t.to}
                      </Text>
                      <Text style={[styles.changeDir, { color: c.muted }]}>
                        {t.direction === "sharp" ? "↑" : "↓"}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>

            <Text style={[styles.expandLabel, { color: c.accent }]}>
              {showTines ? "Hide keys" : "Show keys"}
            </Text>
          </Pressable>

          {hasSkipped && (
            <View
              style={[
                styles.skipBanner,
                { backgroundColor: c.warnSoft, borderTopColor: c.border },
              ]}
            >
              <Text style={[styles.skipMark, { color: c.warn }]}>×</Text>
              <Text style={[styles.skipText, { color: c.warn }]}>
                {song.skipped} unplayable note{song.skipped > 1 ? "s" : ""} out
                of 17-key range. Skip or hum where marked.
              </Text>
            </View>
          )}

          {song.octavesUnsure && (
            <View
              style={[
                styles.skipBanner,
                { backgroundColor: c.warnSoft, borderTopColor: c.border },
              ]}
            >
              <Text style={[styles.skipText, { color: c.warn }]}>
                Check octaves by ear. The source left out octave marks, so some
                notes may be an octave too high or low.
              </Text>
            </View>
          )}

          {lower && (
            <Pressable
              accessibilityRole="switch"
              accessibilityLabel={
                lower.octave ? "Play an octave lower" : "Play in a lower key"
              }
              accessibilityState={{ checked: playLower }}
              onPress={() => setPlayLower((v) => !v)}
              style={({ pressed }) => [
                styles.lowerRow,
                { borderTopColor: c.border, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Text style={[styles.lowerHint, { color: c.muted }]}>
                {lower.octave
                  ? "Same tune, one octave down"
                  : "Same tune in a lower key"}
              </Text>
              <View
                style={[
                  styles.lowerPill,
                  { backgroundColor: playLower ? c.accent : c.accentSoft },
                ]}
              >
                <Text
                  style={[
                    styles.tuningPillText,
                    { color: playLower ? c.onAccent : c.accent },
                  ]}
                >
                  Lower
                </Text>
              </View>
            </Pressable>
          )}

          {showTines && (
            <View style={styles.diagramWrap}>
              <KalimbaDiagram
                c={c}
                keyCount={keyCount}
                tuning={tuningChanges}
                used={activeTines}
              />
              <Text style={[styles.diagramHint, { color: c.subtle }]}>
                {needsRetune
                  ? "Highlighted copper tines need a half-step adjustment. Brighter silver tines are used in this song."
                  : "Brighter tines are used in this song; dimmed tines stay unplucked."}
              </Text>
            </View>
          )}
        </View>

        {/* Song Sections & Phrase Cards */}
        <View
          style={styles.sheet}
          onLayout={(e) => {
            sheetY.current = e.nativeEvent.layout.y;
          }}
        >
          {blocks.slice(0, blockCount).map((block, i) => {
            if (block.type === "heading") {
              return (
                <View
                  key={i}
                  style={[
                    styles.sectionHeader,
                    i === 0 && styles.firstSectionHeader,
                  ]}
                >
                  <Text
                    accessibilityRole="header"
                    style={[styles.sectionTitle, { color: c.accent }]}
                  >
                    {block.text}
                  </Text>
                  <View
                    style={[styles.sectionRule, { backgroundColor: c.border }]}
                  />
                </View>
              );
            }

            if (block.type === "text") {
              if (notesOnly) return null;
              return (
                <Text key={i} style={[styles.prose, { color: c.muted }]}>
                  {block.text}
                </Text>
              );
            }

            const line = timed.get(i);
            const open = draft !== null && row === block.line;
            return (
              <Fragment key={i}>
                {line && hasRecording && line.gap >= 5 && (
                  <Text style={[styles.gap, { color: c.subtle }]}>
                    No singing for {Math.round(line.gap)} seconds
                  </Text>
                )}
                <Pressable
                  // A button only while it waits to be edited: otherwise what is in it is what to reach.
                  accessible={draft !== null && !open}
                  accessibilityRole="button"
                  accessibilityHint="Edits this line"
                  onLongPress={() => openBlock(i, block.line)}
                  onPress={
                    draft && !open ? () => openBlock(i, block.line) : undefined
                  }
                  onLayout={(e) => {
                    cardY.current[i] = e.nativeEvent.layout.y;
                  }}
                  style={[
                    styles.phraseCard,
                    {
                      backgroundColor: c.card,
                      borderColor:
                        open || block.suspect || soundingBlock === i
                          ? c.accent
                          : c.border,
                    },
                  ]}
                >
                  {line && !draft && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Play from ${clock(line.at)}`}
                      hitSlop={12}
                      onPress={() => playFrom(line.at)}
                      style={({ pressed }) => [
                        styles.stamp,
                        {
                          backgroundColor: c.accentSoft,
                          opacity: pressed ? 0.6 : 1,
                        },
                      ]}
                    >
                      <Icon name="play" filled size={10} color={c.accent} />
                      <Text style={[styles.stampText, { color: c.accent }]}>
                        {clock(line.at)}
                      </Text>
                    </Pressable>
                  )}
                  {open ? (
                    <TextInput
                      accessibilityLabel="Words"
                      placeholder="Words"
                      placeholderTextColor={c.subtle}
                      value={lines[lyricRow(lines, row)]?.text ?? ""}
                      onChangeText={setLyric}
                      style={[
                        styles.lyric,
                        styles.field,
                        { color: c.text, backgroundColor: c.well },
                      ]}
                    />
                  ) : (
                    !notesOnly &&
                    block.lyric && (
                      <Text style={[styles.lyric, { color: c.muted }]}>
                        {block.lyric}
                      </Text>
                    )
                  )}
                  {open ? (
                    <NoteChips
                      text={block.notes}
                      chosen={chip}
                      c={c}
                      onChoose={(n) => {
                        Keyboard.dismiss();
                        setChoice({ row, chip: n });
                      }}
                    />
                  ) : line ? (
                    <TimedLine
                      text={block.notes}
                      lengths={line.lengths}
                      size={noteSize}
                      c={c}
                      active={soundingBlock === i ? sounding?.note : undefined}
                    />
                  ) : (
                    <NoteLine text={block.notes} size={noteSize} c={c} />
                  )}
                  {block.suspect && (
                    <View
                      style={[
                        styles.suspectPill,
                        { backgroundColor: c.accentSoft },
                      ]}
                    >
                      <Icon name="triangle-alert" size={13} color={c.accent} />
                      <Text style={[styles.suspectText, { color: c.accent }]}>
                        Check octave by ear
                      </Text>
                    </View>
                  )}
                </Pressable>
              </Fragment>
            );
          })}
        </View>

        {/* Source Attribution Link */}
        {song.url && (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="View source"
            onPress={() => Linking.openURL(song.url!)}
            style={({ pressed }) => [
              styles.sourceBtn,
              {
                backgroundColor: c.well,
                borderColor: c.border,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Text style={[styles.sourceText, { color: c.accent }]}>
              View source
            </Text>
            <Icon name="arrow-up-right" size={14} color={c.accent} />
          </Pressable>
        )}
      </Animated.ScrollView>

      {/* Bottom Musician Control Dock */}
      <View
        style={[
          styles.dockWrap,
          {
            paddingBottom: dockBottomPad,
            left: Math.max(12, insets.left),
            right: Math.max(12, insets.right),
          },
        ]}
        pointerEvents="box-none"
      >
        {draft ? (
          <View style={[styles.dock, styles.editDock, dockColors]}>
            {chip >= 0 ? (
              <NoteTools
                text={lines[row].text}
                chosen={chip}
                c={c}
                onPitch={(pitch) =>
                  swap(putNote(lines, row, chip, pitch), row, chip)
                }
                actions={actions}
              />
            ) : (
              <Text style={[styles.editHint, { color: c.muted }]}>
                {row >= 0
                  ? "Tap a note to change it, or to add, remove and split around it."
                  : "Tap a line to edit it."}
              </Text>
            )}
            {failed && (
              <Text
                accessibilityRole="alert"
                style={[styles.editHint, { color: c.warn }]}
              >
                {failed}
              </Text>
            )}
            {!isOwnSong(route.params.id) && (
              <Text style={[styles.editHint, { color: c.muted }]}>
                Saving makes a copy in My songs. The original stays as it is.
              </Text>
            )}
            <View style={styles.tuneRow}>
              <DockButton hint="Drop the changes" compact onPress={stopEdit}>
                <DockLabel color={c.text}>Cancel</DockLabel>
              </DockButton>
              <View style={styles.root} />
              <DockButton
                hint="Save the changes"
                compact
                background={c.accent}
                onPress={saveEdit}
              >
                <DockLabel color={c.onAccent}>Save</DockLabel>
              </DockButton>
            </View>
          </View>
        ) : plucks.length > 0 ? (
          <View style={[styles.dock, styles.tuneDock, dockColors]}>
            {mixOpen && (
              <View style={styles.mix}>
                {hasRecording && (
                  <Slider
                    label="Song"
                    value={volumes.song}
                    onChange={(v) => changeVolumes({ ...volumes, song: v })}
                    c={c}
                  />
                )}
                <Slider
                  label="Kalimba"
                  value={volumes.kalimba}
                  onChange={(v) => changeVolumes({ ...volumes, kalimba: v })}
                  c={c}
                />
                <Slider
                  label="Reverb"
                  value={volumes.room}
                  onChange={(v) => changeVolumes({ ...volumes, room: v })}
                  c={c}
                />
              </View>
            )}
            <View style={styles.tuneRow}>
              <DockButton
                hint={playing === "no" ? "Play the tune" : "Pause the tune"}
                background={c.accentSoft}
                compact
                onPress={() =>
                  playing === "no" ? playFrom(tuneAt.time) : pauseTune()
                }
              >
                <Icon
                  name={playing === "no" ? "play" : "pause"}
                  filled
                  size={20}
                  color={c.accent}
                />
                <DockLabel color={c.accent}>
                  {playing === "loading"
                    ? "Loading"
                    : playing === "yes"
                      ? "Pause"
                      : "Play"}
                </DockLabel>
              </DockButton>
              <Text style={[styles.clock, { color: c.muted }]}>
                {clock(tuneAt.time)} / {clock(plucks[plucks.length - 1].at)}
              </Text>
              <DockButton
                hint="Volumes and reverb"
                compact
                background={mixOpen ? c.well : undefined}
                onPress={() => setMixOpen((v) => !v)}
              >
                <Icon name="sliders" size={18} color={c.muted} />
                <DockLabel color={c.text}>Mix</DockLabel>
              </DockButton>
            </View>
          </View>
        ) : (
          <View style={[styles.dock, dockColors]}>
            <DockButton
              hint={scrolling ? "Pause auto-scroll" : "Start auto-scroll"}
              background={c.accentSoft}
              onPress={() => setScrolling((v) => !v)}
            >
              <Icon
                name={scrolling ? "pause" : "play"}
                filled
                size={20}
                color={c.accent}
              />
              <DockLabel color={c.accent}>
                {scrolling ? "Pause" : "Scroll"}
              </DockLabel>
            </DockButton>
            <DockButton
              hint={`Scroll speed ${SCROLL_SPEEDS[speedIdx].label}. Tap to change.`}
              onPress={cycleSpeed}
            >
              <Icon name="gauge" size={18} color={c.muted} />
              <DockLabel color={c.text}>
                {SCROLL_SPEEDS[speedIdx].label}
              </DockLabel>
            </DockButton>
          </View>
        )}
      </View>

      {/* No dimming behind the panel: the song shows each change as it is made. */}
      <Modal
        visible={textOptionsOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
        supportedOrientations={["portrait", "landscape"]}
        onRequestClose={() => setTextOptionsOpen(false)}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close text options"
          onPress={() => setTextOptionsOpen(false)}
          style={styles.root}
        />
        <View
          style={[
            styles.textPanel,
            {
              backgroundColor: c.card,
              borderColor: c.borderStrong,
              shadowColor: c.shadow,
              marginBottom: dockBottomPad,
            },
          ]}
        >
          <View style={styles.textRow}>
            <Text style={[styles.textRowLabel, { color: c.text }]}>
              Note size
            </Text>
            <DockButton
              hint="Smaller notes"
              background={c.well}
              compact
              disabled={sizeIdx === 0}
              onPress={() => changeSize(-1)}
            >
              <DockLabel color={c.text}>A−</DockLabel>
            </DockButton>
            <Text style={[styles.sizeStep, { color: c.muted }]}>
              {sizeIdx + 1} of {NOTE_SIZES.length}
            </Text>
            <DockButton
              hint="Larger notes"
              background={c.well}
              compact
              disabled={sizeIdx === NOTE_SIZES.length - 1}
              onPress={() => changeSize(1)}
            >
              <DockLabel color={c.text}>A+</DockLabel>
            </DockButton>
          </View>
          <View style={styles.textRow}>
            <Text style={[styles.textRowLabel, { color: c.text }]}>
              Show lyrics
            </Text>
            <Switch
              accessibilityLabel="Show lyrics"
              style={styles.lyricsSwitch}
              value={!notesOnly}
              onValueChange={toggleLyricsMode}
              trackColor={{ false: c.borderStrong, true: c.accent }}
              thumbColor={Platform.OS === "android" ? c.text : undefined}
            />
          </View>
        </View>
      </Modal>

      <NotationGuideModal
        visible={guideOpen}
        onClose={() => setGuideOpen(false)}
        c={c}
      />
    </View>
  );
}

function DockButton({
  hint,
  compact = false,
  disabled = false,
  background,
  onPress,
  children,
}: {
  hint: string;
  compact?: boolean;
  disabled?: boolean;
  background?: string;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.dockBtn,
        !compact && styles.dockBtnWide,
        {
          backgroundColor: background,
          opacity: disabled ? 0.3 : pressed ? 0.6 : 1,
        },
      ]}
    >
      {children}
    </Pressable>
  );
}

function DockLabel({ color, children }: { color: string; children: string }) {
  return (
    <Text maxFontSizeMultiplier={1.3} style={[styles.dockLabel, { color }]}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  missing: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  missingText: { fontSize: 16 },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: Platform.OS === "ios" ? 12 : 0,
  },
  page: {
    paddingTop: 8,
    gap: 12,
    maxWidth: 640,
    width: "100%",
    alignSelf: "center",
  },
  titleBlock: {
    gap: 10,
  },
  title: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "700",
  },
  creditsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  creditChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: "100%",
  },
  creditKey: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  creditVal: {
    fontSize: 13,
    fontWeight: "500",
    flexShrink: 1,
  },
  tuningCard: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  tuningHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    padding: 13,
    gap: 10,
  },
  tuningHeaderLeft: {
    flex: 1,
    gap: 8,
  },
  tuningPill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  tuningDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  tuningPillText: {
    fontSize: 13,
    fontWeight: "700",
  },
  changeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  changeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  changeTine: {
    fontFamily: FONTS.notes,
    fontSize: 13,
    fontWeight: "800",
  },
  changeNotes: {
    fontSize: 13,
    fontWeight: "600",
  },
  changeDir: {
    fontSize: 12,
    fontWeight: "800",
  },
  expandLabel: {
    fontSize: 13,
    fontWeight: "700",
    paddingVertical: 5,
    paddingHorizontal: 4,
  },
  skipBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  skipMark: {
    fontFamily: FONTS.notes,
    fontSize: 16,
    fontWeight: "800",
  },
  skipText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
  },
  lowerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    minHeight: Platform.OS === "android" ? 48 : 44,
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  lowerHint: {
    flex: 1,
    fontSize: 13,
  },
  lowerPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  diagramWrap: {
    paddingHorizontal: 12,
    paddingBottom: 12,
    gap: 8,
  },
  diagramHint: {
    fontSize: 12,
    lineHeight: 16,
    textAlign: "center",
  },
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
  sourceBtn: {
    marginTop: 16,
    minHeight: Platform.OS === "android" ? 48 : 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "center",
    paddingHorizontal: 20,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sourceText: {
    fontSize: 14,
    fontWeight: "700",
  },
  dockWrap: {
    position: "absolute",
    bottom: 0,
    alignItems: "center",
  },
  dock: {
    flexDirection: "row",
    alignItems: "center",
    maxWidth: "100%",
    gap: 4,
    padding: 4,
    borderRadius: 28,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 8,
  },
  tuneDock: {
    flexDirection: "column",
    alignItems: "stretch",
    width: 320,
  },
  editDock: {
    flexDirection: "column",
    alignItems: "stretch",
    width: "100%",
    maxWidth: 640,
    padding: 10,
    gap: 10,
    borderRadius: 22,
  },
  editHint: { fontSize: 14, lineHeight: 20, paddingHorizontal: 4 },
  field: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  tuneRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  mix: {
    paddingHorizontal: 12,
    paddingTop: 4,
  },
  clock: {
    flex: 1,
    textAlign: "center",
    fontSize: 14,
    fontVariant: ["tabular-nums"],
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
  dockBtn: {
    minWidth: 56,
    minHeight: Platform.OS === "android" ? 48 : 44,
    paddingHorizontal: 12,
    borderRadius: 24,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  // Wide enough for the longest label, so nothing moves when Scroll or the speed changes.
  dockBtnWide: {
    minWidth: 120,
  },
  textPanel: {
    alignSelf: "center",
    width: "92%",
    maxWidth: 420,
    paddingHorizontal: 20,
    paddingVertical: 12,
    gap: 8,
    borderRadius: 28,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 8,
  },
  textRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 52,
  },
  textRowLabel: {
    flex: 1,
    fontSize: 16,
    fontWeight: "500",
  },
  // iOS aligns a switch to the top by itself.
  lyricsSwitch: { alignSelf: "center" },
  sizeStep: {
    minWidth: 60,
    fontSize: 14,
    textAlign: "center",
  },
  dockLabel: {
    fontSize: 14,
    fontWeight: "700",
  },
});
