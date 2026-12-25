import { Pressable, StyleSheet, View } from "react-native";

import { PITCHES, chipsOf } from "../editing";
import { FONTS, type Palette } from "../theme";
import { Text } from "./Text";

const plays = (type: string | undefined) => type === "note" || type === "skip";

type ChipsProps = {
  text: string;
  /** The chosen chip, or -1. */
  chosen: number;
  c: Palette;
  onChoose: (chip: number) => void;
};

/** A notes line to edit: each note, bar or other mark is a button. */
export function NoteChips({ text, chosen, c, onChoose }: ChipsProps) {
  return (
    <View style={styles.row}>
      {chipsOf(text).map((chip, i) => {
        const on = i === chosen;
        const note = plays(chip.type);
        return (
          <Pressable
            key={i}
            accessibilityRole="button"
            accessibilityLabel={chip.value}
            accessibilityState={{ selected: on }}
            onPress={() => onChoose(i)}
            style={[
              styles.chip,
              {
                backgroundColor: on ? c.accent : note ? c.well : "transparent",
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                {
                  color: on
                    ? c.onAccent
                    : chip.type === "skip"
                      ? c.warn
                      : note
                        ? c.text
                        : c.muted,
                },
              ]}
            >
              {chip.value}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

type ToolsProps = {
  /** The line with the chosen chip, and which chip. */
  text: string;
  chosen: number;
  c: Palette;
  onPitch: (pitch: string) => void;
  /** Label, whether it can be used now, and what it does. */
  actions: [string, boolean, () => void][];
};

/** Every note of the kalimba to change the chosen chip to, and what else can be done with it. */
export function NoteTools({ text, chosen, c, onPitch, actions }: ToolsProps) {
  const chip = chipsOf(text)[chosen];
  const note = plays(chip?.type);
  return (
    <>
      <View style={styles.row}>
        {PITCHES.map((pitch) => {
          const on = note && chip.value === pitch;
          return (
            <Pressable
              key={pitch}
              accessibilityRole="button"
              accessibilityLabel={`Change to ${pitch}`}
              accessibilityState={{ selected: on, disabled: !note }}
              disabled={!note}
              onPress={() => onPitch(pitch)}
              style={[
                styles.chip,
                styles.pitch,
                {
                  backgroundColor: on ? c.accent : c.well,
                  opacity: note ? 1 : 0.4,
                },
              ]}
            >
              <Text
                style={[styles.chipText, { color: on ? c.onAccent : c.text }]}
              >
                {pitch}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.actions}>
        {actions.map(([label, enabled, run]) => (
          <Pressable
            key={label}
            accessibilityRole="button"
            accessibilityState={{ disabled: !enabled }}
            disabled={!enabled}
            onPress={run}
            style={[
              styles.action,
              { borderColor: c.border, opacity: enabled ? 1 : 0.4 },
            ]}
          >
            <Text
              style={[
                styles.actionText,
                { color: label.startsWith("Delete") ? c.warn : c.text },
              ]}
            >
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  chip: {
    minWidth: 40,
    height: 40,
    paddingHorizontal: 8,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  // Narrow enough for all 17 in two rows on a phone.
  pitch: { minWidth: 34, paddingHorizontal: 4 },
  chipText: { fontFamily: FONTS.notes, fontSize: 17, fontWeight: "700" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  action: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    justifyContent: "center",
  },
  actionText: { fontSize: 14, fontWeight: "600" },
});
