import { Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { KalimbaDiagram } from "../components/KalimbaDiagram";
import { Libraries } from "../components/Libraries";
import { Text } from "../components/Text";
import { setKeyCount, useLibraryState } from "../storage";
import { usePalette } from "../theme";

export default function SettingsScreen() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { keyCount } = useLibraryState();
  return (
    <ScrollView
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
      <Libraries c={c} />
      <View style={styles.section}>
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
      </View>
    </ScrollView>
  );
}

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
