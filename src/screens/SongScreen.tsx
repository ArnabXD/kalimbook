import {
  type StaticScreenProps,
  useNavigation,
} from "@react-navigation/native";
import {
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
  Linking,
  Modal,
  PixelRatio,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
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
import { scheduleOnRN } from "react-native-worklets";

import { DockButton, DockLabel } from "../components/DockButton";
import { HeaderButton, Icon } from "../components/Icon";
import { KalimbaDiagram } from "../components/KalimbaDiagram";
import { NotationGuideModal } from "../components/NotationGuideModal";
import { NoteLine } from "../components/NoteLine";
import { SIDE_PANE, useLayout } from "../layout";
import {
  baseOf,
  keysUsedOf,
  lowerOf,
  parseSongBlocks,
  parseTuning,
  songFor,
  tineCount,
  tinesOf,
  usedTines,
} from "../songs";
import {
  getNoteSizeIdx,
  getNotesOnly,
  getSong,
  recordLastSong,
  setNoteSizeIdx,
  setNotesOnly as persistNotesOnly,
  useLibraryState,
} from "../storage";
import { FONTS, NOTE_SIZES, type Palette, usePalette } from "../theme";
import { Text } from "../components/Text";

const SCROLL_SPEEDS = [
  { label: "Slow", pxPerSec: 18 },
  { label: "Medium", pxPerSec: 30 },
  { label: "Fast", pxPerSec: 48 },
] as const;
const SCROLL_PIXELS_PER_POINT = PixelRatio.get();

function Warning({ c, mark, children }: { c: Palette; mark?: string; children: ReactNode }) {
  return (
    <View style={[styles.skipBanner, { backgroundColor: c.warnSoft, borderTopColor: c.border }]}>
      {mark && <Text style={[styles.skipMark, { color: c.warn }]}>{mark}</Text>}
      <Text style={[styles.skipText, { color: c.warn }]}>{children}</Text>
    </View>
  );
}

export default function SongScreen({
  route,
}: StaticScreenProps<{ id: string }>) {
  useKeepAwake();
  const navigation = useNavigation();
  const c = usePalette();
  const { wide, insets, root } = useLayout();
  const { isFavorite, toggleFavorite, kalimba } = useLibraryState();
  const original = useMemo(() => getSong(route.params.id), [route.params.id]);
  const lower = useMemo(
    () => (original ? lowerOf(original, kalimba) : null),
    [original, kalimba],
  );
  const [playLower, setPlayLower] = useState(false);
  const chosen = playLower && lower ? lower.song : original;
  const song = useMemo(() => chosen && songFor(chosen, kalimba), [chosen, kalimba]);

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
  // Carry subpixel movement across frames while following the native scroll position.
  const scrollRemainder = useSharedValue(0);
  const contentHeight = useSharedValue(0);
  const layoutHeight = useSharedValue(0);

  // Still at the title when the screen turns wide: the notes, now beside it, start at the top.
  const infoHeight = useRef(0);
  useLayoutEffect(() => {
    if (wide && offset.get() < infoHeight.current) {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }
  }, [wide, offset, scrollRef]);

  const saved = song ? isFavorite(song.id) : false;
  const defaultShowTines = Boolean(song && song.tuning.length > 0);
  const showTines = song && toggledTinesFor === song.id ? !defaultShowTines : defaultShowTines;

  useEffect(() => {
    if (song) recordLastSong(song.id);
  }, [song]);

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
      const dt = Math.min((timeSincePreviousFrame ?? 0) / 1000, 0.1);
      const pixels = scrollRemainder.get() + pxPerSec * dt * SCROLL_PIXELS_PER_POINT;
      const wholePixels = Math.floor(pixels);
      scrollRemainder.set(pixels - wholePixels);
      const from = offset.get();
      const next = Math.min(max, from + wholePixels / SCROLL_PIXELS_PER_POINT);
      if (next > from) scrollTo(scrollRef, 0, next, false);
      if (next >= max) scheduleOnRN(setScrolling, false);
    },
    [pxPerSec, scrollRemainder, offset, contentHeight, layoutHeight, scrollRef],
  );
  const autoScroll = useFrameCallback(step, false);

  useEffect(() => {
    scrollRemainder.set(0);
    autoScroll.setActive(scrolling);
  }, [scrolling, autoScroll, scrollRemainder]);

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
  const activeTines = useMemo(() => (song ? usedTines(song) : undefined), [song]);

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
  }, [navigation, song, saved, toggleFavorite, c]);

  if (!song) {
    return (
      <View style={[styles.missing, { backgroundColor: c.bg }]}>
        <Text style={[styles.missingText, { color: c.text }]}>
          Song not found.
        </Text>
      </View>
    );
  }

  const noteSize = NOTE_SIZES[sizeIdx];
  const needsRetune = tuningChanges.length > 0;
  const hasSkipped = song.skipped > 0;
  const tines = tinesOf(kalimba);
  const missing = keysUsedOf(song).filter((k) => !tines.includes(baseOf(k)));
  const dockBottomPad = Math.max(insets.bottom, 12);

  const info = (
    <View
      style={styles.info}
      onLayout={(e) => {
        infoHeight.current = e.nativeEvent.layout.height;
      }}
    >
      {/* Editorial Title & Credits */}
      <View style={styles.titleBlock}>
        <Text
          accessibilityRole="header"
          style={[styles.title, { color: c.text }]}
        >
          {song.title}
        </Text>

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

      {song.timing && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setScrolling(false);
            navigation.navigate("Play", { id: song.id, lower: playLower });
          }}
          style={({ pressed }) => [
            styles.playAlong,
            { backgroundColor: c.accent, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Icon name="play" filled size={18} color={c.onAccent} />
          <Text style={[styles.playAlongText, { color: c.onAccent }]}>
            Play along
          </Text>
        </Pressable>
      )}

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
                  ? `Retune ${tineCount(tuningChanges.length)}`
                  : "Standard tuning"}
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

        {missing.length > 0 && (
          <Warning c={c}>
            Your kalimba has no{" "}
            <Text style={{ fontFamily: FONTS.notes }}>{missing.join(" ")}</Text>.{" "}
            {/* A lowered song only uses tines this kalimba has. */}
            {lower
              ? "Tap Lower below to play the song on the tines you have."
              : `Skip or hum ${missing.length > 1 ? "these notes" : "this note"}.`}
          </Warning>
        )}

        {hasSkipped && (
          <Warning c={c} mark="×">
            No tine for {song.skipped} note{song.skipped > 1 ? "s" : ""}. Skip
            or hum where marked.
          </Warning>
        )}

        {song.timing?.bpmUnsure && (
          <Warning c={c}>
            The tempo is a guess. The source gives none, so change the speed
            in Play along if it feels wrong.
          </Warning>
        )}

        {song.octavesUnsure && (
          <Warning c={c}>
            Check octaves by ear. The source left out octave marks, so some
            notes may be an octave too high or low.
          </Warning>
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
              kalimba={kalimba}
              tuning={tuningChanges}
              used={activeTines}
            />
            <Text style={[styles.diagramHint, { color: c.subtle }]}>
              {needsRetune
                ? "Highlighted copper tines need retuning. Brighter silver tines are used in this song."
                : "Brighter tines are used in this song; dimmed tines stay unplucked."}
            </Text>
          </View>
        )}
      </View>
    </View>
  );

  return (
    <View
      style={[root, { backgroundColor: c.bg }]}
    >
      {wide && (
        <ScrollView
          style={SIDE_PANE}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[styles.sideContent, { paddingBottom: dockBottomPad }]}
        >
          {info}
        </ScrollView>
      )}
      <View style={styles.root}>
        <Animated.ScrollView
          ref={scrollRef}
          style={{ backgroundColor: c.bg }}
          contentInsetAdjustmentBehavior="automatic"
          // Keeps the line being read in place when the screen turns or the text changes size.
          maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: 0 }}
          onScrollBeginDrag={handleScrollBeginDrag}
          onLayout={(e) => {
            layoutHeight.set(e.nativeEvent.layout.height);
          }}
          onContentSizeChange={(_w, h) => {
            contentHeight.set(h);
          }}
          contentContainerStyle={[
            styles.page,
            { paddingBottom: 120 + dockBottomPad },
          ]}
        >
          {!wide && info}

          {/* Song Sections & Phrase Cards */}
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

            return (
              <View
                key={i}
                style={[
                  styles.phraseCard,
                  {
                    backgroundColor: c.card,
                    borderColor: block.suspect ? c.accent : c.border,
                  },
                ]}
              >
                {!notesOnly && block.lyric && (
                  <Text style={[styles.lyric, { color: c.muted }]}>
                    {block.lyric}
                  </Text>
                )}
                <NoteLine text={block.notes} size={noteSize} c={c} />
                {block.suspect && (
                  <View
                    style={[
                      styles.suspectPill,
                      { backgroundColor: c.accentSoft },
                    ]}
                  >
                    <Icon
                      name="triangle-alert"
                      size={13}
                      color={c.accent}
                    />
                    <Text style={[styles.suspectText, { color: c.accent }]}>
                      Check octave by ear
                    </Text>
                  </View>
                )}
              </View>
            );
          })}

          {/* Source Attribution Link */}
          {song.url && <Pressable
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
          </Pressable>}
        </Animated.ScrollView>

        {/* Bottom Musician Control Dock */}
        <View
          style={[
            styles.dockWrap,
            {
              paddingBottom: dockBottomPad,
            },
          ]}
          pointerEvents="box-none"
        >
          <View
            style={[
              styles.dock,
              {
                backgroundColor: c.card,
                borderColor: c.borderStrong,
                shadowColor: c.shadow,
              },
            ]}
          >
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
              <DockLabel color={c.text}>{SCROLL_SPEEDS[speedIdx].label}</DockLabel>
            </DockButton>
          </View>
        </View>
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
    paddingHorizontal: 16,
    gap: 8,
    maxWidth: 640,
    width: "100%",
    alignSelf: "center",
  },
  info: { gap: 12, marginBottom: 12 },
  sideContent: { paddingLeft: 16, paddingTop: 8 },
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
  playAlong: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 24,
  },
  playAlongText: { fontSize: 16, fontWeight: "700" },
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
    left: 12,
    right: 12,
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
