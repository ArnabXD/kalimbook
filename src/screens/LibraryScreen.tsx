import { LegendList } from "@legendapp/list/react-native";
import { type StaticScreenProps, useNavigation } from "@react-navigation/native";
import { useCallback, useLayoutEffect, useMemo } from "react";
import {
  ActivityIndicator,
  Pressable,
  type ScrollViewProps,
  Share,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import { ScrollView } from "react-native-gesture-handler";

import { Icon, type IconName } from "../components/Icon";
import { NoticeText, confirm, useTasks } from "../components/LibraryActions";
import { Hint, usePageStyle } from "../components/Page";
import { Separator, SongRow, useSongRowLayout } from "../components/SongRow";
import { Text } from "../components/Text";
import { songsOf } from "../database";
import { shareLink } from "../links";
import { type SongSummary, songCount, summaryFor } from "../songs";
import {
  addLibrary,
  describeSource,
  exportLibrary,
  isImported,
  removeLibrary,
  useLibraryState,
} from "../storage";
import { usePalette } from "../theme";

// Gesture Handler's, like the rows in it, so a scroll cancels their press.
const renderScroll = (props: ScrollViewProps) => <ScrollView {...props} />;

/** One library: what is in it, and what can be done with it. */
export default function LibraryScreen({
  route: {
    params: { url },
  },
}: StaticScreenProps<{ url: string }>) {
  const navigation = useNavigation();
  const c = usePalette();
  const page = usePageStyle();
  const { titleLines, leftPad, rightPad, wideColumn } = useSongRowLayout();
  const { sources, songs, favorites, keyCount } = useLibraryState();
  const { busy, notice, say, run } = useTasks();
  const source = sources.find((s) => s.url === url);
  const name = source?.name;

  useLayoutEffect(() => {
    if (name) navigation.setOptions({ title: name });
  }, [navigation, name]);

  const inIt = useMemo(
    () => songsOf(songs, sources, url).map((s) => summaryFor(s, keyCount)),
    [songs, sources, url, keyCount],
  );
  const openSong = useCallback(
    (id: string) => navigation.navigate("Song", { id }),
    [navigation],
  );
  const favSet = useMemo(() => new Set(favorites), [favorites]);

  if (!source) {
    // Seen as the page closes after Remove.
    return (
      <View style={[styles.gone, { backgroundColor: c.bg }]}>
        <Hint>This playlist is no longer on your phone.</Hint>
      </View>
    );
  }
  const imported = isImported(url);

  const update = () =>
    run(
      url,
      async () => {
        const { count } = await addLibrary(url);
        say({ at: url, text: `Updated. ${songCount(count)}.` });
      },
      `update ${url}`,
    );
  const exportFile = () =>
    run(
      url,
      async () => {
        const file = await exportLibrary(url);
        if (file) say({ at: url, text: `Saved ${file}` });
      },
      `export ${url}`,
    );
  const remove = async () => {
    const message = "Its songs will leave this phone. Your stars are kept, and come back if you add the playlist again.";
    const sure = await confirm(
      `Remove ${source.name}?`,
      imported ? `${message} You can only add it again from its file.` : message,
      "Remove",
    );
    if (!sure) return;
    run(url, async () => {
      await removeLibrary(url);
      say({ at: url, text: `Removed ${source.name}.` });
      if (navigation.isFocused()) navigation.goBack();
    });
  };

  const renderRow = ({ item }: { item: SongSummary }) => (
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
  );

  return (
    <LegendList
      renderScrollComponent={renderScroll}
      style={{ backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={page}
      data={inIt}
      keyExtractor={(song) => song.id}
      ItemSeparatorComponent={Separator}
      ListHeaderComponent={
        <View style={styles.header}>
          <Hint>{describeSource(source)}</Hint>
          <View style={styles.actions}>
            {!imported && (
              <>
                <ActionTile
                  icon="refresh"
                  title="Update"
                  disabled={busy !== null}
                  working={busy === `update ${url}` && "Updating…"}
                  onPress={update}
                />
                <ActionTile
                  icon="share"
                  title="Share"
                  disabled={busy !== null}
                  onPress={() => {
                    // Rejects only if the share sheet cannot open, and there is nothing to undo.
                    Share.share({ message: shareLink(url) }).catch(() => {});
                  }}
                />
              </>
            )}
            <ActionTile
              icon="file-down"
              title="Export"
              disabled={busy !== null}
              working={busy === `export ${url}` && "Exporting…"}
              onPress={exportFile}
            />
            <ActionTile icon="trash" title="Remove" warn disabled={busy !== null} onPress={remove} />
          </View>
          {notice && <NoticeText notice={notice} />}
        </View>
      }
      renderItem={renderRow}
      // Rows are only drawn again when their data or this changes.
      extraData={renderRow}
      recycleItems
      // As on Home: near a row's height, and enough drawn ahead for a hard fling.
      estimatedItemSize={64}
      drawDistance={1000}
    />
  );
}

/** An icon over a word. Tiles share a row, or go two by two when the text is large. */
function ActionTile({
  icon,
  title,
  warn = false,
  disabled,
  working,
  onPress,
}: {
  icon: IconName;
  title: string;
  warn?: boolean;
  disabled: boolean;
  /** Shown with a spinner while this one runs. */
  working?: string | false;
  onPress: () => void;
}) {
  const c = usePalette();
  const { fontScale } = useWindowDimensions();
  const color = warn ? c.warn : c.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={working || title}
      accessibilityState={{ disabled, busy: !!working }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        {
          backgroundColor: c.card,
          borderColor: c.border,
          flexBasis: fontScale > 1.2 ? "40%" : 0,
          opacity: !working && (pressed || disabled) ? 0.6 : 1,
        },
      ]}
    >
      <View style={styles.tileIcon}>
        {working ? (
          <ActivityIndicator size="small" color={color} />
        ) : (
          <Icon name={icon} size={20} color={color} />
        )}
      </View>
      <Text style={[styles.tileText, { color: warn ? c.warn : c.text }]}>
        {working || title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { gap: 14, paddingBottom: 10 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  gone: { flex: 1, padding: 16 },
  tile: {
    flexGrow: 1,
    minHeight: 68,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tileIcon: { height: 20, justifyContent: "center" },
  tileText: { fontSize: 13, fontWeight: "600" },
});
