import { memo, useMemo, useState, useSyncExternalStore } from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";

import { spokenLine, tokenizeNoteLine } from "../songs";
import { FONTS, type Palette } from "../theme";
import { GAP, boxHeight, boxWidth, lineWidth, rowStarts, rowWidth } from "./rows";

type Props = {
  text: string;
  /** Seconds from each note to the next. */
  lengths: number[];
  size: number;
  c: Palette;
  /** Which note is sounding, counted from 0. */
  active?: number;
  /** Which rows to draw, told apart from the rest by the page: the first one, and the one after the last. */
  near: {
    watch: (tell: () => void) => () => void;
    span: (rows: number, step: number) => string;
  };
};

/**
 * A tab line with a box for each note, as wide as the note is long. It has its full height from the
 * start, worked out from the boxes, and holds only the rows near the screen.
 */
export function TimedLine({ text, lengths, size, c, active, near }: Props) {
  const screen = useWindowDimensions().width;
  // A guess until the row is measured, so that the first drawing is all but always the right one.
  const [measured, setWidth] = useState<number>();
  // Read from the text once: a line is redrawn at every new width, row and sounding note.
  const { notes, label } = useMemo(
    () => ({ notes: tokenizeNoteLine(text).filter((t) => t.type === "note"), label: spokenLine(text) }),
    [text],
  );
  const widths = notes.map((_, i) => boxWidth(lengths[i], size));
  const width = measured ?? lineWidth(screen);
  const starts = rowStarts(widths, width);
  const step = boxHeight(size) + GAP;
  const [from, to] = useSyncExternalStore(near.watch, () => near.span(starts.length, step))
    .split(" ")
    .map(Number);

  // A bar in place of a row not drawn yet. Its margin keeps the next one off its row.
  const bar = (row: number) => {
    const wide = rowWidth(widths, starts[row], starts[row + 1] ?? notes.length);
    return (
      <View
        key={`row${row}`}
        style={[
          styles.bar,
          { width: wide, marginRight: Math.max(0, width - wide), height: boxHeight(size), backgroundColor: c.well },
        ]}
      />
    );
  };

  return (
    <View
      accessible
      accessibilityLabel={label}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.line, { height: Math.max(0, starts.length * step - GAP) }]}
    >
      {starts.slice(0, from).map((_, row) => bar(row))}
      {notes.slice(starts[from] ?? notes.length, starts[to]).map((t, i) => {
        const n = starts[from] + i;
        return <Note key={n} value={t.value} length={lengths[n]} size={size} c={c} lit={n === active} />;
      })}
      {starts.slice(to).map((_, i) => bar(to + i))}
    </View>
  );
}

/** Memo: of a long line, a sounding note changes two of these. */
const Note = memo(function Note({
  value,
  length,
  size,
  c,
  lit,
}: {
  value: string;
  length: number;
  size: number;
  c: Palette;
  lit: boolean;
}) {
  return (
    <View
      style={[
        styles.box,
        {
          width: boxWidth(length, size),
          height: boxHeight(size),
          backgroundColor: lit ? c.accent : c.well,
        },
      ]}
    >
      <Text
        style={{ fontFamily: FONTS.notes, fontSize: size, fontWeight: "700", color: lit ? c.onAccent : c.text }}
      >
        {value}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  // Wrapped by the layout itself, as `rowStarts` wraps: the drawn notes begin at the start of a row.
  line: { flexDirection: "row", flexWrap: "wrap", alignContent: "flex-start", gap: GAP },
  box: { borderRadius: 8, paddingLeft: 7, justifyContent: "center" },
  bar: { borderRadius: 8 },
});
