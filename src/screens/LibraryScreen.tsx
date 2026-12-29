import { type StaticScreenProps, useNavigation } from "@react-navigation/native";
import { useCallback, useLayoutEffect, useMemo } from "react";
import { Platform, Share, StyleSheet, View, useWindowDimensions } from "react-native";
// Gesture Handler's, like the rows in it, so a scroll cancels their press.
import { FlatList } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  ActionTile,
  NoticeText,
  confirm,
  songCount,
  useTasks,
} from "../components/LibraryActions";
import { Text } from "../components/Text";
import { songsOf } from "../database";
import { shareLink, siteName } from "../links";
import {
  addLibrary,
  exportLibrary,
  isImported,
  removeLibrary,
  useLibraryState,
} from "../storage";
import { usePalette } from "../theme";
import { Separator, SongRow } from "./HomeScreen";

/** One library: what is in it, and what can be done with it. */
export default function LibraryScreen({
  route: {
    params: { url },
  },
}: StaticScreenProps<{ url: string }>) {
  const navigation = useNavigation();
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const { sources, songs, favorites } = useLibraryState();
  const { busy, notice, say, run } = useTasks();
  const source = sources.find((s) => s.url === url);
  const name = source?.name;

  useLayoutEffect(() => {
    if (name) navigation.setOptions({ title: name });
  }, [navigation, name]);

  const inIt = useMemo(() => songsOf(songs, sources, url), [songs, sources, url]);
  const openSong = useCallback(
    (id: string) => navigation.navigate("Song", { id }),
    [navigation],
  );

  // As on Home, so the rows look the same.
  const titleLines = fontScale > 1.4 ? undefined : 2;
  const leftPad = Math.max(16, insets.left);
  const rightPad = Math.max(16, insets.right);
  const wideColumn = width - leftPad - rightPad > 640;

  if (!source) {
    // Seen as the page closes after Remove.
    return (
      <View style={[styles.gone, { backgroundColor: c.bg }]}>
        <Text style={[styles.hint, { color: c.muted }]}>
          This library is no longer on your phone.
        </Text>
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
    const message = "Its songs will leave this phone. Your stars are kept, and come back if you add the library again.";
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

  return (
    <FlatList
      style={{ backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[
        styles.list,
        {
          paddingLeft: leftPad,
          paddingRight: rightPad,
          paddingBottom: 24 + (Platform.OS === "android" ? insets.bottom : 0),
        },
      ]}
      data={inIt}
      keyExtractor={(song) => song.id}
      ItemSeparatorComponent={Separator}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text style={[styles.hint, { color: c.muted }]}>
            {songCount(source.count)} ·{" "}
            {imported ? "Imported from a file" : siteName(url)}
          </Text>
          <View style={styles.actions}>
            {!imported && (
              <ActionTile
                icon="refresh"
                title="Update"
                disabled={busy !== null}
                working={busy === `update ${url}` && "Updating…"}
                onPress={update}
              />
            )}
            {!imported && (
              <ActionTile
                icon="share"
                title="Share"
                disabled={busy !== null}
                onPress={() => {
                  // Rejects only if the share sheet cannot open, and there is nothing to undo.
                  Share.share({ message: shareLink(url) }).catch(() => {});
                }}
              />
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
          {notice?.at === url && <NoticeText notice={notice} />}
        </View>
      }
      renderItem={({ item }) => (
        <SongRow
          song={item}
          saved={favorites.includes(item.id)}
          titleLines={titleLines}
          leftPad={leftPad}
          rightPad={rightPad}
          wideColumn={wideColumn}
          c={c}
          onSelect={openSong}
        />
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: {
    paddingTop: 12,
    maxWidth: 640,
    width: "100%",
    alignSelf: "center",
  },
  header: { gap: 14, paddingBottom: 10 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  gone: { flex: 1, padding: 16 },
  hint: { fontSize: 14, lineHeight: 20 },
});
