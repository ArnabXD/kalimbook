import { useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from "react-native";

import { addLibrary, removeLibrary, useLibraryState } from "../storage";
import { FONTS, type Palette } from "../theme";
import { Text } from "./Text";

/** Settings section to add, update and remove song libraries. */
export function Libraries({ c }: { c: Palette }) {
  const { sources } = useLibraryState();
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async (task: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const add = () =>
    run(async () => {
      await addLibrary(address);
      setAddress("");
    });

  const action = (label: string, name: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label} ${name}`}
      disabled={busy}
      onPress={onPress}
      style={styles.action}
    >
      <Text style={[styles.actionText, { color: busy ? c.subtle : c.accent }]}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <View style={styles.section}>
      <Text
        accessibilityRole="header"
        style={[styles.sectionTitle, { color: c.text }]}
      >
        Song libraries
      </Text>
      <Text style={[styles.hint, { color: c.muted }]}>
        Kalimba comes with a few public domain tunes. Other libraries are made
        and hosted by other people, who are responsible for what is in them.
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
          accessibilityState={{ disabled: busy, busy }}
          disabled={busy}
          onPress={add}
          style={[styles.addBtn, { backgroundColor: c.accent }]}
        >
          {busy ? (
            <ActivityIndicator color={c.onAccent} />
          ) : (
            <Text style={[styles.addText, { color: c.onAccent }]}>Add</Text>
          )}
        </Pressable>
      </View>
      {!!error && (
        <Text
          accessibilityRole="alert"
          style={[styles.hint, { color: c.warn }]}
        >
          {error}
        </Text>
      )}
      {sources.map(({ url, name, count }) => (
        <View key={url} style={[styles.source, { borderColor: c.border }]}>
          <Text style={[styles.name, { color: c.text }]}>{name}</Text>
          <Text style={[styles.hint, { color: c.muted }]}>
            {count} song{count === 1 ? "" : "s"} · {url}
          </Text>
          <View style={styles.actions}>
            {action("Update", name, () => run(() => addLibrary(url)))}
            {action("Remove", name, () => run(() => removeLibrary(url)))}
          </View>
        </View>
      ))}
    </View>
  );
}

const minHeight = Platform.OS === "android" ? 48 : 44;

const styles = StyleSheet.create({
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
  actions: { flexDirection: "row", gap: 20 },
  action: { minHeight, justifyContent: "center" },
  actionText: { fontSize: 14, fontWeight: "700" },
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
