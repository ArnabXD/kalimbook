import type { ReactNode } from "react";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { type Palette } from "../theme";
import { Text } from "./Text";

/** A page sheet with a title, a Done button and scrolling content. */
export function Sheet({
  title,
  visible,
  onClose,
  c,
  children,
}: {
  title: string;
  visible: boolean;
  onClose: () => void;
  c: Palette;
  children: ReactNode;
}) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      supportedOrientations={["portrait", "landscape"]}
      onRequestClose={onClose}
    >
      <SafeAreaView style={[styles.root, { backgroundColor: c.bg }]}>
        <View style={[styles.header, { borderBottomColor: c.border }]}>
          <View style={styles.headerCopy}>
            <Text style={[styles.title, { color: c.text }]}>{title}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Close ${title}`}
            onPress={onClose}
            style={({ pressed }) => [
              styles.doneBtn,
              { backgroundColor: pressed ? c.border : c.accentSoft },
            ]}
          >
            <Text style={[styles.doneText, { color: c.accent }]}>Done</Text>
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          {children}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerCopy: {
    flex: 1,
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
  },
  doneBtn: {
    minHeight: Platform.OS === "android" ? 48 : 44,
    minWidth: 68,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  doneText: { fontSize: 15, fontWeight: "700" },
  body: {
    padding: 20,
    paddingBottom: 40,
    gap: 16,
    maxWidth: 640,
    width: "100%",
    alignSelf: "center",
  },
});
