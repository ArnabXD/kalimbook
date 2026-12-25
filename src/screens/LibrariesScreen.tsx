import {
  type StaticScreenProps,
  useNavigation,
} from "@react-navigation/native";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "../components/Text";
import { shareLink } from "../links";
import {
  addLibrary,
  exportLibrary,
  importLibrary,
  isImported,
  removeLibrary,
  useLibraryState,
} from "../storage";
import { transcribeSong } from "../transcribe";
import { FONTS, usePalette } from "../theme";

const ADDING = "adding";
const IMPORTING = "importing";
const LISTENING = "listening";

/** Page to add, update, share and remove song libraries. A share link opens it with `url`. */
export default function LibrariesScreen({
  route: { params },
}: StaticScreenProps<{ url?: string } | undefined>) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { sources } = useLibraryState();
  const [address, setAddress] = useState(params?.url ?? "");
  /** What is running: ADDING, IMPORTING, LISTENING, or the address of the library being changed. */
  const [busy, setBusy] = useState<string | null>(null);
  /** What to say under the thing that was just changed. */
  const [notice, setNotice] = useState<{
    at: string;
    text: string;
    failed?: boolean;
  } | null>(null);

  // A link opened while this page is already showing only changes the params.
  const [seen, setSeen] = useState(params);
  if (params !== seen) {
    setSeen(params);
    if (params?.url) {
      setAddress(params.url);
      setNotice(null);
    }
  }
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    // The field a link fills in is at the top.
    if (params?.url) scrollRef.current?.scrollTo({ y: 0 });
  }, [params]);

  const run = async (at: string, task: () => Promise<void>) => {
    if (busy) return;
    setBusy(at);
    setNotice(null);
    try {
      await task();
    } catch (e) {
      const text = e instanceof Error ? e.message : String(e);
      setNotice({ at, text, failed: true });
    } finally {
      setBusy(null);
    }
  };
  const askReplace = (name: string) =>
    new Promise<"replace" | "both" | null>((resolve) =>
      Alert.alert(
        `You already have “${name}”`,
        "Replacing it drops the songs and edits in the one on this phone.",
        [
          { text: "Cancel", style: "cancel", onPress: () => resolve(null) },
          { text: "Keep both", onPress: () => resolve("both") },
          {
            text: "Replace",
            style: "destructive",
            onPress: () => resolve("replace"),
          },
        ],
        { cancelable: true, onDismiss: () => resolve(null) },
      ),
    );
  const add = () =>
    run(ADDING, async () => {
      await addLibrary(address);
      setAddress("");
    });

  const makeTab = () =>
    run(LISTENING, async () => {
      const id = await transcribeSong((step, done) => {
        const label = step === "download" ? "Downloading" : "Listening";
        setNotice({
          at: LISTENING,
          text: `${label}… ${Math.round(done * 100)}%`,
        });
      });
      setNotice(null);
      // Not if the user has gone elsewhere meanwhile: the tab is in My songs.
      if (id && navigation.isFocused()) navigation.navigate("Song", { id });
    });

  const noticeAt = (at: string) =>
    notice?.at === at && (
      <Text
        accessibilityRole={notice.failed ? "alert" : undefined}
        accessibilityLiveRegion={notice.failed ? undefined : "polite"}
        style={[styles.hint, { color: notice.failed ? c.warn : c.muted }]}
      >
        {notice.text}
      </Text>
    );

  const action = (
    label: string,
    name: string,
    onPress: () => void,
    shown = label,
  ) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label} ${name}`}
      accessibilityState={{ disabled: busy !== null }}
      disabled={busy !== null}
      onPress={onPress}
      hitSlop={{ left: 12, right: 12 }}
      style={styles.action}
    >
      <Text style={[styles.actionText, { color: busy ? c.subtle : c.accent }]}>
        {shown}
      </Text>
    </Pressable>
  );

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
      <View style={styles.section}>
        <Text
          accessibilityRole="header"
          style={[styles.sectionTitle, { color: c.text }]}
        >
          Add a library
        </Text>
        <Text style={[styles.hint, { color: c.muted }]}>
          {address && address === params?.url
            ? "Tap Add to get the songs from this address. Only add libraries you trust."
            : "Paste the web address of a library, or of its GitHub repo, to get its songs."}
        </Text>
        <View style={styles.addRow}>
          <TextInput
            accessibilityLabel="Library address"
            placeholder="https://…/songs.json"
            placeholderTextColor={c.subtle}
            value={address}
            onChangeText={setAddress}
            onSubmitEditing={add}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            returnKeyType="done"
            style={[styles.input, { backgroundColor: c.well, color: c.text }]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add library"
            accessibilityState={{
              disabled: busy !== null,
              busy: busy === ADDING,
            }}
            disabled={busy !== null}
            onPress={add}
            style={[styles.addBtn, { backgroundColor: c.accent }]}
          >
            {busy === ADDING ? (
              <ActivityIndicator color={c.onAccent} />
            ) : (
              <Text style={[styles.addText, { color: c.onAccent }]}>Add</Text>
            )}
          </Pressable>
        </View>
        {noticeAt(ADDING)}
        <Text style={[styles.hint, { color: c.muted }]}>
          Or import a library file from this phone. You can edit its songs.
        </Text>
        {action(
          "Import",
          "from file",
          () => run(IMPORTING, () => importLibrary(askReplace)),
          "Import from file",
        )}
        {noticeAt(IMPORTING)}
      </View>

      <View style={styles.section}>
        <Text
          accessibilityRole="header"
          style={[styles.sectionTitle, { color: c.text }]}
        >
          Make a tab from a song
        </Text>
        <Text style={[styles.hint, { color: c.muted }]}>
          Pick a recording of a song with a singer to get a draft tab, then
          check it by ear. The first time, this downloads about 100 MB.
        </Text>
        {action("Choose", "a song", makeTab, "Choose a song")}
        {noticeAt(LISTENING)}
      </View>

      {sources.length > 0 && (
        <View style={styles.section}>
          <Text
            accessibilityRole="header"
            style={[styles.sectionTitle, { color: c.text }]}
          >
            Your libraries
          </Text>
          {sources.map(({ url, name, count }) => (
            <View
              key={url}
              style={[
                styles.source,
                { backgroundColor: c.card, borderColor: c.border },
              ]}
            >
              <Text style={[styles.name, { color: c.text }]}>{name}</Text>
              <Text style={[styles.hint, { color: c.muted }]}>
                {count} song{count === 1 ? "" : "s"}
              </Text>
              <Text
                numberOfLines={1}
                ellipsizeMode="middle"
                style={[styles.url, { color: c.subtle }]}
              >
                {isImported(url) ? "Imported from a file" : url}
              </Text>
              {noticeAt(url)}
              {/* At opposite ends, so a tap meant for Update does not remove the songs. */}
              <View style={styles.actions}>
                {!isImported(url) &&
                  action("Update", name, () => run(url, () => addLibrary(url)))}
                {action("Export", name, () =>
                  run(url, async () => {
                    const file = await exportLibrary(url);
                    if (!file) return;
                    setNotice({ at: url, text: `Saved ${file}` });
                    // accessibilityLiveRegion is Android only.
                    if (Platform.OS === "ios") {
                      AccessibilityInfo.announceForAccessibility(
                        `Saved ${file}`,
                      );
                    }
                  }),
                )}
                {!isImported(url) &&
                  action("Share", name, () => {
                    // Rejects only if the share sheet cannot open, and there is nothing to undo.
                    Share.share({ message: shareLink(url) }).catch(() => {});
                  })}
                {action("Remove", name, () =>
                  run(url, () => removeLibrary(url)),
                )}
              </View>
            </View>
          ))}
        </View>
      )}

      <Text style={[styles.hint, { color: c.muted }]}>
        Kalimbook comes with a few public domain tunes. Other libraries are made
        and hosted by other people, who are responsible for what is in them.
      </Text>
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
  source: {
    paddingHorizontal: 14,
    paddingTop: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  name: { fontSize: 16, fontWeight: "600" },
  url: { fontSize: 13, lineHeight: 18 },
  actions: { flexDirection: "row", justifyContent: "space-between" },
  action: { minHeight, justifyContent: "center" },
  actionText: { fontSize: 15, fontWeight: "700" },
  addRow: { flexDirection: "row", gap: 8 },
  input: {
    flex: 1,
    minHeight,
    borderRadius: 14,
    paddingHorizontal: 14,
    fontFamily: FONTS.text,
    fontSize: 15,
  },
  addBtn: {
    minHeight,
    minWidth: 68,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  addText: { fontSize: 15, fontWeight: "700" },
  hint: { fontSize: 14, lineHeight: 20 },
});
