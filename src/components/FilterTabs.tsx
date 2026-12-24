import { type ComponentRef, useEffect, useMemo, useRef, useState } from "react";
import {
  type LayoutRectangle,
  Platform,
  Pressable,
  StyleSheet,
  type ViewStyle,
} from "react-native";
import { ScrollView } from "react-native-gesture-handler";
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
  const stripRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [layouts, setLayouts] = useState<
    Partial<Record<FilterKey, LayoutRectangle>>
  >({});
  // A swipe can select a tab that large text has pushed off screen.
  const selectedX = layouts[filter]?.x;
  useEffect(() => {
    if (selectedX === undefined) return;
    stripRef.current?.scrollTo({ x: Math.max(0, selectedX - 48) });
  }, [selectedX]);

  // Kept between renders, or the animated style is set up again on each one.
  const { lefts, scales } = useMemo(() => {
    const measured = FILTER_ORDER.flatMap((f) => layouts[f] ?? []);
    return {
      lefts: measured.map((l) => l.x + TAB_PAD),
      scales: measured.map((l) => (l.width - 2 * TAB_PAD) / INDICATOR_WIDTH),
    };
  }, [layouts]);
  const indicatorStyle = useAnimatedStyle(() => {
    if (lefts.length !== FILTER_ORDER.length) return {};
    const at = (values: number[]) =>
      interpolate(position.get(), TAB_INDEXES, values, Extrapolation.CLAMP);
    return { transform: [{ translateX: at(lefts) }, { scaleX: at(scales) }] };
  });

  return (
    <ScrollView
      ref={stripRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[styles.tabs, contentStyle]}
    >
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tabs: {
    flexDirection: "row",
    gap: 16,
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
    bottom: 0,
    width: INDICATOR_WIDTH,
    height: 2.5,
    transformOrigin: "left",
  },
});
