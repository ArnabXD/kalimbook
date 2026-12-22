import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useNavigation } from "@react-navigation/native";
import { SymbolView } from "expo-symbols";
import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AccessibilityInfo,
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { KalimbaEmblem } from "../components/KalimbaDiagram";
import { NotationGuideModal } from "../components/NotationGuideModal";
import {
  FILTERS,
  type FilterKey,
  type Song,
  byId,
  needs,
  searchSongs,
  songs,
  statusOf,
  subtitleOf,
} from "../songs";
import { useLibraryState } from "../storage";
import { FONTS, type Palette, usePalette } from "../theme";

type IconName = "chevron.right" | "star.fill" | "questionmark.circle" | "tuningfork";

const MATERIAL_ICON: Record<
  IconName,
  React.ComponentProps<typeof MaterialIcons>["name"]
> = {
  "chevron.right": "chevron-right",
  "star.fill": "star",
  "questionmark.circle": "help-outline",
  tuningfork: "graphic-eq",
};

// SF Symbol on iOS; MaterialIcons elsewhere.
function Icon({
  name,
  size,
  color,
}: {
  name: IconName;
  size: number;
  color: string;
}) {
  return (
    <SymbolView
      name={name}
      size={size}
      tintColor={color}
      fallback={
        <MaterialIcons name={MATERIAL_ICON[name]} size={size} color={color} />
      }
    />
  );
}

function HeaderButton({
  icon,
  label,
  c,
  onPress,
}: {
  icon: IconName;
  label: string;
  c: Palette;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [
        Platform.OS === "ios"
          ? styles.helpBtnIos
          : [
              styles.helpBtn,
              {
                backgroundColor: c.accentSoft,
                borderColor: c.border,
              },
            ],
        { opacity: pressed ? 0.65 : 1 },
      ]}
    >
      <Icon name={icon} size={18} color={c.accent} />
    </Pressable>
  );
}

const Separator = () => <View style={styles.separator} />;

const readySongs = songs.filter(FILTERS.ready.test);

const FILTER_ORDER: FilterKey[] = ["ready", "all", "saved", "tuned"];

const FILTER_LABEL: Record<FilterKey, string> = {
  ready: "Ready in C",
  all: "All",
  saved: "Saved",
  tuned: "Needs tuning",
  skipped: "Skips notes",
};

const FILTER_HELPER: Record<FilterKey, string> = {
  ready: "Playable on standard C tuning with no missing notes.",
  all: "Every song in the library, sorted alphabetically.",
  saved: "Songs you bookmarked for quick practice.",
  tuned: "Retune 1–2 tines by a half step before playing.",
  skipped: "Contains a few out-of-range notes marked ×.",
};

export default function HomeScreen() {
  const navigation = useNavigation();
  const c = usePalette();
  const insets = useSafeAreaInsets();
  // Two lines cut titles off at the accessibility text sizes.
  const titleLines = useWindowDimensions().fontScale > 1.4 ? undefined : 2;
  const { favorites, lastSongId } = useLibraryState();

  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [filter, setFilter] = useState<FilterKey>("ready");
  const [guideOpen, setGuideOpen] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [pickIndex, setPickIndex] = useState(() =>
    Math.floor(Math.random() * readySongs.length),
  );
  // Set when Shuffle is pressed; stops mattering once lastSongId changes (a song was opened).
  const [shuffledFrom, setShuffledFrom] = useState<{ id: number | null } | null>(null);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (active) setReduceMotion(enabled);
    });
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduceMotion,
    );
    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerSearchBarOptions: {
        placeholder: "Song, film, singer or lyrics",
        autoCapitalize: "none",
        onChangeText: (e: { nativeEvent: { text: string } }) =>
          setQuery(e.nativeEvent.text),
      },
      headerRight: () => (
        <View style={styles.headerButtons}>
          {/* The audio library has no microphone recorder on web. */}
          {Platform.OS !== "web" && (
            <HeaderButton
              icon="tuningfork"
              label="Tuner"
              c={c}
              onPress={() => navigation.navigate("Tuner")}
            />
          )}
          <HeaderButton
            icon="questionmark.circle"
            label="How to read kalimba tabs"
            c={c}
            onPress={() => setGuideOpen(true)}
          />
        </View>
      ),
    });
  }, [navigation, c]);

  const q = deferredQuery.trim().toLowerCase();
  const favSet = useMemo(() => new Set(favorites), [favorites]);

  const counts = useMemo<Record<FilterKey, number>>(() => {
    let tuned = 0;
    let skipped = 0;
    for (const s of songs) {
      if (!s.skipped && s.tuning.length > 0) tuned++;
      if (s.skipped > 0) skipped++;
    }
    return {
      all: songs.length,
      ready: readySongs.length,
      saved: favorites.length,
      tuned,
      skipped,
    };
  }, [favorites.length]);

  const matchesFilter = useCallback(
    (s: Song, f: FilterKey) =>
      f === "saved" ? favSet.has(s.id) : FILTERS[f].test(s),
    [favSet],
  );

  const matches = useMemo(() => (q ? searchSongs(q) : songs), [q]);
  const found = useMemo(
    () => matches.filter((s) => matchesFilter(s, filter)),
    [matches, filter, matchesFilter],
  );
  const matchSummary = `${found.length} match${found.length === 1 ? "" : "es"} in ${FILTER_LABEL[filter]}`;

  const topInset = insets.top;
  const listRef = useRef<FlatList<Song>>(null);
  useEffect(() => {
    if (!q) return;
    // iOS adds the top inset outside the content, so its top is a negative offset.
    const offset = Platform.OS === "ios" ? -topInset : 0;
    listRef.current?.scrollToOffset({ offset, animated: false });
  }, [q, topInset]);

  // accessibilityLiveRegion is Android only. The delay waits for a pause in typing.
  useEffect(() => {
    if (!q || Platform.OS !== "ios") return;
    const timer = setTimeout(
      () => AccessibilityInfo.announceForAccessibility(matchSummary),
      700,
    );
    return () => clearTimeout(timer);
  }, [q, matchSummary]);

  const lastSong = useMemo(
    () => (lastSongId !== null ? byId(lastSongId) : undefined),
    [lastSongId],
  );

  const shuffled = shuffledFrom !== null && shuffledFrom.id === lastSongId;
  const isResume = Boolean(lastSong) && !shuffled;
  const spotlightSong = isResume
    ? lastSong
    : readySongs[pickIndex % readySongs.length];

  const handleShuffle = useCallback(() => {
    if (readySongs.length <= 1) return;
    let next = pickIndex;
    // Never land on the song already shown (the resume song is not at pickIndex).
    while (readySongs[next].id === spotlightSong?.id) {
      next = Math.floor(Math.random() * readySongs.length);
    }
    setPickIndex(next);
    setShuffledFrom({ id: lastSongId });
  }, [pickIndex, spotlightSong, lastSongId]);

  const openSong = useCallback(
    (id: number) => navigation.navigate("Song", { id }),
    [navigation],
  );

  const renderItem = useCallback(
    ({ item }: { item: Song }) => (
      <SongRow
        song={item}
        saved={favSet.has(item.id)}
        titleLines={titleLines}
        c={c}
        onSelect={openSong}
      />
    ),
    [favSet, titleLines, c, openSong],
  );

  // Only status filters carry a dot; "all" and "saved" have none.
  const dotColorForFilter = (f: FilterKey) =>
    f === "ready"
      ? c.ok
      : f === "tuned"
        ? c.accent
        : f === "skipped"
          ? c.warn
          : null;

  return (
    <>
      <FlatList
        ref={listRef}
        scrollToOverflowEnabled
        style={{ backgroundColor: c.bg }}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        data={found}
        keyExtractor={(s) => String(s.id)}
        contentContainerStyle={[
          styles.list,
          { paddingBottom: Math.max(88, insets.bottom + 72) },
        ]}
        ItemSeparatorComponent={Separator}
        ListHeaderComponent={
          <View style={styles.header}>
            {!q && spotlightSong && (
              <SpotlightCard
                song={spotlightSong}
                isResume={isResume}
                titleLines={titleLines}
                reduceMotion={reduceMotion}
                c={c}
                onOpen={() => openSong(spotlightSong.id)}
                onShuffle={handleShuffle}
              />
            )}

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.filterStrip}
              contentContainerStyle={styles.filters}
            >
              {FILTER_ORDER.map((f) => {
                const on = f === filter;
                const dot = dotColorForFilter(f);
                return (
                  <Pressable
                    key={f}
                    accessibilityRole="button"
                    accessibilityLabel={`${FILTER_LABEL[f]}, ${counts[f]} ${counts[f] === 1 ? "song" : "songs"}`}
                    accessibilityState={{ selected: on }}
                    onPress={() => setFilter(f)}
                    style={({ pressed }) => [
                      styles.chip,
                      {
                        backgroundColor: on ? c.accent : c.card,
                        borderColor: on ? c.accent : c.border,
                        opacity: pressed ? 0.8 : 1,
                      },
                    ]}
                  >
                    {dot && (
                      <View
                        style={[
                          styles.chipDot,
                          { backgroundColor: on ? c.onAccent : dot },
                        ]}
                      />
                    )}
                    <Text
                      style={[
                        styles.chipText,
                        { color: on ? c.onAccent : c.text },
                      ]}
                    >
                      {FILTER_LABEL[f]}
                    </Text>
                    <Text
                      style={[
                        styles.chipCount,
                        { color: on ? c.onAccent : c.subtle },
                      ]}
                    >
                      {counts[f]}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.metaRow}>
              <Text
                accessibilityLiveRegion="polite"
                style={[styles.helperText, { color: c.muted }]}
              >
                {q ? matchSummary : FILTER_HELPER[filter]}
              </Text>
              {q && filter !== "all" && matches.length > found.length && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setFilter("all")}
                  hitSlop={{ top: 14, bottom: 14, left: 10, right: 10 }}
                >
                  <Text style={[styles.linkAction, { color: c.accent }]}>
                    See all {matches.length}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        }
        ListEmptyComponent={
          <View
            style={[
              styles.empty,
              { backgroundColor: c.card, borderColor: c.border },
            ]}
          >
            <Text style={[styles.emptyTitle, { color: c.text }]}>
              {filter === "saved" && !q
                ? "No saved songs yet"
                : "No songs found"}
            </Text>
            <Text style={[styles.emptyBody, { color: c.muted }]}>
              {filter === "saved" && !q
                ? "Tap the star inside any song to keep your favorites handy here."
                : q && matches.length > 0
                  ? `No matches in “${FILTER_LABEL[filter]}”, but ${matches.length} match across all songs.`
                  : q
                    ? `Nothing matches “${query.trim()}”. Try a song title, film, or singer.`
                    : "Try switching to another filter above."}
            </Text>
            {filter !== "all" &&
              (q ? matches.length > 0 : filter === "saved") && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setFilter(q ? "all" : "ready")}
                  style={[styles.emptyBtn, { backgroundColor: c.accentSoft }]}
                >
                  <Text style={[styles.emptyBtnText, { color: c.accent }]}>
                    {q
                      ? `Show all ${matches.length} matches`
                      : "Browse Ready in C"}
                  </Text>
                </Pressable>
              )}
          </View>
        }
        renderItem={renderItem}
        initialNumToRender={12}
        maxToRenderPerBatch={8}
        windowSize={7}
        removeClippedSubviews
      />

      <NotationGuideModal
        visible={guideOpen}
        onClose={() => setGuideOpen(false)}
        c={c}
      />
    </>
  );
}

function SpotlightCard({
  song,
  isResume,
  titleLines,
  reduceMotion,
  c,
  onOpen,
  onShuffle,
}: {
  song: Song;
  isResume: boolean;
  titleLines: number | undefined;
  reduceMotion: boolean;
  c: Palette;
  onOpen: () => void;
  onShuffle?: () => void;
}) {
  const sub = subtitleOf(song);
  const status = statusOf(song);
  const statusColor =
    status === "ready" ? c.ok : status === "tuned" ? c.accent : c.warn;
  const statusLabel =
    status === "ready"
      ? "Standard C"
      : status === "tuned"
        ? `Tune ${song.tuning.length}`
        : `×${song.skipped} skip`;

  return (
    <View
      style={[
        styles.spotlight,
        {
          backgroundColor: c.card,
          borderColor: c.border,
          shadowColor: c.shadow,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${isResume ? "Continue playing" : "Ready to play"} ${song.title}. ${needs(song)}`}
        onPress={onOpen}
        style={({ pressed }) => [
          styles.spotlightTop,
          {
            opacity: pressed ? 0.85 : 1,
            // Always an array: React Native crashes in development when a transform is removed.
            transform: [{ scale: pressed && !reduceMotion ? 0.99 : 1 }],
          },
        ]}
      >
        <View style={styles.spotlightCopy}>
          <Text
            style={[styles.spotlightTitle, { color: c.text }]}
            // Any larger and long words split mid-word.
            maxFontSizeMultiplier={2}
            numberOfLines={titleLines}
          >
            {song.title}
          </Text>
          {!!sub && (
            <Text
              style={[styles.spotlightSub, { color: c.muted }]}
              numberOfLines={1}
            >
              {sub}
            </Text>
          )}
        </View>
        <KalimbaEmblem c={c} />
      </Pressable>

      <View style={[styles.spotlightFooter, { borderTopColor: c.border }]}>
        {/* Hidden from screen readers: the button above does and says the same. */}
        <Pressable
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          onPress={onOpen}
          hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}
          style={({ pressed }) => [
            styles.spotlightMeta,
            { opacity: pressed ? 0.65 : 1 },
          ]}
        >
          <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
          <Text style={[styles.spotlightStatus, { color: statusColor }]}>
            {statusLabel}
          </Text>
          <Text style={[styles.spotlightCta, { color: c.muted }]}>
            {isResume ? "· Continue" : "· Open tabs"}
          </Text>
        </Pressable>
        {onShuffle && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Shuffle, pick another song"
            hitSlop={12}
            onPress={onShuffle}
            style={({ pressed }) => [
              styles.shuffleBtn,
              { backgroundColor: c.well, opacity: pressed ? 0.6 : 1 },
            ]}
          >
            <Text style={[styles.shuffleText, { color: c.text }]}>Shuffle</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const SongRow = memo(function SongRow({
  song,
  saved,
  titleLines,
  c,
  onSelect,
}: {
  song: Song;
  saved: boolean;
  titleLines: number | undefined;
  c: Palette;
  onSelect: (id: number) => void;
}) {
  const sub = subtitleOf(song);
  const status = statusOf(song);
  const tone =
    status === "skipped" ? c.warn : status === "tuned" ? c.accent : c.ok;
  const badgeBg =
    status === "skipped"
      ? c.warnSoft
      : status === "tuned"
        ? c.accentSoft
        : c.okSoft;
  const badgeLabel =
    status === "skipped"
      ? `×${song.skipped}`
      : status === "tuned"
        ? `Tune ${song.tuning.length}`
        : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${song.title}. ${sub ? `${sub}. ` : ""}${needs(song)}${saved ? ". Saved." : ""}`}
      onPress={() => onSelect(song.id)}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: pressed ? c.surfaceMuted : c.card,
          borderColor: c.border,
        },
      ]}
    >
      <View style={[styles.rowDot, { backgroundColor: tone }]} />

      <View style={styles.rowBody}>
        <Text style={[styles.title, { color: c.text }]} numberOfLines={titleLines}>
          {song.title}
        </Text>
        {!!sub && (
          <Text style={[styles.subtitle, { color: c.muted }]} numberOfLines={1}>
            {sub}
          </Text>
        )}
      </View>

      <View style={styles.rowTrail}>
        {saved && (
          <View accessibilityElementsHidden>
            <Icon name="star.fill" size={15} color={c.accent} />
          </View>
        )}
        {badgeLabel && (
          <View style={[styles.badge, { backgroundColor: badgeBg }]}>
            <Text style={[styles.badgeText, { color: tone }]}>
              {badgeLabel}
            </Text>
          </View>
        )}
        <Icon name="chevron.right" size={14} color={c.subtle} />
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  list: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 36,
    maxWidth: 640,
    width: "100%",
    alignSelf: "center",
  },
  header: {
    gap: 12,
    marginBottom: 12,
  },
  headerButtons: {
    flexDirection: "row",
    gap: 16,
  },
  helpBtnIos: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  helpBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  spotlight: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 15,
    paddingBottom: 12,
    ...Platform.select({
      ios: {
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.06,
        shadowRadius: 10,
      },
      android: {
        elevation: 0,
      },
    }),
  },
  spotlightTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  spotlightCopy: {
    flex: 1,
    gap: 3,
  },
  spotlightTitle: {
    fontFamily: FONTS.serif,
    fontSize: 22,
    lineHeight: 27,
    fontWeight: "700",
  },
  spotlightSub: {
    fontSize: 14,
  },
  spotlightFooter: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  spotlightMeta: {
    flexDirection: "row",
    flexWrap: "wrap",
    flexShrink: 1,
    alignItems: "center",
    gap: 6,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  spotlightStatus: {
    fontSize: 13,
    fontWeight: "700",
  },
  spotlightCta: {
    fontSize: 13,
  },
  shuffleBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  shuffleText: {
    fontSize: 12,
    fontWeight: "700",
  },
  // Cancels the list's side padding, so chips scroll to the screen edge.
  filterStrip: {
    marginHorizontal: -16,
  },
  filters: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 2,
  },
  chip: {
    minHeight: Platform.OS === "android" ? 48 : 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  chipText: {
    fontSize: 14,
    fontWeight: "600",
  },
  chipCount: {
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 2,
  },
  helperText: {
    flex: 1,
    fontSize: 13,
  },
  linkAction: {
    fontSize: 13,
    fontWeight: "700",
  },
  separator: {
    height: 8,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 56,
    borderRadius: 15,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    gap: 12,
  },
  rowDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  rowBody: {
    flex: 1,
    paddingVertical: 13,
    gap: 2,
  },
  title: {
    fontSize: 16.5,
    lineHeight: 22,
    fontWeight: "600",
  },
  subtitle: {
    fontSize: 13.5,
    lineHeight: 18,
  },
  rowTrail: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  empty: {
    alignItems: "center",
    gap: 8,
    padding: 28,
    marginTop: 12,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
  },
  emptyTitle: {
    fontFamily: FONTS.serif,
    fontSize: 20,
    fontWeight: "700",
  },
  emptyBody: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  emptyBtn: {
    marginTop: 6,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
  },
  emptyBtnText: {
    fontSize: 14,
    fontWeight: "700",
  },
});
