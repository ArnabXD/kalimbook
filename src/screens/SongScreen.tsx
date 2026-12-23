import {
  type StaticScreenProps,
  useNavigation,
} from "@react-navigation/native";
import {
  type ComponentRef,
  type ReactNode,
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
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from "react-native";
import { useKeepAwake } from "expo-keep-awake";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { HeaderButton, Icon } from "../components/Icon";
import { KalimbaDiagram } from "../components/KalimbaDiagram";
import { NotationGuideModal } from "../components/NotationGuideModal";
import { NoteLine } from "../components/NoteLine";
import {
  lowerOf,
  parseSongBlocks,
  parseTuning,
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
import { FONTS, NOTE_SIZES, usePalette } from "../theme";
import { Text } from "../components/Text";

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
  const original = useMemo(() => getSong(route.params.id), [route.params.id]);
  const lower = useMemo(
    () => (original ? lowerOf(original, keyCount) : null),
    [original, keyCount],
  );
  const [playLower, setPlayLower] = useState(false);
  const song = playLower && lower ? lower.song : original;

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
    // These events arrive late and rounded, so during auto-scroll they would pull it backwards.
    if (!scrolling) offsetRef.current = e.nativeEvent.contentOffset.y;
  };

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
            icon="textformat.size"
            label="Note size and lyrics"
            c={c}
            onPress={() => setTextOptionsOpen(true)}
          />
          <HeaderButton
            icon={saved ? "star.fill" : "star"}
            label={saved ? "Remove from saved songs" : "Save song"}
            c={c}
            active={saved}
            onPress={() => toggleFavorite(song.id)}
          />
          <HeaderButton
            icon="questionmark.circle"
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
  const dockBottomPad = Math.max(insets.bottom, 12);
  const leftPad = Math.max(16, insets.left);
  const rightPad = Math.max(16, insets.right);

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
          {
            paddingLeft: leftPad,
            paddingRight: rightPad,
            paddingBottom: 120 + dockBottomPad,
          },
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
        <View style={styles.sheet}>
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
                      name="exclamationmark.triangle"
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
        </View>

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
          <Icon name="arrow.up.right" size={14} color={c.accent} />
        </Pressable>}
      </ScrollView>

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
              name={scrolling ? "pause.fill" : "play.fill"}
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
            <Icon name="speedometer" size={18} color={c.muted} />
            <DockLabel color={c.text}>{SCROLL_SPEEDS[speedIdx].label}</DockLabel>
          </DockButton>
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
