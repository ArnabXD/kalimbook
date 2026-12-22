import { useAnimatedHeaderHeight } from "@react-navigation/native-stack";
import {
  type ReactNode,
  createContext,
  use,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  Animated,
  type LayoutChangeEvent,
  Platform,
  StyleSheet,
} from "react-native";

/** How far down the content the part that stays on screen starts. */
export const StickyFrom = createContext(0);

/**
 * `StickyHeaderComponent` for a list that runs under the iOS title bar.
 * React Native's own one pins to the top edge of the list, which that bar covers.
 * What comes before `StickyFrom` scrolls away; the rest of the header stays.
 */
export function StickyHeader({
  children,
  onLayout,
  scrollAnimatedValue,
}: {
  children?: ReactNode;
  onLayout: (e: LayoutChangeEvent) => void;
  scrollAnimatedValue: Animated.Value;
}) {
  const titleBarHeight = useAnimatedHeaderHeight();
  const y = use(StickyFrom);

  const translateY = useMemo(() => {
    const visibleTop = Animated.add(
      scrollAnimatedValue,
      Platform.OS === "ios" ? titleBarHeight : 0,
    );
    return visibleTop.interpolate({
      inputRange: [y, y + 1],
      outputRange: [0, 1],
      extrapolateLeft: "clamp",
    });
  }, [scrollAnimatedValue, titleBarHeight, y]);

  // The native driver moves the strip without telling layout, and a press that slides
  // slightly is checked against layout. So hand over the position once scrolling pauses.
  const [settledY, setSettledY] = useState(0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const id = translateY.addListener(({ value }) => {
      clearTimeout(timer);
      timer = setTimeout(() => setSettledY(value), 64);
    });
    return () => {
      clearTimeout(timer);
      translateY.removeListener(id);
    };
  }, [translateY]);

  return (
    <Animated.View
      passthroughAnimatedPropExplicitValues={{
        style: { transform: [{ translateY: settledY }] },
      }}
      onLayout={onLayout}
      style={[styles.sticky, { transform: [{ translateY }] }]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Keeps the rows, which come later in the list, underneath.
  sticky: {
    zIndex: 1,
  },
});
