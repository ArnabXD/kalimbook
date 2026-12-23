import { useState } from "react";
import { FlatList, Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "../components/Icon";
import { Sheet } from "../components/Sheet";
import { Text } from "../components/Text";
import licenses from "../licenses.json";
import { usePalette } from "../theme";

export default function LicensesScreen() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const [openIndex, setOpenIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const shown = licenses.items[openIndex];
  return (
    <>
      <FlatList
        style={{ backgroundColor: c.bg }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          styles.page,
          {
            paddingLeft: Math.max(16, insets.left),
            paddingRight: Math.max(16, insets.right),
            paddingBottom: 24 + (Platform.OS === "android" ? insets.bottom : 0),
          },
        ]}
        data={licenses.items}
        keyExtractor={(item) => item.name}
        ListHeaderComponent={
          <Text style={[styles.intro, { color: c.muted }]}>
            Kalimbook is built with the work of these people and projects. Tap one
            to read its license.
          </Text>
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
  page: {
    paddingTop: 12,
    maxWidth: 640,
    width: "100%",
    alignSelf: "center",
  },
  intro: { fontSize: 14, lineHeight: 20, paddingBottom: 12 },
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
