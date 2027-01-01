import { LegendList, type LegendListRef } from "@legendapp/list/react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import {
  type ComponentRef,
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
  // For the collapsing header only: Reanimated moves it a frame behind the scroll.
  Animated as NativeAnimated,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewProps,
  StyleSheet,
  View,
} from "react-native";
import PagerView from "react-native-pager-view";
import Animated, {
  useEvent,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  FILTER_LABEL,
  FILTER_ORDER,
  FilterTabs,
} from "../components/FilterTabs";
import { HeaderButton, Icon } from "../components/Icon";
import { Separator, SongRow, useTitleLines } from "../components/SongRow";
import { Text } from "../components/Text";
import { SIDE_PANE, useLayout } from "../layout";
import {
  FILTERS,
  type FilterKey,
  type SongSummary,
  isChromatic,
  needs,
  searchSongs,
  summaryFor,
} from "../songs";
import { findSongs, useLibraryState } from "../storage";
import { FONTS, type Palette, usePalette } from "../theme";

/** A page's rows: a line about the results, then the songs. */
type Row = SongSummary | "summary";

const AnimatedPager = Animated.createAnimatedComponent(PagerView);

const TUNED_HELPER = "Retune the listed tines before playing.";

export default function HomeScreen() {
  const navigation = useNavigation();
  const c = usePalette();
  const { wide, insets, root } = useLayout();
  const titleLines = useTitleLines();
  const { songs: stored, favorites, lastSongId, kalimba: chosen } = useLibraryState();
  // Follows the kalimba only while Home is in view, or redrawing the lists holds up taps on My kalimba.
  const [kalimba, setKalimba] = useState(chosen);
  useFocusEffect(useCallback(() => setKalimba(chosen), [chosen]));
  const songs = useMemo(
    // The same list on 17 and 21 keys in C, so nothing redraws.
    () =>
      isChromatic(kalimba.keyCount) || kalimba.tineOne !== 0
        ? stored.map((s) => summaryFor(s, kalimba))
        : stored,
    [stored, kalimba],
  );
  const readySongs = useMemo(() => songs.filter(FILTERS.ready), [songs]);

  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const deferredQuery = useDeferredValue(query);
  const [page, setPage] = useState(0);
  const pagerRef = useRef<ComponentRef<typeof PagerView>>(null);
  /** Underline position in tabs: 0 is the first tab, 1 the second. */
  const position = useSharedValue(0);
  // Runs on the UI thread, so the underline stays with the finger.
  const onPageScroll = useEvent<{ position: number; offset: number }>(
    (event) => {
      "worklet";
      position.set(event.position + event.offset);
    },
    ["onPageScroll"],
  );
  // The card and tabs lie over the pages and move up with the current page's scroll,
  // until only the tabs are left.
  const [scrollY] = useState(() => new NativeAnimated.Value(0));
  const [cardHeight, setCardHeight] = useState(0);
  // The same nodes for good: with new ones the header keeps its old place until the next scroll.
  const [{ shownCard, headerY }] = useState(() => {
    const shownCard = new NativeAnimated.Value(1);
    const hidden = NativeAnimated.divide(scrollY, shownCard).interpolate({
      inputRange: [0, 1],
      outputRange: [0, -1],
      extrapolate: "clamp",
    });
    return { shownCard, headerY: NativeAnimated.multiply(hidden, shownCard) };
  });
  const [stripHeight, setStripHeight] = useState(0);
  const [pagerHeight, setPagerHeight] = useState(0);
  const pageRef = useRef(0);
  const offsets = useRef<number[]>([]);
  const lists = useRef<(LegendListRef | null)[]>([]);
  const setList = useCallback((i: number, list: LegendListRef | null) => {
    lists.current[i] = list;
  }, []);
  const setOffset = useCallback((i: number, y: number, atEnd: boolean) => {
    // After a turn the list can be too short to reach its place: keep it for turning back.
    if (atEnd && y < (offsets.current[i] ?? 0)) return;
    offsets.current[i] = y;
  }, []);
  // The lists start below the card, so a scrolled one moves with its height to keep its songs in place.
  const lastCardHeight = useRef(0);
  useLayoutEffect(() => {
    const by = cardHeight - lastCardHeight.current;
    lastCardHeight.current = cardHeight;
    lists.current.forEach((list, i) => {
      const y = offsets.current[i] ?? 0;
      if (!by || y <= 0) return;
      const offset = Math.max(0, y + by);
      // Now, not on the scroll event: the height can change again before that comes.
      offsets.current[i] = offset;
      list?.scrollToOffset({ offset, animated: false });
    });
  }, [cardHeight]);
  /** Scrolls the other pages so that each agrees with the header as it is now. */
  const syncPages = useCallback(() => {
    const from = pageRef.current;
    const hidden = Math.min(offsets.current[from] ?? 0, cardHeight);
    lists.current.forEach((list, i) => {
      const own = offsets.current[i] ?? 0;
      const y = hidden < cardHeight ? hidden : Math.max(own, cardHeight);
      if (i !== from && y !== own) {
        list?.scrollToOffset({ offset: y, animated: false });
      }
    });
  }, [cardHeight]);
  const showPage = useCallback((next: number) => {
    pageRef.current = next;
    setPage(next);
  }, []);
  const changeFilter = useCallback(
    (f: FilterKey) => {
      const next = FILTER_ORDER.indexOf(f);
      syncPages();
      // Also marks the page to build before the pager gets there.
      showPage(next);
      pagerRef.current?.setPage(next);
    },
    [syncPages, showPage],
  );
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
        // Android only.
        onOpen: () => setSearchOpen(true),
        onClose: () => setSearchOpen(false),
      },
      headerRight: () => (
        // shortcut: Android hides these while search is open, but React Native before 0.89 still
        // sends them taps (react-native#59524). Remove searchOpen once on 0.89.
        <View
          style={styles.headerButtons}
          pointerEvents={searchOpen ? "none" : "auto"}
        >
          {/* The audio library has no microphone recorder on web. */}
          {Platform.OS !== "web" && (
            <HeaderButton
              icon="audio-lines"
              label="Tuner"
              text={Platform.OS === "android" ? "Tuner" : undefined}
              c={c}
              onPress={() => navigation.navigate("Tuner")}
            />
          )}
          <HeaderButton
            icon="settings"
            label="Settings"
            c={c}
            onPress={() => navigation.navigate("Settings")}
          />
        </View>
      ),
    });
  }, [navigation, c, searchOpen]);

  const q = deferredQuery.trim().toLowerCase();

  const matches = useMemo(() => (q ? searchSongs(songs, q, findSongs) : songs), [songs, q]);

  // Hidden pages are drawn after the one in view.
  const laterMatches = useDeferredValue(matches);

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

  const spotlight = useMemo(
    () =>
      !q && spotlightSong ? (
        <SpotlightCard
          song={spotlightSong}
          isResume={isResume}
          titleLines={titleLines}
          c={c}
          onOpen={() => openSong(spotlightSong.id)}
          onShuffle={handleShuffle}
        />
      ) : null,
    [q, spotlightSong, isResume, titleLines, c, openSong, handleShuffle],
  );

  return (
    <View
      style={[root, { backgroundColor: c.bg }]}
    >
      {wide && spotlight && (
        <ScrollView
          style={SIDE_PANE}
          contentContainerStyle={[styles.sideContent, { paddingBottom: Math.max(insets.bottom, 12) }]}
        >
          {spotlight}
        </ScrollView>
      )}
      <View
        style={[styles.root, styles.clip]}
        onLayout={(e) => setPagerHeight(e.nativeEvent.layout.height)}
      >
        <AnimatedPager
          ref={pagerRef}
          style={styles.root}
          // Typed for a JavaScript handler; Reanimated passes it a worklet.
          onPageScroll={onPageScroll as never}
          onPageSelected={(e) => showPage(e.nativeEvent.position)}
          onPageScrollStateChanged={(e) => {
            if (e.nativeEvent.pageScrollState === "dragging") syncPages();
          }}
          keyboardDismissMode="on-drag"
          // All tabs stay built: building one during a swipe stutters.
          offscreenPageLimit={FILTER_ORDER.length - 1}
        >
          {FILTER_ORDER.map((f, i) => (
            <View key={f} collapsable={false}>
              <SongPage
                filter={f}
                index={i}
                scrollY={scrollY}
                headerHeight={cardHeight + stripHeight}
                minHeight={pagerHeight + cardHeight}
                setList={setList}
                setOffset={setOffset}
                active={i === page}
                matches={i === page ? matches : laterMatches}
                q={q}
                query={query}
                songCount={songs.length}
                favorites={favorites}
                titleLines={titleLines}
                c={c}
                onSelect={openSong}
                onChangeFilter={changeFilter}
              />
            </View>
          ))}
        </AnimatedPager>
        <NativeAnimated.View
          style={[
            styles.header,
            {
              backgroundColor: c.bg,
              transform: [{ translateY: headerY }],
            },
          ]}
        >
          <View
            style={[styles.column, styles.columnPad, styles.cardTop]}
            onLayout={(e) => {
              const { height } = e.nativeEvent.layout;
              setCardHeight(height);
              shownCard.setValue(height);
            }}
          >
            {!wide && spotlight}
          </View>
          <View
            style={[styles.tabStripWrap, { borderBottomColor: c.border }]}
            onLayout={(e) => setStripHeight(e.nativeEvent.layout.height)}
          >
            <View style={styles.column}>
              <FilterTabs
                filter={FILTER_ORDER[page]}
                position={position}
                onChange={changeFilter}
                contentStyle={styles.columnPad}
                c={c}
              />
            </View>
          </View>
        </NativeAnimated.View>
      </View>
    </View>
  );
}

const SongPage = memo(function SongPage({
  filter,
  index,
  scrollY,
  headerHeight,
  minHeight,
  setList,
  setOffset,
  active,
  matches,
  q,
  query,
  songCount,
  favorites,
  titleLines,
  c,
  onSelect,
  onChangeFilter,
}: {
  filter: FilterKey;
  index: number;
  scrollY: NativeAnimated.Value;
  headerHeight: number;
  minHeight: number;
  setList: (i: number, list: LegendListRef | null) => void;
  setOffset: (i: number, y: number, atEnd: boolean) => void;
  active: boolean;
  matches: SongSummary[];
  q: string;
  query: string;
  songCount: number;
  favorites: string[];
  titleLines: number | undefined;
  c: Palette;
  onSelect: (id: string) => void;
  onChangeFilter: (f: FilterKey) => void;
}) {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const listRef = useRef<LegendListRef>(null);
  /** Held from a turn until the next drag. */
  const turn = useRef({ height: 0, held: false });
  useLayoutEffect(() => {
    setList(index, listRef.current);
    return () => setList(index, null);
  }, [index, setList]);
  const renderScroll = useCallback(
    (props: ScrollViewProps) => (
      <NativeAnimated.ScrollView
        {...props}
        onScroll={NativeAnimated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: true, listener: props.onScroll },
        )}
      />
    ),
    [scrollY],
  );
  const favSet = useMemo(() => new Set(favorites), [favorites]);
  const found = useMemo(
    () =>
      matches.filter((s) =>
        filter === "saved" ? favSet.has(s.id) : FILTERS[filter](s),
      ),
    [matches, filter, favSet],
  );
  const hasSummary = Boolean(q) || filter === "tuned";
  const rows = useMemo<Row[]>(
    () => [...(hasSummary ? (["summary"] as const) : []), ...found],
    [hasSummary, found],
  );
  const matchSummary = `${found.length} match${found.length === 1 ? "" : "es"} in ${FILTER_LABEL[filter]}`;
  // With a search the keyboard covers the middle, so that message stays near the top.
  const centerEmpty = found.length === 0 && !q;

  useEffect(() => {
    if (q) listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [q]);

  // accessibilityLiveRegion is Android only. The delay waits for a pause in typing.
  useEffect(() => {
    if (!active || !q || Platform.OS !== "ios") return;
    const timer = setTimeout(
      () => AccessibilityInfo.announceForAccessibility(matchSummary),
      700,
    );
    return () => clearTimeout(timer);
  }, [active, q, matchSummary]);

  const summary = (
    <View style={styles.metaRow}>
      <Text
        accessibilityLiveRegion={active ? "polite" : "none"}
        style={[styles.helperText, { color: c.muted }]}
      >
        {q ? matchSummary : TUNED_HELPER}
      </Text>
      {q && filter !== "all" && matches.length > found.length && (
        <Pressable
          accessibilityRole="button"
          onPress={() => onChangeFilter("all")}
          hitSlop={{ top: 14, bottom: 14, left: 10, right: 10 }}
        >
          <Text style={[styles.linkAction, { color: c.accent }]}>
            See all {matches.length}
          </Text>
        </Pressable>
      )}
    </View>
  );

  const renderRow = ({ item }: { item: Row }) =>
    item === "summary" ? (
      summary
    ) : (
      <SongRow
        song={item}
        saved={favSet.has(item.id)}
        titleLines={titleLines}
        c={c}
        onSelect={onSelect}
      />
    );

  return (
    <LegendList
      ref={listRef}
      style={styles.root}
      renderScrollComponent={renderScroll}
      onScrollBeginDrag={() => {
        turn.current.held = false;
      }}
      onScroll={({ nativeEvent: e }) => {
        const { height } = e.layoutMeasurement;
        const { y } = e.contentOffset;
        const t = turn.current;
        if (t.height && t.height !== height) t.held = true;
        t.height = height;
        setOffset(index, y, t.held && y >= e.contentSize.height - height);
      }}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      data={rows}
      keyExtractor={(row) =>
        typeof row === "string" ? row : String(row.id)
      }
      contentContainerStyle={[
        styles.list,
        centerEmpty && styles.listEmpty,
        {
          // Tall enough for any tab to keep the card scrolled away.
          minHeight,
          paddingTop: headerHeight + styles.list.paddingTop,
          paddingBottom:
            Platform.OS === "ios"
              ? Math.max(88, insets.bottom + 72)
              : Math.max(24, insets.bottom + 16),
        },
      ]}
      ItemSeparatorComponent={Separator}
      ListFooterComponentStyle={centerEmpty && styles.emptyCentered}
      ListFooterComponent={
        found.length > 0 ? undefined : songCount === 0 ? (
          <View style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: c.text }]}>
              No songs yet
            </Text>
            <Text style={[styles.emptyBody, { color: c.muted }]}>
              Add a playlist to fill this list.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => navigation.navigate("Libraries")}
              style={[
                styles.emptyBtn,
                { backgroundColor: c.accentSoft },
              ]}
            >
              <Text style={[styles.emptyBtnText, { color: c.accent }]}>
                Add a playlist
              </Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.empty}>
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
                  onPress={() => onChangeFilter(q ? "all" : "ready")}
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
                      : "Browse ready songs"}
                  </Text>
                </Pressable>
              )}
          </View>
        )
      }
      renderItem={renderRow}
      // Rows are only drawn again when their data or this changes.
      extraData={renderRow}
      getItemType={(row) => (typeof row === "string" ? row : "song")}
      recycleItems
      // About the height of a song row. The default of 100 prepares too few.
      estimatedItemSize={64}
      // The default of 250 leaves blank gaps on hard flings.
      drawDistance={1000}
      // On iOS this scrolls the list whenever paddingTop changes, so it would open with the card hidden.
      maintainVisibleContentPosition={{ size: Platform.OS !== "ios" }}
    />
  );
});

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
    song.tuning.length > 0 ? `Tune ${song.tuning.length}` : "Standard tuning",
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

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  list: {
    paddingTop: 8,
    paddingBottom: 36,
    paddingHorizontal: 16,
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
    fontFamily: FONTS.notes,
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
  clip: { overflow: "hidden" },
  header: { position: "absolute", top: 0, left: 0, right: 0 },
  // Kept without a card too, because headerY divides by this height.
  cardTop: { paddingTop: 8 },
  column: {
    maxWidth: 640,
    width: "100%",
    alignSelf: "center",
  },
  listEmpty: { flexGrow: 1 },
  columnPad: { paddingHorizontal: 16 },
  sideContent: { paddingLeft: 16, paddingTop: 8 },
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
