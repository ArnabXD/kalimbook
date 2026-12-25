import { useRef } from "react";
import { StyleSheet, View } from "react-native";

import type { Palette } from "../theme";
import { Text } from "./Text";

const clamp = (x: number) => Math.max(0, Math.min(1, x));

/** A volume slider from 0 to 1. Drag or tap anywhere on it. */
export function Slider({
  label,
  value,
  onChange,
  c,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  c: Palette;
}) {
  const width = useRef(1);
  const set = (x: number) => onChange(clamp(x / width.current));
  return (
    <View style={styles.row}>
      <Text style={[styles.label, { color: c.text }]}>{label}</Text>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={`${label} volume`}
        accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) =>
          onChange(
            clamp(
              value + (e.nativeEvent.actionName === "increment" ? 0.1 : -0.1),
            ),
          )
        }
        onLayout={(e) => {
          width.current = e.nativeEvent.layout.width;
        }}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={(e) => set(e.nativeEvent.locationX)}
        onResponderMove={(e) => set(e.nativeEvent.locationX)}
        style={styles.track}
      >
        {/* No touches of its own, so locationX is always measured from the track. */}
        <View
          pointerEvents="none"
          style={[styles.rail, { backgroundColor: c.well }]}
        >
          <View
            style={[
              styles.fill,
              { width: `${value * 100}%`, backgroundColor: c.accent },
            ]}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  label: { width: 64, fontSize: 14, fontWeight: "600" },
  track: { flex: 1, height: 44, justifyContent: "center" },
  rail: { height: 8, borderRadius: 4, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 4 },
});
