import { useState } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";

import { Icon } from "../components/Icon";
import { Hint, usePageStyle } from "../components/Page";
import { Sheet } from "../components/Sheet";
import { Text } from "../components/Text";
import licenses from "../licenses.json";
import { usePalette } from "../theme";

export default function LicensesScreen() {
  const c = usePalette();
  const page = usePageStyle();
  const [openIndex, setOpenIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const shown = licenses.items[openIndex];
  return (
    <>
      <FlatList
        style={{ backgroundColor: c.bg }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={page}
        data={licenses.items}
        keyExtractor={(item) => item.name}
        ListHeaderComponent={
          <Hint style={styles.intro}>
            Kalimbook is built with the work of these people and projects. Tap one
            to read its license.
          </Hint>
        }
        ItemSeparatorComponent={() => (
          <View style={[styles.rule, { backgroundColor: c.border }]} />
        )}
        renderItem={({ item, index }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setOpenIndex(index);
              setOpen(true);
            }}
            style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}
          >
            <Text style={[styles.name, { color: c.text }]}>{item.name}</Text>
            <Icon name="chevron-right" size={18} color={c.subtle} />
          </Pressable>
        )}
      />
      <Sheet
        title={shown.name}
        visible={open}
        onClose={() => setOpen(false)}
        c={c}
      >
        <Text selectable style={[styles.text, { color: c.text }]}>
          {licenses.texts[shown.text]}
        </Text>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  intro: { paddingBottom: 12 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 48,
    paddingVertical: 10,
  },
  name: { flex: 1, fontSize: 16, fontWeight: "600" },
  rule: { height: StyleSheet.hairlineWidth },
  text: { fontSize: 14, lineHeight: 20 },
});
