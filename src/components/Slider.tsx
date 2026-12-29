import { useRef, useState } from "react";
import { type GestureResponderEvent, StyleSheet, View } from "react-native";
import Animated, { type SharedValue, useAnimatedStyle } from "react-native-reanimated";

import type { Palette } from "../theme";

const THUMB = 24;

/**
 * Places go from 0 to 1. `onChange` follows the finger, `onDone` gets the place once it lifts.
 * The thumb moves without a React render.
 */
export function Slider({
  c,
  label,
  value,
  place,
  middle = false,
  onChange,
  onDone,
  onCancel,
  onStep,
}: {
  c: Palette;
  label: string;
  value: string;
  place: SharedValue<number>;
  middle?: boolean;
  onChange: (place: number) => void;
  onDone: (place: number) => void;
  onCancel: () => void;
  /** For screen readers: 1 is up, -1 is down. */
  onStep: (by: 1 | -1) => void;
}) {
  const [width, setWidth] = useState(0);
  // Where the finger came down, on the slider and on the page.
  const down = useRef({ x: 0, page: 0 });
  const placeOf = (e: GestureResponderEvent) => {
    const x = down.current.x + e.nativeEvent.pageX - down.current.page;
    return Math.min(1, Math.max(0, (x - THUMB / 2) / (width - THUMB)));
  };
  const thumb = useAnimatedStyle(() => ({
    transform: [{ translateX: place.get() * Math.max(0, width - THUMB) }],
  }));

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: value }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => onStep(e.nativeEvent.actionName === "increment" ? 1 : -1)}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => width > THUMB}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => {
        down.current = { x: e.nativeEvent.locationX, page: e.nativeEvent.pageX };
        onChange(placeOf(e));
      }}
      onResponderMove={(e) => onChange(placeOf(e))}
      onResponderRelease={(e) => onDone(placeOf(e))}
      onResponderTerminate={onCancel}
      style={styles.touch}
    >
      <View pointerEvents="none" style={[styles.track, { backgroundColor: c.subtle }]} />
      {middle && <View pointerEvents="none" style={[styles.middle, { backgroundColor: c.subtle }]} />}
      <Animated.View pointerEvents="none" style={[styles.thumb, { backgroundColor: c.accent }, thumb]} />
    </View>
  );
}

const styles = StyleSheet.create({
  touch: { flex: 1, height: 48, justifyContent: "center" },
  track: { height: 3, borderRadius: 2, marginHorizontal: THUMB / 2 },
  middle: { position: "absolute", left: "50%", marginLeft: -1, width: 2, height: 14 },
  thumb: { position: "absolute", left: 0, width: THUMB, height: THUMB, borderRadius: THUMB / 2 },
});
