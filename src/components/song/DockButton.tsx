import type { ReactNode } from "react";
import { Platform, Pressable, StyleSheet } from "react-native";

import type { Palette } from "../../theme";
import { Text } from "../Text";

/** The panel the tools sit on. */
export const dockColors = (c: Palette) => ({
  backgroundColor: c.card,
  borderColor: c.borderStrong,
  shadowColor: c.shadow,
});

export function DockButton({
  label,
  hint,
  compact = false,
  round = false,
  disabled = false,
  background,
  onPress,
  children,
}: {
  // Starts with or holds the text on the button, which is what Voice Control is told.
  label: string;
  hint?: string;
  compact?: boolean;
  // A circle for an icon alone, all of one size.
  round?: boolean;
  disabled?: boolean;
  background?: string;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.dockBtn,
        !compact && styles.dockBtnWide,
        round && styles.dockBtnRound,
        {
          backgroundColor: background,
          opacity: disabled ? 0.4 : pressed ? 0.6 : 1,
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

export const dockStyles = StyleSheet.create({
  dock: {
    flexDirection: "row",
    alignItems: "center",
    maxWidth: "100%",
    gap: 4,
    padding: 4,
    borderRadius: 28,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 8,
  },
  tuneRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
});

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
  dockBtnRound: {
    width: Platform.OS === "android" ? 48 : 44,
    minWidth: 0,
    paddingHorizontal: 0,
  },
  dockLabel: {
    fontSize: 14,
    fontWeight: "700",
  },
});
