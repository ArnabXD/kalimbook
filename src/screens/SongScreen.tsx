import {
  type StaticScreenProps,
  useNavigation,
} from "@react-navigation/native";
import {
  type ComponentRef,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Linking,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useKeepAwake } from "expo-keep-awake";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { KalimbaDiagram } from "../components/KalimbaDiagram";
import { NotationGuideModal } from "../components/NotationGuideModal";
import { NoteLine } from "../components/NoteLine";
import {
  byId,
  parseSongBlocks,
  parseTuning,
  usedTines,
} from "../songs";
import {
  getNoteSizeIdx,
  getNotesOnly,
  recordLastSong,
  setNoteSizeIdx,
  setNotesOnly as persistNotesOnly,
  useLibraryState,
} from "../storage";
import { FONTS, NOTE_SIZES, type Palette, usePalette } from "../theme";

const SCROLL_SPEEDS = [
  { label: "Slow", pxPerSec: 18 },
  { label: "Med", pxPerSec: 30 },
  { label: "Fast", pxPerSec: 48 },
] as const;

export default function SongScreen({
  route,
}: StaticScreenProps<{ id: number }>) {
  useKeepAwake();
  const navigation = useNavigation();
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const song = byId(route.params.id);
  const { isFavorite, toggleFavorite } = useLibraryState();

  const [sizeIdx, setSizeIdx] = useState(() =>
    getNoteSizeIdx(2, NOTE_SIZES.length - 1),
  );
  const [notesOnly, setNotesOnly] = useState(() => getNotesOnly());
  const [toggledTinesFor, setToggledTinesFor] = useState<number | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);

  // Hands-free auto-scroll state
  const [scrolling, setScrolling] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(1);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const offsetRef = useRef(0);
  const maxOffsetRef = useRef(0);
  const contentHeightRef = useRef(0);
  const layoutHeightRef = useRef(0);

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

  // Smooth requestAnimationFrame auto-scroll loop
  useEffect(() => {
    if (!scrolling) return;
    let raf = 0;
    let lastTs = 0;
    const pxPerSec = SCROLL_SPEEDS[speedIdx].pxPerSec;

    const tick = (ts: number) => {
      if (lastTs === 0) lastTs = ts;
      const dt = Math.min((ts - lastTs) / 1000, 0.1);
      lastTs = ts;

      const max = Math.max(0, contentHeightRef.current - layoutHeightRef.current);
      maxOffsetRef.current = max;

      if (max > 0 && offsetRef.current < max) {
        const next = Math.min(max, offsetRef.current + pxPerSec * dt);
        offsetRef.current = next;
        scrollRef.current?.scrollTo({ y: next, animated: false });
        if (next >= max) {
          setScrolling(false);
          return;
        }
      } else if (max > 0) {
        setScrolling(false);
        return;
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [scrolling, speedIdx]);

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    offsetRef.current = e.nativeEvent.contentOffset.y;
  };

  const handleScrollBeginDrag = () => {
    if (scrolling) setScrolling(false);
  };

  const { credits, blocks } = useMemo(
    () => (song ? parseSongBlocks(song) : { credits: [], blocks: [] }),
    [song],
  );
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              saved ? "Remove from saved songs" : "Save song"
            }
            accessibilityState={{ selected: saved }}
            onPress={() => toggleFavorite(song.id)}
            hitSlop={6}
            style={({ pressed }) => [
              styles.headerIconBtn,
              {
                backgroundColor: saved ? c.accentSoft : c.card,
                borderColor: saved ? c.accent : c.border,
                opacity: pressed ? 0.65 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.starIcon,
                { color: saved ? c.accent : c.muted },
              ]}
            >
              {saved ? "★" : "☆"}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="How to read kalimba tabs"
            onPress={() => setGuideOpen(true)}
            hitSlop={6}
            style={({ pressed }) => [
              styles.headerIconBtn,
              {
                backgroundColor: c.card,
                borderColor: c.border,
                opacity: pressed ? 0.65 : 1,
              },
            ]}
          >
            <Text style={[styles.guideIcon, { color: c.accent }]}>?</Text>
          </Pressable>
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
  const dockBottomPad = Math.max(insets.bottom, 12);

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <ScrollView
        ref={scrollRef}
        style={{ backgroundColor: c.bg }}
        contentInsetAdjustmentBehavior="automatic"
        scrollEventThrottle={16}
        onScroll={handleScroll}
        onScrollBeginDrag={handleScrollBeginDrag}
        onLayout={(e) => {
          layoutHeightRef.current = e.nativeEvent.layout.height;
        }}
        onContentSizeChange={(_w, h) => {
          contentHeightRef.current = h;
        }}
        contentContainerStyle={[
          styles.page,
          { paddingBottom: 112 + dockBottomPad },
        ]}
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

        {/* Tuning & 17-Key Diagram Card */}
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
              {showTines ? "Hide" : "Tines"}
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

          {showTines && (
            <View style={styles.diagramWrap}>
              <KalimbaDiagram
                c={c}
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
        <View style={styles.sheet}>
          {blocks.map((block, i) => {
            if (block.type === "heading") {
              return (
                <View key={i} style={styles.sectionHeader}>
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
                    <Text style={[styles.suspectText, { color: c.accent }]}>
                      ⚠ Check octave by ear
                    </Text>
                  </View>
                )}
              </View>
            );
          })}
        </View>

        {/* Source Attribution Link */}
        <Pressable
          accessibilityRole="link"
          onPress={() => Linking.openURL(song.url)}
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
            View original sargam ↗
          </Text>
        </Pressable>
      </ScrollView>

      {/* Bottom Musician Control Dock */}
      <View
        style={[
          styles.dockWrap,
          { paddingBottom: dockBottomPad },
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
          {/* Auto-scroll toggle */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              scrolling ? "Pause auto-scroll" : "Start auto-scroll"
            }
            accessibilityState={{ selected: scrolling }}
            onPress={() => setScrolling((v) => !v)}
            style={({ pressed }) => [
              styles.dockPlay,
              {
                backgroundColor: scrolling ? c.accent : c.accentSoft,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.dockPlayText,
                { color: scrolling ? c.onAccent : c.accent },
              ]}
            >
              {scrolling ? "❚❚  Pause" : "▶  Scroll"}
            </Text>
          </Pressable>

          {/* Scroll speed */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Scroll speed ${SCROLL_SPEEDS[speedIdx].label}. Tap to change.`}
            onPress={cycleSpeed}
            style={({ pressed }) => [
              styles.dockBtn,
              { backgroundColor: c.well, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Text style={[styles.dockSmallLabel, { color: c.text }]}>
              {SCROLL_SPEEDS[speedIdx].label}
            </Text>
          </Pressable>

          <View style={[styles.dockDivider, { backgroundColor: c.border }]} />

          {/* Lyrics / Notes-only toggle */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              notesOnly ? "Show lyrics" : "Show notes only"
            }
            accessibilityState={{ selected: notesOnly }}
            onPress={toggleLyricsMode}
            style={({ pressed }) => [
              styles.dockBtn,
              {
                backgroundColor: notesOnly ? c.accentSoft : c.well,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.dockSmallLabel,
                { color: notesOnly ? c.accent : c.text },
              ]}
            >
              {notesOnly ? "Notes" : "Lyrics"}
            </Text>
          </Pressable>

          <View style={[styles.dockDivider, { backgroundColor: c.border }]} />

          {/* Font size controls */}
          <View style={styles.sizer}>
            <DockSizeBtn
              c={c}
              label="A−"
              hint="Smaller notes"
              disabled={sizeIdx === 0}
              onPress={() => changeSize(-1)}
            />
            <DockSizeBtn
              c={c}
              label="A+"
              hint="Larger notes"
              disabled={sizeIdx === NOTE_SIZES.length - 1}
              onPress={() => changeSize(1)}
            />
          </View>
        </View>
      </View>

      <NotationGuideModal
        visible={guideOpen}
        onClose={() => setGuideOpen(false)}
        c={c}
      />
    </View>
  );
}

function DockSizeBtn({
  c,
  label,
  hint,
  disabled,
  onPress,
}: {
  c: Palette;
  label: string;
  hint: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.sizeBtn,
        { opacity: disabled ? 0.3 : pressed ? 0.6 : 1 },
      ]}
    >
      <Text style={[styles.sizeLabel, { color: c.text }]}>{label}</Text>
    </Pressable>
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
    gap: 8,
  },
  headerIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  starIcon: {
    fontSize: 17,
    lineHeight: 20,
  },
  guideIcon: {
    fontSize: 16,
    fontWeight: "700",
  },
  page: {
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 14,
  },
  titleBlock: {
    gap: 10,
  },
  title: {
    fontFamily: FONTS.serif,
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
    fontFamily: FONTS.mono,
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
    fontFamily: FONTS.mono,
    fontSize: 16,
    fontWeight: "800",
  },
  skipText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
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
    gap: 8,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 14,
    marginBottom: 2,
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
    marginTop: 12,
    alignSelf: "center",
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 20,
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
    gap: 5,
    padding: 5,
    borderRadius: 26,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 8,
  },
  dockPlay: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  dockPlayText: {
    fontSize: 13,
    fontWeight: "700",
  },
  dockBtn: {
    minHeight: 40,
    paddingHorizontal: 10,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  dockSmallLabel: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  dockDivider: {
    width: StyleSheet.hairlineWidth,
    height: 22,
  },
  sizer: {
    flexDirection: "row",
    alignItems: "center",
  },
  sizeBtn: {
    minWidth: 36,
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  sizeLabel: {
    fontSize: 14,
    fontWeight: "700",
  },
});
