import { Pressable, StyleSheet, View } from "react-native";

import { chipsOf } from "../editing";
import { GUIDE_TINES, KALIMBA_TINES, tineHeight } from "../songs";
import { FONTS, type Palette } from "../theme";
import { Text } from "./Text";

type ChipsProps = {
  text: string;
  /** The chosen chip, or -1. */
  chosen: number;
  /** Tapped tines go in after the chosen chip, where a + shows it. */
  inserting: boolean;
  /** Seconds from each note to the next, when the line has timings: a longer note is wider. */
  lengths?: number[];
  /** Which note is sounding, counted from 0. */
  sounding?: number;
  c: Palette;
  onChoose: (chip: number) => void;
  onInsert: () => void;
};

/** A notes line to edit: each note, bar or other mark is a button. */
export function NoteChips(p: ChipsProps) {
  const { c } = p;
  const chips = chipsOf(p.text);
  // Which note each chip is, counting only the notes.
  const order = chips.map(
    (_, i) => chips.slice(0, i).filter((x) => x.type === "note").length,
  );
  return (
    <View style={styles.row}>
      {chips.map((chip, i) => {
        const on = i === p.chosen && !p.inserting;
        const plays = chip.type === "note" || chip.type === "skip";
        const note = order[i];
        const heard = chip.type === "note" && note === p.sounding;
        const length = chip.type === "note" ? p.lengths?.[note] : undefined;
        return [
          <Pressable
            key={i}
            accessibilityRole="button"
            accessibilityLabel={chip.value}
            accessibilityState={{ selected: on }}
            onPress={() => p.onChoose(i)}
            style={[
              styles.chip,
              length !== undefined && { width: length * 85, alignItems: "flex-start" },
              {
                backgroundColor: on
                  ? c.accent
                  : heard
                    ? c.accentSoft
                    : plays
                      ? c.well
                      : "transparent",
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                {
                  color: on
                    ? c.onAccent
                    : heard
                      ? c.accent
                      : chip.type === "skip"
                      ? c.warn
                      : plays
                        ? c.text
                        : c.muted,
                },
              ]}
            >
              {chip.value}
            </Text>
          </Pressable>,
          i === p.chosen && (
            <Pressable
              key="add"
              accessibilityRole="button"
              accessibilityLabel="Add notes here"
              accessibilityState={{ selected: p.inserting }}
              onPress={p.onInsert}
              style={[
                styles.chip,
                styles.add,
                {
                  borderColor: c.accent,
                  backgroundColor: p.inserting ? c.accent : "transparent",
                },
              ]}
            >
              <Text
                style={[styles.chipText, { color: p.inserting ? c.onAccent : c.accent }]}
              >
                +
              </Text>
            </Pressable>
          ),
        ];
      })}
    </View>
  );
}

type TinesProps = {
  /** The tine to show as the chosen note. */
  lit?: string;
  c: Palette;
  onPluck: (tine: string) => void;
};

/** A 17-key kalimba to tap, laid out as the real one: long tines in the middle, high notes outwards. */
export function Tines({ lit, c, onPluck }: TinesProps) {
  return (
    <View style={styles.tines}>
      {KALIMBA_TINES.map((tine, i) => {
        const on = tine === lit;
        return (
          <Pressable
            key={tine}
            accessibilityRole="button"
            accessibilityLabel={`Tine ${tine}`}
            accessibilityState={{ selected: on }}
            onPress={() => onPluck(tine)}
            style={({ pressed }) => [
              styles.tine,
              {
                height: TINE * tineHeight(i, 17),
                // The painted tines of a real kalimba, to find your place by.
                backgroundColor: on || pressed ? c.accent : GUIDE_TINES.has(tine) ? c.accentSoft : c.well,
              },
            ]}
          >
            <Text style={[styles.tineText, { color: on ? c.onAccent : c.text }]}>{tine}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// The longest tine: tall, because 17 across a phone leaves each one narrow.
const TINE = 112;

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
  add: { minWidth: 28, paddingHorizontal: 0, borderWidth: 1, borderStyle: "dashed" },
  chipText: { fontFamily: FONTS.notes, fontSize: 17, fontWeight: "700" },
  tines: { flexDirection: "row", alignItems: "flex-start", gap: 2, height: TINE },
  tine: {
    flex: 1,
    justifyContent: "flex-end",
    alignItems: "center",
    paddingBottom: 5,
    borderBottomLeftRadius: 9,
    borderBottomRightRadius: 9,
  },
  tineText: { fontFamily: FONTS.notes, fontSize: 12, fontWeight: "700" },
});
