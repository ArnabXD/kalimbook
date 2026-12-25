import {
  type StaticScreenProps,
  useNavigation,
  usePreventRemove,
} from "@react-navigation/native";
import { type ReactNode, useEffect, useLayoutEffect, useMemo, useState } from "react";
import {
  AccessibilityInfo,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  View,
} from "react-native";
import { useKeepAwake } from "expo-keep-awake";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { HeaderButton, Icon } from "../components/Icon";
import { NotationGuideModal } from "../components/NotationGuideModal";
import { BlockList } from "../components/song/Blocks";
import {
  type Reading,
  ReadingContext,
  type Screen,
  ScreenContext,
  useEditor,
  useReading,
  useScreen,
} from "../components/song/context";
import { DockButton, DockLabel } from "../components/song/DockButton";
import { EditDock, confirmDiscard } from "../components/song/EditDock";
import { usePage } from "../components/song/page";
import { START, createPlayer, setTuneAt, tuneAt, watchTune } from "../components/song/player";
import { ScrollDock, TuneDock } from "../components/song/ReadDock";
import { TitleBlock } from "../components/song/TitleBlock";
import { TuningCard } from "../components/song/TuningCard";
import { Text } from "../components/Text";
import { createEditor, createViews, idOf, inherit, isDirty } from "../editor";
import type { Song } from "../library";
import { pluck, rest } from "../playback";
import { lowerOf, parseSongBlocks, plucksOf, tineHz } from "../songs";
import {
  NEW_SONG,
  getNoteSizeIdx,
  getNotesOnly,
  getSong,
  recordLastSong,
  recordingOf,
  recordingShift,
  setNoteSizeIdx,
  setNotesOnly as persistNotesOnly,
  toggleFavorite,
  useLibrary,
} from "../storage";
import { NOTE_SIZES, type Palette, usePalette } from "../theme";

/** What "New song" starts from. */
const BLANK: Song = { id: NEW_SONG, title: "", tuning: [], skipped: 0, lines: [] };

/**
 * The page of one song, read and edited. It draws the frame: what changes with a tap is read by the
 * parts that show it, from the editor's store, so that this is not redrawn.
 */
export default function SongScreen({
  route,
}: StaticScreenProps<{ id: string }>) {
  useKeepAwake();
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const keyCount = useLibrary((library) => library.keyCount);
  const { id } = route.params;
  // The whole params: saving an edit sets them again, and an edited song keeps its id.
  const original = useMemo(
    () => (route.params.id === NEW_SONG ? BLANK : getSong(route.params.id)),
    [route.params],
  );
  const lower = useMemo(() => {
    // A new song has no notes to move down.
    if (!original || original === BLANK) return null;
    const moved = lowerOf(original, keyCount);
    // The same blocks, so that the switch redraws them in place.
    moved?.song.lines.forEach((line, i) => inherit(line, original.lines[i]));
    return moved;
  }, [original, keyCount]);
  const [playLower, setPlayLower] = useState(false);
  const shown = playLower && lower ? lower.song : original;

  // One of each for each song.
  const { editor, player } = useMemo(() => {
    const editor = createEditor(
      { pause: () => player.pause(), say: AccessibilityInfo.announceForAccessibility },
      id === NEW_SONG,
    );
    const player = createPlayer(editor);
    return { editor, player };
  }, [id]);
  const { page, rootRef, scrollRef, wordsRef } = usePage(editor);

  const [sizeIdx, setSizeIdx] = useState(() =>
    getNoteSizeIdx(2, NOTE_SIZES.length - 1),
  );
  const [notesOnly, setNotesOnly] = useState(() => getNotesOnly());
  const [guideOpen, setGuideOpen] = useState(false);
  const [textOptionsOpen, setTextOptionsOpen] = useState(false);
  // A closed Modal is still drawn, so each is mounted when first opened, and stays for its way out.
  const [used, setUsed] = useState({ guide: false, textOptions: false });
  if ((guideOpen && !used.guide) || (textOptionsOpen && !used.textOptions))
    setUsed({ guide: used.guide || guideOpen, textOptions: used.textOptions || textOptionsOpen });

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
  // Over the recording, the notes sound in the singer's key.
  const shift = useMemo(
    () => (hasRecording && original ? recordingShift(original.id) : 0),
    [hasRecording, original],
  );

  const screen = useMemo<Screen | null>(
    () =>
      original && {
        original,
        editor,
        player,
        page,
        wordsRef,
        source: { id: original.id, file: recordingFile, hasRecording },
        shift,
        views: createViews(!hasRecording),
        sound: (tine) => pluck(tineHz(tine, original.tuning, shift)),
        startEdit: (block) => {
          editor.set({ scrolling: false });
          player.pause();
          setTuneAt(START);
          // Edits are made to the song as it is written, not an octave down.
          setPlayLower(false);
          editor.open(original, block);
        },
      },
    [original, editor, player, page, wordsRef, recordingFile, hasRecording, shift],
  );

  // Of the song as read: none of it is worked out again while it is edited.
  const reading = useMemo<Reading | null>(() => {
    if (!shown) return null;
    const { blocks } = parseSongBlocks(shown);
    const keys = blocks.map((b) => (b.type === "phrase" ? idOf(shown.lines[b.line]) : undefined));
    const plucks = plucksOf(blocks, shown.tuning, !hasRecording, shift);
    const starts = new Map<number | string, number>();
    plucks.forEach((p) => {
      const key = keys[p.block]!;
      if (!starts.has(key)) starts.set(key, p.at);
    });
    return { shown, plucks, starts, keys };
  }, [shown, hasRecording, shift]);

  // By id: the song is a new object after each save.
  const songId = original?.id;
  useEffect(() => {
    if (songId && songId !== NEW_SONG) recordLastSong(songId);
  }, [songId]);
  // Back leaves without closing the editor: let go of what tapped tines hold.
  useEffect(() => rest, []);
  // The next song starts from its start.
  useEffect(() => () => setTuneAt(START), [songId]);
  // Leaving the song, or switching it to the lower key, stops the tune.
  useEffect(() => player.pause, [player, songId, playLower]);
  // The page follows the block that sounds.
  useEffect(() => {
    let last: number | undefined;
    return watchTune(() => {
      // While editing, the loop's plucks are the open block's own.
      const block = editor.get().draft ? undefined : reading?.plucks[tuneAt.index]?.block;
      if (block === last) return;
      last = block;
      if (block !== undefined) page.showBlock(reading!.keys[block]!);
    });
  }, [editor, page, reading]);

  if (!screen || !reading) {
    return (
      <View style={[styles.missing, { backgroundColor: c.bg }]}>
        <Text style={[styles.missingText, { color: c.text }]}>
          Song not found.
        </Text>
      </View>
    );
  }

  const changeSize = (delta: number) => {
    const next = Math.max(0, Math.min(NOTE_SIZES.length - 1, sizeIdx + delta));
    setNoteSizeIdx(next);
    setSizeIdx(next);
  };
  const toggleLyricsMode = () => {
    persistNotesOnly(!notesOnly);
    setNotesOnly(!notesOnly);
  };

  const dockBottomPad = Math.max(insets.bottom, 12);
  const leftPad = Math.max(16, insets.left);
  const rightPad = Math.max(16, insets.right);
  const { url } = reading.shown;

  return (
    <ScreenContext value={screen}>
      <ReadingContext value={reading}>
        <SongHeader
          c={c}
          onTextOptions={setTextOptionsOpen}
          onGuide={setGuideOpen}
        />
        <LeaveGuard />
        <View ref={rootRef} style={[styles.root, { backgroundColor: c.bg }]}>
          <Animated.ScrollView
            ref={scrollRef}
            style={{ backgroundColor: c.bg }}
            contentInsetAdjustmentBehavior="automatic"
            automaticallyAdjustKeyboardInsets
            keyboardShouldPersistTaps="handled"
            onScrollBeginDrag={() => editor.set({ scrolling: false })}
            onScroll={(e) => page.scrolled(e.nativeEvent.contentOffset.y)}
            scrollEventThrottle={32}
            onLayout={(e) => page.setViewHeight(e.nativeEvent.layout.height)}
            onContentSizeChange={(_w, h) => {
              page.contentHeight.set(h);
            }}
            contentContainerStyle={[
              styles.page,
              { paddingLeft: leftPad, paddingRight: rightPad },
            ]}
          >
            {/* Editorial Title & Credits */}
            <TitleBlock c={c} />

            {/* Tuning & Diagram Card */}
            <TuningCard
              keyCount={keyCount}
              lower={lower}
              playLower={playLower}
              setPlayLower={setPlayLower}
              c={c}
            />

            {/* Song Sections & Phrase Cards */}
            <BlockList notesOnly={notesOnly} size={NOTE_SIZES[sizeIdx]} c={c} />

            {/* Source Attribution Link */}
            {url && (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel="View source"
                onPress={() => Linking.openURL(url)}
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
            <Spacer bottom={dockBottomPad} />
          </Animated.ScrollView>

          {/* Bottom Musician Control Dock */}
          <DockWrap>
            <Dock c={c} />
          </DockWrap>

          {/* No dimming behind the panel: the song shows each change as it is made. */}
          {used.textOptions && (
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
                    label="A−, smaller notes"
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
                    label="A+, larger notes"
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
          )}

          {used.guide && (
            <NotationGuideModal
              visible={guideOpen}
              onClose={() => setGuideOpen(false)}
              c={c}
            />
          )}
        </View>
      </ReadingContext>
    </ScreenContext>
  );
}

/** The buttons in the navigation bar. */
function SongHeader({
  c,
  onTextOptions,
  onGuide,
}: {
  c: Palette;
  onTextOptions: (open: boolean) => void;
  onGuide: (open: boolean) => void;
}) {
  const navigation = useNavigation();
  const { original, startEdit } = useScreen();
    const editing = useEditor((s) => s.draft !== null);
  const songId = original.id;
  const saved = useLibrary((library) => library.favorites.includes(songId));
  useLayoutEffect(() => {
    navigation.setOptions({
      title: "",
      headerRight: () => (
        <View style={styles.headerActions}>
          <HeaderButton
            icon="text-size"
            label="Note size and lyrics"
            c={c}
            onPress={() => onTextOptions(true)}
          />
          {/* Gone while editing: the pencil would close the open block, and the editor has its own Save. */}
          {!editing && (
            <>
              <HeaderButton
                icon="pencil"
                label="Edit song"
                c={c}
                onPress={() => startEdit(null)}
              />
              <HeaderButton
                icon="star"
                label={saved ? "Remove from saved songs" : "Add to saved songs"}
                c={c}
                active={saved}
                onPress={() => toggleFavorite(songId)}
              />
            </>
          )}
          <HeaderButton
            icon="help"
            label="How to read kalimba tabs"
            c={c}
            onPress={() => onGuide(true)}
          />
        </View>
      ),
    });
  }, [navigation, songId, saved, c, startEdit, editing, onTextOptions, onGuide]);
  return null;
}

/** Asks before Back, by button or swipe, throws edits away. Saving stays on this page, so it does not ask. */
function LeaveGuard() {
  const navigation = useNavigation();
  const { original } = useScreen();
  const dirty = useEditor((s) => s.draft !== null && isDirty(s.draft, original));
  usePreventRemove(dirty, ({ data }) =>
    confirmDiscard(() => navigation.dispatch(data.action)),
  );
  return null;
}

/** Room at the end of the page to scroll it above the tools. */
function Spacer({ bottom }: { bottom: number }) {
  const { page } = useScreen();
  const editing = useEditor((s) => s.draft !== null);
  // iOS adds the keyboard's room by itself.
  const keyboard = useEditor((s) => (Platform.OS === "android" ? s.keyboard : 0));
  const { dock } = page;
  // A shared value, so that tools that change their size redraw nothing. Less the page's gap before this.
  const style = useAnimatedStyle(
    () => ({ height: (editing ? dock.get() + keyboard + 24 : 120 + bottom) - styles.page.gap }),
    [editing, keyboard, bottom],
  );
  return <Animated.View style={style} />;
}

/** Where the tools sit: at the bottom, or on the keyboard. */
function DockWrap({ children }: { children: ReactNode }) {
  const { page } = useScreen();
  const insets = useSafeAreaInsets();
  const keyboard = useEditor((s) => (s.draft ? s.keyboard : 0));
  const typing = keyboard > 0;
  return (
    <View
      onLayout={(e) => page.setDockHeight(e.nativeEvent.layout.height)}
      style={[
        styles.dockWrap,
        {
          bottom: typing ? keyboard : 0,
          paddingBottom: typing ? 4 : Math.max(insets.bottom, 12),
          left: Math.max(12, insets.left),
          right: Math.max(12, insets.right),
        },
      ]}
      pointerEvents="box-none"
    >
      {children}
    </View>
  );
}

/** The editor's tools, or what plays or scrolls the song. */
function Dock({ c }: { c: Palette }) {
  const editing = useEditor((s) => s.draft !== null);
  const timed = useReading().plucks.length > 0;
  if (editing) return <EditDock c={c} />;
  return timed ? <TuneDock c={c} /> : <ScrollDock c={c} />;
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
});
