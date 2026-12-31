import { useMemo, useState } from "react";
import {
  type LayoutRectangle,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";
import Animated, {
  Extrapolation,
  type SharedValue,
  interpolate,
  useAnimatedStyle,
} from "react-native-reanimated";

import type { FilterKey } from "../songs";
import type { Palette } from "../theme";
import { Text } from "./Text";

export const FILTER_ORDER: FilterKey[] = ["ready", "all", "saved", "tuned"];

export const FILTER_LABEL: Record<FilterKey, string> = {
  ready: "Ready in C",
  all: "All",
  saved: "Saved",
  tuned: "Needs tuning",
};

const TAB_INDEXES = FILTER_ORDER.map((_, i) => i);
const TAB_PAD = 4;
// The underline is this wide and scaled to fit each tab, because scaling is cheaper to animate than width.
const INDICATOR_WIDTH = 100;
const INDICATOR_HEIGHT = 2.5;

export function FilterTabs({
  filter,
  position,
  onChange,
  contentStyle,
  c,
}: {
  filter: FilterKey;
  position: SharedValue<number>;
  onChange: (f: FilterKey) => void;
  contentStyle: ViewStyle;
  c: Palette;
}) {
  const [layouts, setLayouts] = useState<
    Partial<Record<FilterKey, LayoutRectangle>>
  >({});

  // Kept between renders, or the animated style is set up again on each one.
  const { lefts, tops, scales } = useMemo(() => {
    const measured = FILTER_ORDER.flatMap((f) => layouts[f] ?? []);
    return {
      lefts: measured.map((l) => l.x + TAB_PAD),
      tops: measured.map((l) => l.y + l.height - INDICATOR_HEIGHT),
      scales: measured.map((l) => (l.width - 2 * TAB_PAD) / INDICATOR_WIDTH),
    };
  }, [layouts]);
  const indicatorStyle = useAnimatedStyle(() => {
    if (lefts.length !== FILTER_ORDER.length) return {};
    const at = (values: number[]) =>
      interpolate(position.get(), TAB_INDEXES, values, Extrapolation.CLAMP);
    return {
      transform: [
        { translateX: at(lefts) },
        { translateY: at(tops) },
        { scaleX: at(scales) },
      ],
    };
  });

  // Large text wraps instead of scrolling: iOS 26 can leave a blur over a scroll view under the
  // header after the phone is turned.
  return (
    <View style={[styles.tabs, contentStyle]}>
      {FILTER_ORDER.map((f) => {
        const on = f === filter;
        return (
          <Pressable
            key={f}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(f)}
            onLayout={(e) => {
              const { layout } = e.nativeEvent;
              setLayouts((prev) => ({ ...prev, [f]: layout }));
            }}
            android_ripple={{ color: c.well }}
            style={({ pressed }) => [
              styles.tab,
              {
                opacity: pressed && Platform.OS === "ios" ? 0.7 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.tabText,
                { color: on ? c.accent : c.muted },
              ]}
            >
              {FILTER_LABEL[f]}
            </Text>
          </Pressable>
        );
      })}
      {lefts.length === FILTER_ORDER.length && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.tabIndicator,
            { backgroundColor: c.accent },
            indicatorStyle,
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 16,
  },
  tab: {
    minHeight: Platform.OS === "android" ? 48 : 44,
    paddingHorizontal: TAB_PAD,
    paddingTop: 12,
  },
  tabText: {
    fontSize: 14,
    lineHeight: 18,
    // The same for every tab: a heavier active label is wider and shifts the others.
    fontWeight: "600",
  },
  tabIndicator: {
    position: "absolute",
    left: 0,
    top: 0,
    width: INDICATOR_WIDTH,
    height: INDICATOR_HEIGHT,
    transformOrigin: "left",
  },
});
