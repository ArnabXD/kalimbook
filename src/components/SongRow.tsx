import { memo } from "react";
import { Platform, StyleSheet, View, useWindowDimensions } from "react-native";
import { Pressable as GesturePressable } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { type SongSummary, needs } from "../songs";
import { FONTS, type Palette, usePalette } from "../theme";
import { Icon } from "./Icon";
import { Text } from "./Text";

// Memoized: the list redraws them all when it moves a row.
export const Separator = memo(function Separator() {
  const c = usePalette();
  return <View style={[styles.separator, { backgroundColor: c.border }]} />;
});

/** What a list passes to its rows. Pass each value on its own, so `memo` still works. */
export function useSongRowLayout() {
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const leftPad = Math.max(16, insets.left);
  const rightPad = Math.max(16, insets.right);
  return {
    // Two lines cut titles off at the accessibility text sizes.
    titleLines: fontScale > 1.4 ? undefined : 2,
    leftPad,
    rightPad,
    wideColumn: width - leftPad - rightPad > 640,
  };
}

export const SongRow = memo(function SongRow({
  song,
  saved,
  titleLines,
  leftPad,
  rightPad,
  wideColumn,
  c,
  onSelect,
}: {
  song: SongSummary;
  saved: boolean;
  titleLines: number | undefined;
  leftPad: number;
  rightPad: number;
  wideColumn: boolean;
  c: Palette;
  onSelect: (id: string) => void;
}) {
  const sub = song.subtitle;
  const keysText = song.keys.join(" ");
  const stacked = titleLines === undefined;

  return (
    // Gesture Handler's, so a swipe to another tab cancels the press natively.
    <GesturePressable
      accessibilityRole="button"
      accessibilityLabel={`${song.title}. ${sub ? `${sub}. ` : ""}${needs(song)}${
        song.skipped ? `. ${song.skipped} notes out of range.` : ""
      }${saved ? ". Saved." : ""}`}
      onPress={() => onSelect(song.id)}
      android_ripple={{ color: c.well }}
      style={({ pressed }) => [
        styles.row,
        stacked && styles.rowStacked,
        wideColumn
          ? styles.rowWide
          : {
              marginLeft: -leftPad,
              marginRight: -rightPad,
              paddingLeft: leftPad,
              paddingRight: rightPad,
            },
        pressed && Platform.OS === "ios" && { backgroundColor: c.surfaceMuted },
      ]}
    >
      <View style={[styles.rowBody, stacked && styles.rowBodyStacked]}>
        <Text
          style={[styles.title, { color: c.text }]}
          numberOfLines={titleLines}
        >
          {song.title}
        </Text>
        {(sub || keysText) && (
          <Text
            maxFontSizeMultiplier={1.5}
            style={[styles.subtitle, { color: c.muted }]}
            numberOfLines={stacked ? undefined : 1}
          >
            {sub}
            {sub && keysText ? " · " : ""}
            {keysText ? (
              <Text style={[styles.notesPreview, { color: c.subtle }]}>
                {keysText}
              </Text>
            ) : null}
          </Text>
        )}
      </View>

      <View style={styles.rowTrail}>
        {saved && (
          <View accessibilityElementsHidden>
            <Icon name="star" filled size={14} color={c.accent} />
          </View>
        )}
        {song.tuning.length > 0 && (
          <View style={[styles.badge, { backgroundColor: c.accentSoft }]}>
            <Text style={[styles.badgeText, { color: c.accent }]}>
              Tune {song.tuning.length}
            </Text>
          </View>
        )}
        {song.skipped > 0 && (
          <View style={[styles.badge, { backgroundColor: c.warnSoft }]}>
            <Text style={[styles.badgeText, { color: c.warn }]}>
              ×{song.skipped}
            </Text>
          </View>
        )}
        <View accessibilityElementsHidden>
          <Icon name="chevron-right" size={14} color={c.subtle} />
        </View>
      </View>
    </GesturePressable>
  );
});

const styles = StyleSheet.create({
  separator: {
    height: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 56,
    gap: 12,
  },
  rowWide: {
    marginHorizontal: -12,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  rowStacked: {
    flexDirection: "column",
    alignItems: "flex-start",
    paddingVertical: 12,
    gap: 6,
  },
  rowBody: {
    flex: 1,
    paddingVertical: 12,
    gap: 3,
  },
  rowBodyStacked: {
    flex: 0,
    width: "100%",
    paddingVertical: 0,
  },
  title: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: "600",
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  notesPreview: {
    fontFamily: FONTS.notes,
    fontSize: 12.5,
    lineHeight: 17,
    letterSpacing: 0.2,
  },
  rowTrail: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
});
