import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { KalimbaDiagram } from "../components/KalimbaDiagram";
import { Hint, usePageStyle } from "../components/Page";
import { RowGroup } from "../components/Row";
import { Text } from "../components/Text";
import type { KeyCount } from "../songs";
import { setKeyCount, useLibraryState } from "../storage";
import { usePalette } from "../theme";

const CHOICES: { keys: KeyCount; name: string; detail: string }[] = [
  { keys: 17, name: "17 keys", detail: "The most common. Some songs need retuning." },
  { keys: 21, name: "21 keys", detail: "Four extra low notes. Some songs need retuning." },
  {
    keys: 34,
    name: "34 keys, chromatic",
    detail: "17 keys plus a second row with the sharps. Little or no retuning.",
  },
  {
    keys: 42,
    name: "42 keys, chromatic",
    detail: "21 keys plus a second row with the sharps. Little or no retuning.",
  },
];

export default function KalimbaScreen() {
  const c = usePalette();
  const page = usePageStyle();
  const { keyCount } = useLibraryState();
  return (
    <ScrollView
      style={{ backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[page, styles.content]}
    >
      <KalimbaDiagram c={c} keyCount={keyCount} steady />
      <View accessibilityRole="radiogroup" accessibilityLabel="My kalimba">
        <RowGroup>
          {CHOICES.map(({ keys, name, detail }) => {
            const checked = keys === keyCount;
            return (
              <Pressable
                key={keys}
                accessibilityRole="radio"
                accessibilityLabel={`${name}. ${detail}`}
                accessibilityState={{ checked }}
                onPress={() => setKeyCount(keys)}
                style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}
              >
                <View style={[styles.radio, { borderColor: checked ? c.accent : c.subtle }]}>
                  {checked && <View style={[styles.dot, { backgroundColor: c.accent }]} />}
                </View>
                <View style={styles.copy}>
                  <Text style={[styles.name, { color: c.text }]}>{name}</Text>
                  <Text style={[styles.detail, { color: c.muted }]}>{detail}</Text>
                </View>
              </Pressable>
            );
          })}
        </RowGroup>
      </View>
      <Hint>Chromatic kalimbas differ between makers. This shows the common layout.</Hint>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 68,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: { width: 12, height: 12, borderRadius: 6 },
  copy: { flex: 1 },
  name: { fontSize: 16, fontWeight: "600" },
  detail: { fontSize: 14, lineHeight: 20 },
});
