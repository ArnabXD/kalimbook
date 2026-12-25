import { type ComponentProps, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import { CREDITS, creditOf } from "../../editing";
import { parseSong } from "../../songs";
import { FONTS, type Palette } from "../../theme";
import { Text } from "../Text";
import { useEditor, useReading, useScreen } from "./context";

/**
 * A box for words or a credit. Not `value`: the first letter adds lines to the song, and a slow redraw of
 * it dropped the second. And `defaultValue` keeps its first value: React Native sends a changed one to
 * the box as its text, which drops letters the same way. So give it a new `key` after an undo.
 */
export function HeldInput({ value, ...props }: ComponentProps<typeof TextInput> & { value: string }) {
  const [first] = useState(value);
  return <TextInput {...props} defaultValue={first} />;
}

export function TitleBlock({ c }: { c: Palette }) {
  const { editor } = useScreen();
  const { shown } = useReading();
  const editing = useEditor((s) => s.draft !== null);
  // Not at once: boxes at the top push the whole song down, and what was being read jumps away.
  const details = useEditor((s) => s.details);
  const boxes = editing && details;
  const title = useEditor((s) => s.draft?.title ?? shown.title);
  const undos = useEditor((s) => s.draft?.undos);
  // As a string, so that typing a note redraws nothing here. The boxes hold their own text.
  const creditList = useEditor((s) =>
    boxes ? "[]" : JSON.stringify(parseSong({ lines: s.draft?.lines ?? shown.lines }).credits),
  );
  const credits = JSON.parse(creditList) as [string, string][];

  return (
    <Pressable
      // While editing, a tap here turns the title and credits into boxes.
      disabled={!editing || details}
      accessible={editing && !details}
      accessibilityRole="button"
      accessibilityHint="Edits the title and credits"
      onPress={() => editor.set({ details: true })}
      style={styles.titleBlock}
    >
      {boxes ? (
        <HeldInput
          key={undos}
          accessibilityLabel="Title"
          placeholder="Title"
          placeholderTextColor={c.muted}
          value={title}
          onChangeText={editor.setTitle}
          onFocus={editor.focusBox}
          style={[styles.title, styles.field, { color: c.text, backgroundColor: c.well }]}
        />
      ) : (
        <Text accessibilityRole="header" style={[styles.title, { color: title ? c.text : c.muted }]}>
          {title || "Untitled song"}
        </Text>
      )}

      {boxes &&
        CREDITS.map((credit) => (
          <View key={`${credit} ${undos}`} style={styles.creditField}>
            <Text style={[styles.creditKey, styles.creditName, { color: c.muted }]}>{credit}</Text>
            <HeldInput
              accessibilityLabel={credit}
              value={creditOf(editor.get().draft!.lines, credit)}
              onChangeText={(text) => editor.setCredit(credit, text)}
              onFocus={editor.focusBox}
              style={[styles.credit, styles.field, styles.fill, { color: c.text, backgroundColor: c.well }]}
            />
          </View>
        ))}
      {!boxes && credits.length > 0 && (
        <View style={styles.creditsWrap}>
          {credits.map(([k, v]) => (
            <View
              key={`${k}:${v}`}
              style={[styles.creditChip, { backgroundColor: c.well, borderColor: c.border }]}
            >
              <Text style={[styles.creditKey, { color: c.muted }]}>{k}</Text>
              <Text style={[styles.creditVal, { color: c.text }]} numberOfLines={1}>
                {v}
              </Text>
            </View>
          ))}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  titleBlock: { gap: 10 },
  title: { fontSize: 30, lineHeight: 36, fontWeight: "700" },
  field: { fontFamily: FONTS.text, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  fill: { flex: 1 },
  credit: { fontSize: 14, lineHeight: 19 },
  creditsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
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
  creditKey: { fontSize: 11, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.4 },
  creditVal: { fontSize: 13, fontWeight: "500", flexShrink: 1 },
  creditField: { flexDirection: "row", alignItems: "center", gap: 8 },
  creditName: { width: 52 },
});
