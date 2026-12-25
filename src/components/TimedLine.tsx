import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";

import { tokenizeNoteLine } from "../songs";
import { FONTS, type Palette } from "../theme";

type Props = {
  text: string;
  /** Seconds from each note to the next. */
  lengths: number[];
  size: number;
  c: Palette;
  /** Which note is sounding, counted from 0. */
  active?: number;
};

/** A tab line with a box for each note, as wide as the note is long. */
export const TimedLine = memo(
  function TimedLine({ text, lengths, size, c, active }: Props) {
    const notes = tokenizeNoteLine(text).filter((t) => t.type === "note");
    return (
      <View accessible accessibilityLabel={text} style={styles.row}>
        {notes.map((t, i) => (
          <View
            key={i}
            style={[
              styles.box,
              {
                // Wide enough for a note with two octave marks.
                minWidth: size * 1.9,
                width: lengths[i] * size * 5,
                height: size * 1.9,
                backgroundColor: i === active ? c.accent : c.well,
              },
            ]}
          >
            <Text
              style={{
                fontFamily: FONTS.notes,
                fontSize: size,
                fontWeight: "700",
                color: i === active ? c.onAccent : c.text,
              }}
            >
              {t.value}
            </Text>
          </View>
        ))}
      </View>
    );
  },
  // The lengths are a new list whenever any line of the song changes.
  (a, b) =>
    a.text === b.text &&
    a.size === b.size &&
    a.c === b.c &&
    a.active === b.active &&
    a.lengths.length === b.lengths.length &&
    a.lengths.every((length, i) => length === b.lengths[i]),
);

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  box: { borderRadius: 8, paddingLeft: 7, justifyContent: "center" },
});
