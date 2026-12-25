import {
  memo,
  useCallback,
  useDeferredValue,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { type Chip, chipsOf } from "../editing";
import {
  GUIDE_TINES,
  KALIMBA_TINES,
  spokenToken,
  tineHeight,
} from "../songs";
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

/**
 * A key for each chip that stays with it when another comes or goes: what is the same from the start
 * and from the end keeps its key, and only what is between is new.
 */
function useKeys(chips: Chip[]): number[] {
  const names = chips.map((chip) => chip.value);
  const [kept, setKept] = useState(() => ({ names, keys: names.map((_, i) => i), next: names.length }));
  if (kept.names.join("\n") === names.join("\n")) return kept.keys;
  const old = kept.names;
  let start = 0;
  while (start < old.length && start < names.length && old[start] === names[start]) start++;
  let end = 0;
  while (end < old.length - start && end < names.length - start && old[old.length - 1 - end] === names[names.length - 1 - end])
    end++;
  let next = kept.next;
  const keys = names.map((_, i) => {
    if (i < start) return kept.keys[i];
    if (i >= names.length - end) return kept.keys[i - names.length + old.length];
    // Changed in place, as a note given another tine.
    return names.length === old.length ? kept.keys[i] : next++;
  });
  setKept({ names, keys, next });
  return keys;
}

/** A notes line to edit: each note, bar or other mark is a button. */
export function NoteChips(p: ChipsProps) {
  const { c } = p;
  const chips = chipsOf(p.text);
  const keys = useKeys(chips);
  // A × has a place in the block too.
  const total = chips.filter((x) => x.type === "note" || x.type === "skip").length;
  let place = 0;
  const labels = chips.map((chip) =>
    chip.type === "note" || chip.type === "skip"
      ? `${spokenToken(chip)}, note ${++place} of ${total}`
      : spokenToken(chip),
  );
  // "Note 3 of 140": one more note changes this on every chip. It is read out, not seen, so it
  // follows. A string, so that nothing is drawn twice when it has not changed.
  const later = useDeferredValue(JSON.stringify(labels.map((label, i) => [keys[i], label])));
  const spoken = new Map(JSON.parse(later) as [number, string][]);
  // The same function between renders, or every chip is redrawn.
  const latest = useRef({ keys, onChoose: p.onChoose });
  useLayoutEffect(() => {
    latest.current = { keys, onChoose: p.onChoose };
  });
  const choose = useCallback((key: number) => latest.current.onChoose(latest.current.keys.indexOf(key)), []);
  let note = 0;
  return (
    <View style={styles.row}>
      {/* Where the notes will go, a note chip's size, so that the first one moves nothing. */}
      {!chips.length && <View style={[styles.chip, styles.dashed, { borderColor: c.borderStrong }]} />}
      {/* One flat list: in a list of pairs, a chip's key would hold only in its place. */}
      {chips.flatMap((chip, i) => {
        const nth = chip.type === "note" ? note++ : -1;
        return [
          <ChipButton
            key={keys[i]}
            id={keys[i]}
            value={chip.value}
            type={chip.type}
            label={spoken.get(keys[i]) ?? labels[i]}
            on={i === p.chosen && !p.inserting}
            heard={chip.type === "note" && nth === p.sounding}
            length={chip.type === "note" ? p.lengths?.[nth] : undefined}
            c={c}
            onChoose={choose}
          />,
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
                styles.dashed,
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

/** One chip. Memo: a line can have over a hundred, and a tap changes one or two. */
const ChipButton = memo(function ChipButton({
  id,
  value,
  type,
  label,
  on,
  heard,
  length,
  c,
  onChoose,
}: {
  id: number;
  value: string;
  type: Chip["type"];
  label: string;
  on: boolean;
  heard: boolean;
  length?: number;
  c: Palette;
  onChoose: (key: number) => void;
}) {
  const plays = type === "note" || type === "skip";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      onPress={() => onChoose(id)}
      style={[
        styles.chip,
        // Not `width`: large text must be able to widen it.
        length !== undefined && { minWidth: Math.max(40, length * 85), alignItems: "flex-start" },
        {
          backgroundColor: on ? c.accent : heard ? c.accentSoft : plays ? c.well : "transparent",
        },
        // A ring, not a border: it takes no room.
        heard && !on && { outlineWidth: 2, outlineColor: c.accent },
      ]}
    >
      <Text
        style={[
          styles.chipText,
          {
            color: on ? c.onAccent : heard ? c.accent : type === "skip" ? c.warn : plays ? c.text : c.muted,
          },
        ]}
      >
        {value}
      </Text>
    </Pressable>
  );
});

type TinesProps = {
  /** The tine to show as the chosen note. */
  lit?: string;
  /** Of the longest tine. */
  height?: number;
  c: Palette;
  onPluck: (tine: string) => void;
};

/** A 17-key kalimba to tap, laid out as the real one: long tines in the middle, high notes outwards. */
export function Tines({ lit, height = TINE, c, onPluck }: TinesProps) {
  return (
    <View style={[styles.tines, { height }]}>
      {KALIMBA_TINES.map((tine, i) => {
        const on = tine === lit;
        return (
          <Pressable
            key={tine}
            accessibilityRole="button"
            accessibilityLabel={`Tine ${spokenToken({ type: "note", value: tine })}`}
            accessibilityState={{ selected: on }}
            onPress={() => onPluck(tine)}
            style={({ pressed }) => [
              styles.tine,
              {
                height: height * tineHeight(i, 17),
                // The painted tines of a real kalimba, to find your place by.
                backgroundColor: on || pressed ? c.accent : GUIDE_TINES.has(tine) ? c.accentSoft : c.well,
              },
            ]}
          >
            {/* 17 share a phone's width. */}
            <Text maxFontSizeMultiplier={1.2} style={[styles.tineText, { color: on ? c.onAccent : c.text }]}>
              {tine}
            </Text>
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
    minHeight: 40,
    paddingHorizontal: 8,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  add: { minWidth: 28, paddingHorizontal: 0 },
  dashed: { borderWidth: 1, borderStyle: "dashed" },
  chipText: { fontFamily: FONTS.notes, fontSize: 17, fontWeight: "700" },
  tines: { flexDirection: "row", alignItems: "flex-start", gap: 2 },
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
