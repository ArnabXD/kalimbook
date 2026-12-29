import type { ReactNode } from "react";
import { Platform, Pressable, StyleSheet } from "react-native";

import { Text } from "./Text";

export function DockButton({
  hint,
  compact = false,
  disabled = false,
  selected,
  background,
  onPress,
  children,
}: {
  hint: string;
  compact?: boolean;
  disabled?: boolean;
  /** For a button that turns something on and off. */
  selected?: boolean;
  background?: string;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.dockBtn,
        !compact && styles.dockBtnWide,
        {
          backgroundColor: background,
          opacity: disabled ? 0.3 : pressed ? 0.6 : 1,
        },
      ]}
    >
      {children}
    </Pressable>
  );
}

export function DockLabel({ color, children }: { color: string; children: string }) {
  return (
    <Text maxFontSizeMultiplier={1.3} style={[styles.dockLabel, { color }]}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  dockBtn: {
    minWidth: 56,
    minHeight: Platform.OS === "android" ? 48 : 44,
    paddingHorizontal: 12,
    borderRadius: 24,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  // Wide enough for the longest label, so nothing moves when Scroll or the speed changes.
  dockBtnWide: {
    minWidth: 120,
  },
  dockLabel: {
    fontSize: 14,
    fontWeight: "700",
  },
});
