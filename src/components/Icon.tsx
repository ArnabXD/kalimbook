import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { SymbolView } from "expo-symbols";
import { Platform, Pressable, StyleSheet } from "react-native";

import type { Palette } from "../theme";
import { Text } from "./Text";

export type IconName =
  | "star.fill"
  | "star"
  | "questionmark.circle"
  | "questionmark.circle.fill"
  | "gearshape"
  | "tuningfork"
  | "chevron.right"
  | "shuffle"
  | "play.fill"
  | "pause.fill"
  | "textformat.size"
  | "speedometer"
  | "arrow.up.right"
  | "exclamationmark.triangle"
  | "music.note.list"
  | "cup.and.saucer"
  | "paperplane.circle";

const MATERIAL_ICON: Record<
  IconName,
  React.ComponentProps<typeof MaterialIcons>["name"]
> = {
  "star.fill": "star",
  star: "star-outline",
  "questionmark.circle": "help-outline",
  "questionmark.circle.fill": "help",
  gearshape: "settings",
  tuningfork: "graphic-eq",
  "chevron.right": "chevron-right",
  shuffle: "shuffle",
  "play.fill": "play-arrow",
  "pause.fill": "pause",
  "textformat.size": "format-size",
  speedometer: "speed",
  "arrow.up.right": "arrow-outward",
  "exclamationmark.triangle": "warning-amber",
  "music.note.list": "library-music",
  "cup.and.saucer": "local-cafe",
  "paperplane.circle": "telegram",
};

/** Renders an SF Symbol on iOS and a MaterialIcons glyph elsewhere. */
export function Icon({
  name,
  size,
  color,
}: {
  name: IconName;
  size: number;
  color: string;
}) {
  // SymbolView only draws its fallback here, after loading a font and re-rendering per icon.
  if (Platform.OS !== "ios") {
    return (
      <MaterialIcons name={MATERIAL_ICON[name]} size={size} color={color} />
    );
  }
  return <SymbolView name={name} size={size} tintColor={color} />;
}

/** Platform-appropriate navigation bar action button with a >=44pt hit area. */
export function HeaderButton({
  icon,
  label,
  text,
  c,
  active = false,
  onPress,
}: {
  icon: IconName;
  label: string;
  text?: string;
  c: Palette;
  active?: boolean;
  onPress: () => void;
}) {
  const isIos = Platform.OS === "ios";
  if (!isIos && text) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={active ? { selected: true } : undefined}
        onPress={onPress}
        hitSlop={6}
        android_ripple={{ color: c.border, borderless: false }}
        style={[
          styles.pillBtn,
          { backgroundColor: c.accentSoft, borderColor: c.border },
        ]}
      >
        <Icon name={icon} size={17} color={c.accent} />
        <Text
          maxFontSizeMultiplier={1.2}
          style={[styles.pillText, { color: c.accent }]}
        >
          {text}
        </Text>
      </Pressable>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={active ? { selected: true } : undefined}
      onPress={onPress}
      hitSlop={isIos ? 8 : 4}
      android_ripple={{ color: c.well, borderless: true, radius: 22 }}
      style={({ pressed }) => [
        isIos ? styles.btnIos : styles.btnAndroid,
        { opacity: pressed && isIos ? 0.65 : 1 },
      ]}
    >
      <Icon
        name={icon}
        size={isIos ? 18 : 22}
        color={active || isIos ? c.accent : c.text}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btnIos: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  btnAndroid: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  pillBtn: {
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    marginRight: 2,
  },
  pillText: {
    fontSize: 13,
    fontWeight: "700",
  },
});
