import { useNavigation } from "@react-navigation/native";
import { useState } from "react";
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon, type IconName } from "../components/Icon";
import { KalimbaDiagram } from "../components/KalimbaDiagram";
import { NotationGuideModal } from "../components/NotationGuideModal";
import { Text } from "../components/Text";
import { setKeyCount, useLibraryState } from "../storage";
import { type Palette, usePalette } from "../theme";

export default function SettingsScreen() {
  const navigation = useNavigation();
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { keyCount, sources, songs } = useLibraryState();
  const [guideOpen, setGuideOpen] = useState(false);
  return (
    <ScrollView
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
    >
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

      <View
        style={[
          styles.rows,
          { backgroundColor: c.card, borderColor: c.border },
        ]}
      >
        <Row
          icon="music.note.list"
          title="Song libraries"
          detail={
            sources.length === 0
              ? "None yet"
              : `${sources.length} ${sources.length === 1 ? "library" : "libraries"} · ${songs.length} song${songs.length === 1 ? "" : "s"}`
          }
          c={c}
          onPress={() => navigation.navigate("Libraries")}
        />
        <View style={[styles.rule, { backgroundColor: c.border }]} />
        <Row
          // The Material icons beside it are solid; the iOS ones are outlines.
          icon={Platform.select({
            ios: "questionmark.circle",
            default: "questionmark.circle.fill",
          })}
          title="How to read tabs"
          detail="What the numbers and dots mean"
          c={c}
          onPress={() => setGuideOpen(true)}
        />
        <View style={[styles.rule, { backgroundColor: c.border }]} />
        <Row
          icon="paperplane.circle"
          title="Get help"
          detail="Ask on Telegram"
          link
          c={c}
          onPress={() => Linking.openURL("https://telegram.dog/xdbots")}
        />
        <View style={[styles.rule, { backgroundColor: c.border }]} />
        <Row
          icon="cup.and.saucer"
          title="Buy me a coffee"
          detail="Support work on Kalimba"
          link
          c={c}
          onPress={() => Linking.openURL("https://buymeacoffee.com/arnabxd")}
        />
      </View>

      <NotationGuideModal
        visible={guideOpen}
        onClose={() => setGuideOpen(false)}
        c={c}
      />
    </ScrollView>
  );
}

function Row({
  icon,
  title,
  detail,
  link = false,
  c,
  onPress,
}: {
  icon: IconName;
  title: string;
  detail: string;
  /** Opens the browser. */
  link?: boolean;
  c: Palette;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole={link ? "link" : "button"}
      accessibilityLabel={`${title}. ${detail}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}
    >
      <Icon name={icon} size={22} color={c.accent} />
      <View style={styles.rowCopy}>
        <Text style={[styles.rowTitle, { color: c.text }]}>{title}</Text>
        <Text style={[styles.hint, { color: c.muted }]}>{detail}</Text>
      </View>
      <View style={styles.rowEnd}>
        {link ? (
          // The iOS arrow looks heavier than the chevron at the same size.
          <Icon
            name="arrow.up.right"
            size={Platform.select({ ios: 16, default: 18 })}
            color={c.subtle}
          />
        ) : (
          <Icon name="chevron.right" size={18} color={c.subtle} />
        )}
      </View>
    </Pressable>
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
  rows: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 68,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rowCopy: { flex: 1 },
  rowEnd: { width: 18, alignItems: "center" },
  rowTitle: { fontSize: 16, fontWeight: "600" },
  // Starts under the row's text, past the icon.
  rule: { height: StyleSheet.hairlineWidth, marginLeft: 50 },
});
