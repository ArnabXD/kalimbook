import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { KalimbaDiagram } from "../components/KalimbaDiagram";
import { Hint, SectionTitle, usePageStyle } from "../components/Page";
import { RowGroup } from "../components/Row";
import { Text } from "../components/Text";
import { noteName, sayNote } from "../pitch";
import { type KeyCount, LONGEST, TINE_ONES, sayTine, standardLongest } from "../songs";
import { setKalimba, useLibraryState } from "../storage";
import { FONTS, usePalette } from "../theme";

const CHOICES: { keys: KeyCount; name: string; detail: string }[] = [
  { keys: 17, name: "17 keys", detail: "The most common. Some songs need retuning." },
  { keys: 21, name: "21 keys", detail: "Four extra low notes. Some songs need retuning." },
  {
    keys: 34,
    name: "34 keys, chromatic",
    detail: "17 keys plus a second row with the sharps. Little or no retuning.",
  },
  {
    keys: 42,
    name: "42 keys, chromatic",
    detail: "21 keys plus a second row with the sharps. Little or no retuning.",
  },
];

// Both names of a black key, so the owner of a B♭ kalimba finds it under A♯/B♭.
const namesOf = (steps: number) => [...new Set([noteName(steps), noteName(steps, true)])];

function Choices<T extends string | number>({ label, options, chosen, show, say, onChoose, notes }: {
  label: string;
  options: readonly T[];
  chosen: T;
  show: (option: T) => string;
  /** For a screen reader. */
  say: (option: T) => string;
  onChoose: (option: T) => void;
  /** The options are tab numbers. */
  notes?: boolean;
}) {
  const c = usePalette();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.choices}>
      {options.map((option) => {
        const checked = option === chosen;
        return (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityLabel={say(option)}
            accessibilityState={{ checked }}
            onPress={() => onChoose(option)}
            style={({ pressed }) => [
              styles.choice,
              {
                backgroundColor: checked ? c.accent : c.card,
                borderColor: checked ? c.accent : c.border,
                opacity: pressed ? 0.6 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.name,
                notes && { fontFamily: FONTS.notes },
                { color: checked ? c.onAccent : c.text },
              ]}
            >
              {show(option)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function KalimbaScreen() {
  const c = usePalette();
  const page = usePageStyle();
  const { kalimba } = useLibraryState();
  const { keyCount, longest, tineOne } = kalimba;
  const setKeyCount = (to: KeyCount) => {
    // 17 and 34 keys have the same lower row, and so do 21 and 42: a longest tine set for one stays.
    const sameRow = standardLongest(to) === standardLongest(keyCount);
    setKalimba({ ...kalimba, keyCount: to, longest: sameRow ? longest : standardLongest(to) });
  };
  return (
    <ScrollView
      style={{ backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[page, styles.content]}
      stickyHeaderIndices={[0]}
    >
      {/* Stays in view, to show what a tap below changes. */}
      <View style={[styles.pinned, { backgroundColor: c.bg }]}>
        <KalimbaDiagram c={c} kalimba={kalimba} steady />
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel="My kalimba">
        <RowGroup>
          {CHOICES.map(({ keys, name, detail }) => {
            const checked = keys === keyCount;
            return (
              <Pressable
                key={keys}
                accessibilityRole="radio"
                accessibilityLabel={`${name}. ${detail}`}
                accessibilityState={{ checked }}
                onPress={() => setKeyCount(keys)}
                style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}
              >
                <View style={[styles.radio, { borderColor: checked ? c.accent : c.subtle }]}>
                  {checked && <View style={[styles.dot, { backgroundColor: c.accent }]} />}
                </View>
                <View style={styles.copy}>
                  <Text style={[styles.name, { color: c.text }]}>{name}</Text>
                  <Text style={[styles.detail, { color: c.muted }]}>{detail}</Text>
                </View>
              </Pressable>
            );
          })}
        </RowGroup>
      </View>
      <SectionTitle>Longest tine</SectionTitle>
      <Hint>
        The number on the longest tine in the lower row. If the picture above differs from your kalimba, change this.
      </Hint>
      <Choices
        label="Longest tine"
        options={LONGEST}
        chosen={longest}
        show={(tine) => tine}
        say={sayTine}
        onChoose={(tine) => setKalimba({ ...kalimba, longest: tine })}
        notes
      />
      <SectionTitle>Tine 1 plays</SectionTitle>
      <Hint>
        C4 on most kalimbas. Not sure? Pluck the tine marked 1 in the tuner, and choose the note it shows.
      </Hint>
      <Choices
        label="Tine 1 plays"
        options={TINE_ONES}
        chosen={tineOne}
        show={(steps) => `${namesOf(steps).join("/")}${steps < 0 ? 3 : 4}`}
        say={(steps) => sayNote(namesOf(steps).join(" or "), steps < 0 ? 3 : 4)}
        onChoose={(steps) => setKalimba({ ...kalimba, tineOne: steps })}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // The top space is the pinned diagram's, so nothing scrolls through above it.
  content: { gap: 16, paddingTop: 0 },
  pinned: { paddingTop: 12, paddingBottom: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 68,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: { width: 12, height: 12, borderRadius: 6 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choice: {
    minWidth: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  copy: { flex: 1 },
  name: { fontSize: 16, fontWeight: "600" },
  detail: { fontSize: 14, lineHeight: 20 },
});
