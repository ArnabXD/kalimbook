import {
  type ComponentRef,
  startTransition,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AccessibilityInfo,
  type LayoutRectangle,
  Platform,
  Pressable,
  StyleSheet,
  type ViewStyle,
} from "react-native";
import {
  type PanGestureConfig,
  ScrollView,
  usePanGesture,
} from "react-native-gesture-handler";
import Animated, {
  Extrapolation,
  type SharedValue,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import type { FilterKey } from "../songs";
import type { Palette } from "../theme";
import { Text } from "./Text";

const FILTER_ORDER: FilterKey[] = ["ready", "all", "saved", "tuned"];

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

/**
 * The selected filter, plus the motion for changing it by tap or sideways swipe.
 * Animations run on the UI thread, so they stay smooth while the new rows render.
 */
export function useFilterSwipe(width: number) {
  // A new object on every change, so changing back mid-way still plays the entrance.
  const [tab, setTab] = useState<{ filter: FilterKey; enterFrom: number }>({
    filter: FILTER_ORDER[0],
    enterFrom: 0,
  });
  // The tab being moved to; `tab` follows once its rows have rendered.
  const target = useRef(0);
  // The same, for the swipe handlers on the UI thread.
  const targetShared = useSharedValue(0);
  const reduceMotion = useRef(false);
  const reduceMotionShared = useSharedValue(false);
  /** Underline position in tabs: 0 is the first tab, 1 the second. */
  const position = useSharedValue(0);
  /** Sideways offset of the rows in points. */
  const slide = useSharedValue(0);
  const distance = width * 0.6;

  useEffect(() => {
    const set = (on: boolean) => {
      reduceMotion.current = on;
      reduceMotionShared.set(on);
    };
    AccessibilityInfo.isReduceMotionEnabled().then(set);
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", set);
    return () => sub.remove();
  }, [reduceMotionShared]);

  const animate = useCallback(
    (value: SharedValue<number>, toValue: number, duration: number) =>
      value.set(
        withTiming(toValue, {
          duration: reduceMotion.current ? 0 : duration,
        }),
      ),
    [],
  );

  const goTo = useCallback(
    (index: number) => {
      animate(position, index, 220);
      if (index === target.current) {
        animate(slide, 0, 180);
        return;
      }
      const enterFrom = reduceMotion.current
        ? 0
        : Math.sign(index - target.current) * distance;
      target.current = index;
      targetShared.set(index);
      animate(slide, -enterFrom, 90);
      startTransition(() =>
        setTab({ filter: FILTER_ORDER[index], enterFrom }),
      );
    },
    [animate, position, slide, distance, targetShared],
  );

  useLayoutEffect(() => {
    slide.set(tab.enterFrom);
    animate(slide, 0, 220);
  }, [tab, slide, animate]);

  const changeFilter = useCallback(
    (f: FilterKey) => goTo(FILTER_ORDER.indexOf(f)),
    [goTo],
  );

  const swipeConfig = useMemo<PanGestureConfig>(
    () => ({
      activeOffsetX: [-12, 12],
      failOffsetY: [-10, 10],
      onUpdate: ({ translationX }) => {
        "worklet";
        if (reduceMotionShared.get()) return;
        const from = targetShared.get();
        const hasNext = FILTER_ORDER[from - Math.sign(translationX)];
        const dx = hasNext ? translationX : translationX * 0.2;
        slide.set(dx);
        position.set(from - dx / width);
      },
      onDeactivate: ({ canceled, translationX, velocityX }) => {
        "worklet";
        const from = targetShared.get();
        const next = from - Math.sign(translationX);
        const far = Math.abs(translationX) > width * 0.25;
        const flicked =
          Math.abs(velocityX) > 400 && velocityX * translationX > 0;
        const change = !canceled && FILTER_ORDER[next] && (far || flicked);
        scheduleOnRN(goTo, change ? next : from);
      },
    }),
    [goTo, slide, position, width, targetShared, reduceMotionShared],
  );
  const swipe = usePanGesture(swipeConfig);

  const slideStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      slide.get(),
      [-distance, 0, distance],
      [0, 1, 0],
      Extrapolation.CLAMP,
    ),
    transform: [{ translateX: slide.get() }],
  }));

  return {
    filter: tab.filter,
    changeFilter,
    position,
    slideStyle,
    swipe,
    /** Changes identity each time a tab's rows are shown. */
    entered: tab,
  };
}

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
                {
                  color: on ? c.accent : c.muted,
                  fontWeight: on ? "700" : "600",
                },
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
