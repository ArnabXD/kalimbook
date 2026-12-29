/** What the pages opened from Settings share. */
import type { ReactNode } from "react";
import { Platform, StyleSheet, type TextProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { usePalette } from "../theme";
import { Text } from "./Text";

/** For a scroll view's content: a centered column, clear of the notch and the system bar. */
export function usePageStyle() {
  const insets = useSafeAreaInsets();
  return [
    styles.page,
    {
      paddingLeft: Math.max(16, insets.left),
      paddingRight: Math.max(16, insets.right),
      paddingBottom: 24 + (Platform.OS === "android" ? insets.bottom : 0),
    },
  ];
}

export function SectionTitle({ children }: { children: ReactNode }) {
  const c = usePalette();
  return (
    <Text accessibilityRole="header" style={[styles.sectionTitle, { color: c.text }]}>
      {children}
    </Text>
  );
}

export function Hint({ style, ...props }: TextProps) {
  const c = usePalette();
  return <Text {...props} style={[styles.hint, { color: c.muted }, style]} />;
}

const styles = StyleSheet.create({
  page: { paddingTop: 12, maxWidth: 640, width: "100%", alignSelf: "center" },
  sectionTitle: { fontSize: 19, fontWeight: "700" },
  hint: { fontSize: 14, lineHeight: 20 },
});
