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

import { version } from "../../package.json";
import { KalimbaDiagram } from "../components/KalimbaDiagram";
import { NotationGuideModal } from "../components/NotationGuideModal";
import { Row, RowGroup } from "../components/Row";
import { Text } from "../components/Text";
import { setKeyCount, useLibraryState } from "../storage";
import { usePalette } from "../theme";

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
      </View>

      <View style={styles.groups}>
        <RowGroup>
          <Row
            icon="list-music"
            title="Song libraries"
            detail={
              sources.length === 0
                ? "None yet"
                : `${sources.length} ${sources.length === 1 ? "library" : "libraries"} · ${songs.length} song${songs.length === 1 ? "" : "s"}`
            }
            onPress={() => navigation.navigate("Libraries")}
          />
          <Row
            icon="help"
            title="How to read tabs"
            detail="What the numbers and dots mean"
            onPress={() => setGuideOpen(true)}
          />
        </RowGroup>
        <RowGroup>
          <Row
            icon="telegram"
            title="Get help"
            detail="Ask on Telegram"
            link
            onPress={() => Linking.openURL("https://telegram.dog/xdbotschat")}
          />
          <Row
            icon="coffee"
            title="Buy me a coffee"
            detail="Support work on Kalimbook"
            link
            onPress={() => Linking.openURL("https://buymeacoffee.com/arnabxd")}
          />
        </RowGroup>
        <RowGroup>
          <Row
            icon="scale"
            title="Licenses"
            detail="The open source work Kalimbook uses"
            onPress={() => navigation.navigate("Licenses")}
          />
        </RowGroup>
        <Text selectable style={[styles.version, { color: c.muted }]}>
          Kalimbook {version}
        </Text>
      </View>

      <NotationGuideModal
        visible={guideOpen}
        onClose={() => setGuideOpen(false)}
        c={c}
      />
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
  version: { fontSize: 14, textAlign: "center" },
  groups: { gap: 16 },
});
