import { memo } from "react";
import { Platform, Pressable, StyleSheet } from "react-native";
import Svg, { Path } from "react-native-svg";

import type { Palette } from "../theme";
import { Text } from "./Text";

/** Outlines on a 24 by 24 grid, from Lucide (lucide.dev). Telegram is drawn to match them. */
const PATHS = {
  "arrow-left": "m12 19-7-7 7-7M19 12H5",
  "arrow-right": "M5 12h14M12 5l7 7-7 7",
  check: "M20 6 9 17l-5-5",
  "arrow-up-right": "M7 7h10v10M7 17 17 7",
  "audio-lines": "M2 10v3M6 6v11M10 3v18M14 8v7M18 5v13M22 10v3",
  "chevron-right": "M9 18l6-6-6-6",
  coffee:
    "M10 2v2M14 2v2M6 2v2M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1",
  delete:
    "M10 5a2 2 0 0 0-1.344.519l-6.328 5.74a1 1 0 0 0 0 1.481l6.328 5.741A2 2 0 0 0 10 19h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zM12 9l6 6M18 9l-6 6",
  gauge: "M12 14l4-4M3.34 19a10 10 0 1 1 17.32 0",
  help: "M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5M12 17h.01",
  "list-plus": "M16 5H3M11 12H3M16 19H3M18 9v6M21 12h-6",
  "list-music":
    "M16 5H3M11 12H3M11 19H3M21 16V5M15 16a3 3 0 1 0 6 0a3 3 0 1 0-6 0",
  pause:
    "M15 3h3a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM6 3h3a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z",
  pencil:
    "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497zM15 5l4 4",
  plus: "M5 12h14M12 5v14",
  play: "M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z",
  scale:
    "M12 3v18M19 8l3 8a5 5 0 0 1-6 0zV7M3 7h1a17 17 0 0 0 8-2 17 17 0 0 0 8 2h1M5 8l3 8a5 5 0 0 1-6 0zV7M7 21h10",
  scissors:
    "M3 6a3 3 0 1 0 6 0a3 3 0 1 0-6 0M8.12 8.12 12 12M20 4 8.12 15.88M3 18a3 3 0 1 0 6 0a3 3 0 1 0-6 0M14.8 14.8 20 20",
  settings:
    "M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0",
  shuffle:
    "M18 14l4 4-4 4M18 2l4 4-4 4M2 18h1.973a4 4 0 0 0 3.3-1.7l5.454-8.6a4 4 0 0 1 3.3-1.7H22M2 6h1.972a4 4 0 0 1 3.6 2.2M22 18h-6.041a4 4 0 0 1-3.3-1.8l-.359-.45",
  sliders:
    "M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4",
  star: "M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z",
  telegram:
    "M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0M6.5 11.8L17 7.5L15 16.5L10.5 13.2zM10.5 13.2L17 7.5M10.5 13.2V16.5L12.4 14.6",
  "text-size":
    "M15 16l2.536-7.328a1.02 1.02 1 0 1 1.928 0L22 16M15.697 14h5.606M2 16l4.039-9.69a.5.5 0 0 1 .923 0L11 16M3.304 13h6.392",
  trash:
    "M10 11v6M14 11v6M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2",
  "triangle-alert":
    "M21.73 18l-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3M12 9v4M12 17h.01",
  undo: "M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5v0a5.5 5.5 0 0 1-5.5 5.5H11",
  x: "M18 6 6 18M6 6l12 12",
};

export type IconName = keyof typeof PATHS;

/** Memo: an icon is redrawn with every button that changes, and drawing one is not cheap. */
export const Icon = memo(function Icon({
  name,
  size,
  color,
  filled = false,
}: {
  name: IconName;
  size: number;
  color: string;
  filled?: boolean;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d={PATHS[name]}
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill={filled ? color : "none"}
      />
    </Svg>
  );
});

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
        filled={active}
        size={isIos ? 20 : 22}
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
