import { LegendList, type LegendListRef } from "@legendapp/list/react-native";
import { useNavigation } from "@react-navigation/native";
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
  Animated,
  Platform,
  Pressable,
  type ScrollViewProps,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { GestureDetector } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  FILTER_LABEL,
  FilterTabs,
  useFilterSwipe,
} from "../components/FilterTabs";
import { HeaderButton, Icon } from "../components/Icon";
import { NotationGuideModal } from "../components/NotationGuideModal";
import { SettingsModal } from "../components/SettingsModal";
import { StickyFrom, StickyHeader } from "../components/StickyHeader";
import {
  FILTERS,
  type FilterKey,
  type SongSummary,
  needs,
  searchSongs,
} from "../songs";
import { findSongs, useLibraryState } from "../storage";
import { FONTS, type Palette, usePalette } from "../theme";

/** The list's rows: a line about the results, then the songs. */
type Row = SongSummary | "summary";

function Separator() {
  const c = usePalette();
  return <View style={[styles.separator, { backgroundColor: c.border }]} />;
}

// Legend List's own sticky rows lose their place when the list jumps or its header resizes
// (LegendApp/legend-list#650, #564), so React Native pins the list header instead.
// Legend List puts one view of its own before the header.
const STICKY_INDICES = [1];
const renderScroll = (props: ScrollViewProps) => (
  <Animated.ScrollView
    {...props}
    stickyHeaderIndices={STICKY_INDICES}
    StickyHeaderComponent={StickyHeader}
  />
);

const TUNED_HELPER = "Retune a few tines by a half step before playing.";

export default function HomeScreen() {
  const navigation = useNavigation();
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  // Two lines cut titles off at the accessibility text sizes.
  const titleLines = fontScale > 1.4 ? undefined : 2;
  const leftPad = Math.max(16, insets.left);
  const rightPad = Math.max(16, insets.right);
  const wideColumn = width - leftPad - rightPad > 640;
  const { songs, favorites, lastSongId } = useLibraryState();
  const readySongs = useMemo(() => songs.filter(FILTERS.ready), [songs]);

  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const { filter, changeFilter, position, slideStyle, swipe, entered } =
    useFilterSwipe(width);
  const [guideOpen, setGuideOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // A share of the list, not an index, because the list changes with the libraries.
  const [pick, setPick] = useState(() => Math.random());
  // Set when Shuffle is pressed; stops mattering once lastSongId changes (a song was opened).
  const [shuffledFrom, setShuffledFrom] = useState<{
    id: string | null;
  } | null>(null);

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
              text={Platform.OS === "android" ? "Tuner" : undefined}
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
          <HeaderButton
            icon="gearshape"
            label="Settings"
            c={c}
            onPress={() => setSettingsOpen(true)}
          />
        </View>
      ),
    });
  }, [navigation, c]);

  const q = deferredQuery.trim().toLowerCase();
  const favSet = useMemo(() => new Set(favorites), [favorites]);

  const matchesFilter = useCallback(
    (s: SongSummary, f: FilterKey) =>
      f === "saved" ? favSet.has(s.id) : FILTERS[f](s),
    [favSet],
  );

  const matches = useMemo(() => (q ? searchSongs(songs, q, findSongs) : songs), [songs, q]);
  const found = useMemo(
    () => matches.filter((s) => matchesFilter(s, filter)),
    [matches, filter, matchesFilter],
  );
  const hasSummary = Boolean(q) || filter === "tuned";
  const rows = useMemo<Row[]>(
    () => [...(hasSummary ? (["summary"] as const) : []), ...found],
    [hasSummary, found],
  );
  const matchSummary = `${found.length} match${found.length === 1 ? "" : "es"} in ${FILTER_LABEL[filter]}`;

  const topInset = insets.top;
  const listRef = useRef<LegendListRef>(null);
  // iOS adds room below the content for the home indicator and, from iOS 26, the search bar.
  const bottomRoom =
    Platform.OS === "ios"
      ? insets.bottom + (parseInt(Platform.Version, 10) >= 26 ? 52 : 0)
      : 0;
  // The list limits scrollToOffset to the insets it knows, and iOS does not report automatic ones.
  useLayoutEffect(() => {
    if (Platform.OS !== "ios") return;
    listRef.current?.reportContentInset({ top: topInset, bottom: bottomRoom });
  }, [topInset, bottomRoom]);
  useEffect(() => {
    if (!q) return;
    // iOS adds the top inset outside the content, so its top is a negative offset.
    const offset = Platform.OS === "ios" ? -topInset : 0;
    listRef.current?.scrollToOffset({ offset, animated: false });
  }, [q, topInset]);

  // A new tab starts at its first rows, with the tab strip pinned above them.
  const scrollY = useRef(0);
  const [stripY, setStripY] = useState(0);
  const [listHeight, setListHeight] = useState(0);
  // On iOS the list also runs under the status bar and the collapsed title bar.
  const covered = Platform.OS === "ios" ? topInset + 54 : 0;
  const pinnedOffset = Math.max(0, stripY - covered);
  const [pinned, setPinned] = useState(false);
  // With a search the keyboard covers the middle, so that message stays near the top.
  const centerEmpty = found.length === 0 && !q;
  const largeTitle = Platform.OS === "ios" ? 52 : 0;
  // Pinned: enough to keep the strip in place when changing to a short tab.
  // Otherwise: an empty tab fills the screen exactly, so it does not scroll.
  const minHeight = pinned
    ? listHeight - bottomRoom + pinnedOffset
    : centerEmpty
      ? listHeight - bottomRoom - covered - largeTitle
      : undefined;
  useLayoutEffect(() => {
    if (scrollY.current > pinnedOffset) {
      listRef.current?.scrollToOffset({
        offset: pinnedOffset,
        animated: false,
      });
    }
    // Only a tab change should move the list, not a new layout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entered]);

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
    () => songs.find((s) => s.id === lastSongId),
    [songs, lastSongId],
  );

  const shuffled = shuffledFrom !== null && shuffledFrom.id === lastSongId;
  const isResume = Boolean(lastSong) && !shuffled;
  const spotlightSong = isResume
    ? lastSong
    : readySongs[Math.floor(pick * readySongs.length)];

  const handleShuffle = useCallback(() => {
    if (readySongs.length <= 1) return;
    let next = pick;
    // Never land on the song already shown (the resume song is not the pick).
    while (
      readySongs[Math.floor(next * readySongs.length)].id === spotlightSong?.id
    ) {
      next = Math.random();
    }
    setPick(next);
    setShuffledFrom({ id: lastSongId });
  }, [readySongs, pick, spotlightSong, lastSongId]);

  const openSong = useCallback(
    (id: string) => navigation.navigate("Song", { id }),
    [navigation],
  );

  const renderSong = useCallback(
    (item: SongSummary) => (
      <Animated.View style={slideStyle}>
        <SongRow
          song={item}
          saved={favSet.has(item.id)}
          titleLines={titleLines}
          leftPad={leftPad}
          rightPad={rightPad}
          wideColumn={wideColumn}
          c={c}
          onSelect={openSong}
        />
      </Animated.View>
    ),
    [
      slideStyle,
      favSet,
      titleLines,
      leftPad,
      rightPad,
      wideColumn,
      c,
      openSong,
    ],
  );

  const tabStrip = (
    <View
      style={[
        styles.tabStripWrap,
        { backgroundColor: c.bg, borderBottomColor: c.border },
        pinned && {
          borderBottomColor: c.borderStrong,
          boxShadow: `0 3px 8px ${c.shadow}24`,
        },
        !wideColumn && {
          marginLeft: -leftPad,
          marginRight: -rightPad,
        },
      ]}
    >
      <FilterTabs
        filter={filter}
        position={position}
        onChange={changeFilter}
        contentStyle={
          wideColumn
            ? styles.tabsWide
            : { paddingLeft: leftPad, paddingRight: rightPad }
        }
        c={c}
      />
    </View>
  );

  const summary = (
    <View style={styles.metaRow}>
      <Text
        accessibilityLiveRegion="polite"
        style={[styles.helperText, { color: c.muted }]}
      >
        {q ? matchSummary : TUNED_HELPER}
      </Text>
      {q && filter !== "all" && matches.length > found.length && (
        <Pressable
          accessibilityRole="button"
          onPress={() => changeFilter("all")}
          hitSlop={{ top: 14, bottom: 14, left: 10, right: 10 }}
        >
          <Text style={[styles.linkAction, { color: c.accent }]}>
            See all {matches.length}
          </Text>
        </Pressable>
      )}
    </View>
  );

  const renderRow = ({ item }: { item: Row }) => {
    if (item === "summary") return summary;
    return renderSong(item);
  };

  return (
    <>
      <GestureDetector gesture={swipe}>
        <View style={styles.root}>
          <StickyFrom value={stripY}>
            <LegendList
              ref={listRef}
              scrollToOverflowEnabled
              onScroll={(e) => {
                const { y } = e.nativeEvent.contentOffset;
                scrollY.current = y;
                // Offsets are rounded to pixels, so allow a point of slack.
                setPinned(y >= pinnedOffset - 1);
              }}
              style={{ backgroundColor: c.bg }}
              contentInsetAdjustmentBehavior="automatic"
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              data={rows}
              keyExtractor={(row) =>
                typeof row === "string" ? row : String(row.id)
              }
              contentContainerStyle={[
                styles.list,
                {
                  paddingLeft: leftPad,
                  paddingRight: rightPad,
                  minHeight,
                  paddingBottom:
                    Platform.OS === "ios"
                      ? centerEmpty
                        ? 0
                        : Math.max(88, insets.bottom + 72)
                      : Math.max(24, insets.bottom + 16),
                },
              ]}
              ItemSeparatorComponent={Separator}
              ListHeaderComponent={
                <>
                  {/* The strip starts where this view ends. */}
                  <View
                    onLayout={(e) =>
                      setStripY(
                        styles.list.paddingTop + e.nativeEvent.layout.height,
                      )
                    }
                  >
                    {!q && spotlightSong && (
                      <SpotlightCard
                        song={spotlightSong}
                        isResume={isResume}
                        titleLines={titleLines}
                        c={c}
                        onOpen={() => openSong(spotlightSong.id)}
                        onShuffle={handleShuffle}
                      />
                    )}
                  </View>
                  {tabStrip}
                </>
              }
              ListFooterComponentStyle={centerEmpty && styles.emptyCentered}
              ListFooterComponent={
                found.length > 0 ? undefined : songs.length === 0 ? (
                  <Animated.View style={[styles.empty, slideStyle]}>
                    <Text style={[styles.emptyTitle, { color: c.text }]}>
                      No songs yet
                    </Text>
                    <Text style={[styles.emptyBody, { color: c.muted }]}>
                      Kalimba comes without songs. Add a library to fill this
                      list.
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setSettingsOpen(true)}
                      style={[
                        styles.emptyBtn,
                        { backgroundColor: c.accentSoft },
                      ]}
                    >
                      <Text style={[styles.emptyBtnText, { color: c.accent }]}>
                        Add a library
                      </Text>
                    </Pressable>
                  </Animated.View>
                ) : (
                  <Animated.View style={[styles.empty, slideStyle]}>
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
                          onPress={() => changeFilter(q ? "all" : "ready")}
                          style={[
                            styles.emptyBtn,
                            { backgroundColor: c.accentSoft },
                          ]}
                        >
                          <Text
                            style={[styles.emptyBtnText, { color: c.accent }]}
                          >
                            {q
                              ? `Show all ${matches.length} matches`
                              : "Browse Ready in C"}
                          </Text>
                        </Pressable>
                      )}
                  </Animated.View>
                )
              }
              renderItem={renderRow}
              // Rows are only drawn again when their data or this changes.
              extraData={renderRow}
              getItemType={(row) => (typeof row === "string" ? row : "song")}
              recycleItems
              // The default of 250 leaves blank gaps on hard flings.
              drawDistance={1000}
              renderScrollComponent={renderScroll}
              onLayout={(e) => setListHeight(e.nativeEvent.layout.height)}
            />
          </StickyFrom>
        </View>
      </GestureDetector>

      <NotationGuideModal
        visible={guideOpen}
        onClose={() => setGuideOpen(false)}
        c={c}
      />
      <SettingsModal
        visible={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        c={c}
      />
    </>
  );
}

function SpotlightCard({
  song,
  isResume,
  titleLines,
  c,
  onOpen,
  onShuffle,
}: {
  song: SongSummary;
  isResume: boolean;
  titleLines: number | undefined;
  c: Palette;
  onOpen: () => void;
  onShuffle: () => void;
}) {
  const sub = song.subtitle;
  const { keys } = song;
  const keysText = keys.join(" ");
  const statusLabel = [
    isResume ? "Continue" : "Picked for you",
    song.tuning.length > 0 ? `Tune ${song.tuning.length}` : "Standard C",
    keys.length > 0 ? `${keys.length} keys` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <View
      style={[
        styles.spotlight,
        { backgroundColor: c.card, borderColor: c.border },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${isResume ? "Continue playing" : "Ready to play"} ${song.title}. ${needs(song)}`}
        onPress={onOpen}
        android_ripple={{ color: c.surfaceMuted }}
        style={({ pressed }) => [
          styles.spotlightBody,
          { opacity: pressed && Platform.OS === "ios" ? 0.7 : 1 },
        ]}
      >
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
            maxFontSizeMultiplier={2}
            style={[styles.spotlightSub, { color: c.muted }]}
            numberOfLines={titleLines === undefined ? undefined : 1}
          >
            {sub}
          </Text>
        )}
        {!!keysText && (
          <View
            style={[
              styles.spotlightNotesBox,
              { backgroundColor: c.surfaceMuted },
            ]}
          >
            <Text
              maxFontSizeMultiplier={1.5}
              style={[styles.spotlightNotes, { color: c.text }]}
              numberOfLines={2}
            >
              {keysText}
            </Text>
          </View>
        )}
      </Pressable>

      <View style={[styles.spotlightFooter, { borderTopColor: c.border }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open ${song.title}`}
          onPress={onOpen}
          style={styles.spotlightStatus}
        >
          <View
            style={[
              styles.statusDot,
              { backgroundColor: song.tuning.length > 0 ? c.accent : c.ok },
            ]}
          />
          <Text
            maxFontSizeMultiplier={1.8}
            style={[styles.spotlightMeta, { color: c.muted }]}
            numberOfLines={1}
          >
            {statusLabel}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Shuffle, pick another song"
          hitSlop={{ top: 8, bottom: 8, left: 6, right: 8 }}
          onPress={onShuffle}
          android_ripple={{ color: c.border }}
          style={({ pressed }) => [
            styles.shuffleBtn,
            {
              backgroundColor: c.well,
              borderColor: c.borderStrong,
              opacity: pressed && Platform.OS === "ios" ? 0.65 : 1,
            },
          ]}
        >
          <Icon name="shuffle" size={13} color={c.text} />
          <Text
            maxFontSizeMultiplier={1.4}
            style={[styles.shuffleText, { color: c.text }]}
          >
            Shuffle
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const SongRow = memo(function SongRow({
  song,
  saved,
  titleLines,
  leftPad,
  rightPad,
  wideColumn,
  c,
  onSelect,
}: {
  song: SongSummary;
  saved: boolean;
  titleLines: number | undefined;
  leftPad: number;
  rightPad: number;
  wideColumn: boolean;
  c: Palette;
  onSelect: (id: string) => void;
}) {
  const sub = song.subtitle;
  const keysText = song.keys.join(" ");
  const stacked = titleLines === undefined;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${song.title}. ${sub ? `${sub}. ` : ""}${needs(song)}${saved ? ". Saved." : ""}`}
      onPress={() => onSelect(song.id)}
      android_ripple={{ color: c.well }}
      style={({ pressed }) => [
        styles.row,
        stacked && styles.rowStacked,
        wideColumn
          ? styles.rowWide
          : {
              marginLeft: -leftPad,
              marginRight: -rightPad,
              paddingLeft: leftPad,
              paddingRight: rightPad,
            },
        pressed && Platform.OS === "ios" && { backgroundColor: c.surfaceMuted },
      ]}
    >
      <View style={[styles.rowBody, stacked && styles.rowBodyStacked]}>
        <Text
          style={[styles.title, { color: c.text }]}
          numberOfLines={titleLines}
        >
          {song.title}
        </Text>
        {(sub || keysText) && (
          <Text
            maxFontSizeMultiplier={1.5}
            style={[styles.subtitle, { color: c.muted }]}
            numberOfLines={stacked ? undefined : 1}
          >
            {sub}
            {sub && keysText ? " · " : ""}
            {keysText ? (
              <Text style={[styles.notesPreview, { color: c.subtle }]}>
                {keysText}
              </Text>
            ) : null}
          </Text>
        )}
      </View>

      <View style={styles.rowTrail}>
        {saved && (
          <View accessibilityElementsHidden>
            <Icon name="star.fill" size={14} color={c.accent} />
          </View>
        )}
        {song.tuning.length > 0 && (
          <View style={[styles.badge, { backgroundColor: c.accentSoft }]}>
            <Text style={[styles.badgeText, { color: c.accent }]}>
              Tune {song.tuning.length}
            </Text>
          </View>
        )}
        <View accessibilityElementsHidden>
          <Icon name="chevron.right" size={14} color={c.subtle} />
        </View>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  list: {
    paddingTop: 8,
    paddingBottom: 36,
    maxWidth: 640,
    width: "100%",
    alignSelf: "center",
  },
  headerButtons: {
    flexDirection: "row",
    alignItems: "center",
    gap: Platform.OS === "ios" ? 12 : 0,
  },
  spotlight: {
    marginBottom: 12,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  spotlightBody: {
    paddingHorizontal: 16,
    paddingTop: 15,
    paddingBottom: 12,
    gap: 6,
  },
  spotlightTitle: {
    fontFamily: FONTS.serif,
    fontSize: 21,
    lineHeight: 26,
    fontWeight: "700",
  },
  spotlightSub: {
    fontSize: 13.5,
    lineHeight: 18,
  },
  spotlightNotesBox: {
    marginTop: 2,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  spotlightNotes: {
    fontFamily: FONTS.mono,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
    letterSpacing: 0.3,
  },
  spotlightFooter: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  spotlightStatus: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    minHeight: 32,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  spotlightMeta: {
    fontSize: 13,
    fontWeight: "600",
  },
  shuffleBtn: {
    minHeight: 34,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 12,
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  shuffleText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  tabStripWrap: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tabsWide: {
    paddingHorizontal: 0,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingTop: 10,
    paddingBottom: 6,
  },
  helperText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  linkAction: {
    fontSize: 13,
    fontWeight: "700",
  },
  separator: {
    height: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 56,
    gap: 12,
  },
  rowWide: {
    marginHorizontal: -12,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  rowStacked: {
    flexDirection: "column",
    alignItems: "flex-start",
    paddingVertical: 12,
    gap: 6,
  },
  rowBody: {
    flex: 1,
    paddingVertical: 12,
    gap: 3,
  },
  rowBodyStacked: {
    flex: 0,
    width: "100%",
    paddingVertical: 0,
  },
  title: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: "600",
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  notesPreview: {
    fontFamily: FONTS.mono,
    fontSize: 12.5,
    lineHeight: 17,
    letterSpacing: 0.2,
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
  emptyCentered: {
    flexGrow: 1,
    justifyContent: "center",
  },
  empty: {
    alignItems: "center",
    gap: 8,
    padding: 28,
    marginTop: 12,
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
    marginTop: 8,
    minHeight: Platform.OS === "android" ? 48 : 44,
    justifyContent: "center",
    paddingHorizontal: 20,
    borderRadius: 22,
  },
  emptyBtnText: {
    fontSize: 14,
    fontWeight: "700",
  },
});
