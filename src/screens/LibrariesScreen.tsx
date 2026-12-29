import { type StaticScreenProps, useNavigation } from "@react-navigation/native";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { NoticeText, confirm, songCount, useTasks } from "../components/LibraryActions";
import { Row, RowGroup } from "../components/Row";
import { Text } from "../components/Text";
import type { Source } from "../database";
import { SITE, siteName } from "../links";
import { addLibrary, importLibrary, isImported, useLibraryState } from "../storage";
import { FONTS, usePalette } from "../theme";

const ADD = "add";
const IMPORT = "import";
const ADDING = "adding";

/** Page to add song libraries and open them. A share link opens it with `url`. */
export default function LibrariesScreen({
  route: { params },
}: StaticScreenProps<{ url?: string } | undefined>) {
  const navigation = useNavigation();
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { sources } = useLibraryState();
  const [address, setAddress] = useState("");
  /** The shared link being asked about. */
  const [link, setLink] = useState(params?.url);
  const { busy, notice, setNotice, say, run } = useTasks();

  // A link opened while this page is already showing only changes the params.
  const [seen, setSeen] = useState(params);
  if (params !== seen) {
    setSeen(params);
    if (params?.url) {
      setLink(params.url);
      setNotice(null);
    }
  }
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    // What a link asks is at the top.
    if (params?.url) scrollRef.current?.scrollTo({ y: 0 });
  }, [params]);

  /** Says it, and shows the new songs unless the user has gone elsewhere. */
  const added = (at: string, { name, count, url }: Source) => {
    say({ at, text: `Added ${name}. ${songCount(count)}.` });
    if (navigation.isFocused()) navigation.navigate("Library", { url });
  };
  /** `at` is where a failure shows: under the field, or in the shared link's card. */
  const add = (from: string, at: string) =>
    run(
      at,
      async () => {
        const source = await addLibrary(from);
        // Another link may have arrived meanwhile.
        setLink((now) => (now === from ? undefined : now));
        if (at === ADD) setAddress("");
        added(ADD, source);
      },
      ADDING,
    );
  const importFile = () =>
    run(IMPORT, async () => {
      const source = await importLibrary((name) =>
        confirm(
          `Replace ${name}?`,
          "You already imported a library with this name. Its songs will be replaced with the ones in this file. Your stars are kept.",
          "Replace",
        ),
      );
      if (source) added(IMPORT, source);
    });

  const noticeAt = (at: string) => notice?.at === at && <NoticeText notice={notice} />;

  const addButton = (from: string, at: string, style: object) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Add library"
      accessibilityState={{ disabled: busy !== null, busy: busy === ADDING }}
      disabled={busy !== null}
      onPress={() => add(from, at)}
      style={({ pressed }) => [
        styles.button,
        style,
        { backgroundColor: pressed ? c.accentPressed : c.accent },
      ]}
    >
      {busy === ADDING ? (
        <ActivityIndicator color={c.onAccent} />
      ) : (
        <Text style={[styles.buttonText, { color: c.onAccent }]}>Add</Text>
      )}
    </Pressable>
  );

  const linkAt = `link ${link}`;

  return (
    <ScrollView
      ref={scrollRef}
      style={{ backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={[
        styles.page,
        {
          paddingLeft: Math.max(16, insets.left),
          paddingRight: Math.max(16, insets.right),
          paddingBottom: 24 + (Platform.OS === "android" ? insets.bottom : 0),
        },
      ]}
    >
      {/* First, so the keyboard never covers the field, however long the list below gets. */}
      {link ? (
        <View style={[styles.shared, { backgroundColor: c.card, borderColor: c.border }]}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, { color: c.text }]}>
            Add songs from {siteName(link)}?
          </Text>
          <Text selectable style={[styles.hint, { color: c.muted }]}>
            {link}
          </Text>
          <Text style={[styles.hint, { color: c.text }]}>Only add libraries you trust.</Text>
          {noticeAt(linkAt)}
          <View style={styles.sharedActions}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setLink(undefined)}
              style={({ pressed }) => [
                styles.button,
                styles.half,
                { backgroundColor: pressed ? c.border : c.well },
              ]}
            >
              <Text style={[styles.buttonText, { color: c.text }]}>Not now</Text>
            </Pressable>
            {addButton(link, linkAt, styles.half)}
          </View>
        </View>
      ) : (
        <View style={styles.section}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, { color: c.text }]}>
            Add a library
          </Text>
          <View style={[styles.field, { backgroundColor: c.well }]}>
            <TextInput
              accessibilityLabel="Library link"
              placeholder="Paste a library link"
              placeholderTextColor={c.muted}
              value={address}
              onChangeText={setAddress}
              onSubmitEditing={() => add(address, ADD)}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              returnKeyType="done"
              style={[styles.input, { color: c.text }]}
            />
            {addButton(address, ADD, styles.fieldButton)}
          </View>
          {noticeAt(ADD)}
          <RowGroup>
            <Row
              icon="file-up"
              title="Import from file"
              detail="Add a library saved on this phone"
              disabled={busy !== null}
              busy={busy === IMPORT}
              onPress={importFile}
            />
            <Row
              icon="help"
              title="Find more songs"
              detail="How libraries work, and how to get them"
              link
              onPress={() => Linking.openURL(`${SITE}/docs/libraries/`)}
            />
          </RowGroup>
          {noticeAt(IMPORT)}
        </View>
      )}

      {sources.length > 0 && (
        <View style={styles.section}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, { color: c.text }]}>
            Your libraries
          </Text>
          <RowGroup>
            {sources.map(({ url, name, count }) => (
              <Row
                key={url}
                icon="list-music"
                title={name}
                detail={`${songCount(count)} · ${isImported(url) ? "Imported from a file" : siteName(url)}`}
                onPress={() => navigation.navigate("Library", { url })}
              />
            ))}
          </RowGroup>
          <Text style={[styles.hint, { color: c.muted }]}>
            Libraries you add are made by other people, who are responsible for them.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const minHeight = Platform.OS === "android" ? 48 : 44;

const styles = StyleSheet.create({
  page: {
    paddingTop: 12,
    gap: 36,
    maxWidth: 640,
    width: "100%",
    alignSelf: "center",
  },
  section: { gap: 12 },
  sectionTitle: { fontSize: 19, fontWeight: "700" },
  hint: { fontSize: 14, lineHeight: 20 },
  shared: {
    padding: 16,
    gap: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sharedActions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6 },
  // One shape: the button sits inside the field.
  field: { flexDirection: "row", borderRadius: 28, padding: 4 },
  input: {
    flex: 1,
    minHeight,
    paddingHorizontal: 16,
    fontFamily: FONTS.text,
    fontSize: 16,
  },
  button: {
    minHeight,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  fieldButton: { minWidth: 76 },
  half: { flexGrow: 1, flexBasis: "40%" },
  buttonText: { fontSize: 15, fontWeight: "700" },
});
