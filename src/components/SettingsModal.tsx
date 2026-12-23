import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { setKeyCount, useLibraryState } from "../storage";
import { FONTS, type Palette } from "../theme";
import { KalimbaDiagram } from "./KalimbaDiagram";
import { Libraries } from "./Libraries";
import { Sheet } from "./Sheet";

export function SettingsModal({
  visible,
  onClose,
  c,
}: {
  visible: boolean;
  onClose: () => void;
  c: Palette;
}) {
  const { keyCount } = useLibraryState();
  return (
    <Sheet title="Settings" visible={visible} onClose={onClose} c={c}>
      <Libraries c={c} />
      <Text
        accessibilityRole="header"
        style={[styles.sectionTitle, { color: c.text }]}
      >
        My kalimba
      </Text>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="My kalimba"
        style={[styles.choice, { backgroundColor: c.well }]}
      >
        {([17, 21] as const).map((n) => (
          <Pressable
            key={n}
            accessibilityRole="radio"
            accessibilityState={{ checked: keyCount === n }}
            onPress={() => setKeyCount(n)}
            style={[
              styles.option,
              keyCount === n && { backgroundColor: c.accent },
            ]}
          >
            <Text
              style={[
                styles.optionText,
                { color: keyCount === n ? c.onAccent : c.text },
              ]}
            >
              {n} keys
            </Text>
          </Pressable>
        ))}
      </View>
      <KalimbaDiagram c={c} keyCount={keyCount} />
      <Text style={[styles.hint, { color: c.muted }]}>
        {keyCount === 21
          ? "Matches a kalimba with low 4 in the center. Its four low keys let many more songs be played lower."
          : "Matches a kalimba with 1 in the center."}
      </Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sectionTitle: { fontFamily: FONTS.serif, fontSize: 19, fontWeight: "700" },
  choice: { flexDirection: "row", padding: 4, borderRadius: 28 },
  option: {
    flex: 1,
    minHeight: Platform.OS === "android" ? 48 : 44,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  optionText: { fontSize: 15, fontWeight: "700" },
  hint: { fontSize: 14, lineHeight: 20 },
});
