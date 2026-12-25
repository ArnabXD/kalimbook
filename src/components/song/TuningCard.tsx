import { useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";

import { tinesIn } from "../../editor";
import { type KeyCount, type lowerOf, parseTuning } from "../../songs";
import { FONTS, type Palette } from "../../theme";
import { KalimbaDiagram } from "../KalimbaDiagram";
import { Text } from "../Text";
import { useEditor, useReading } from "./context";

export function TuningCard({
  keyCount,
  lower,
  playLower,
  setPlayLower,
  c,
}: {
  keyCount: KeyCount;
  lower: ReturnType<typeof lowerOf>;
  playLower: boolean;
  setPlayLower: (change: (on: boolean) => boolean) => void;
  c: Palette;
}) {
  const { shown } = useReading();
  const tuningChanges = parseTuning(shown.tuning);
  const needsRetune = tuningChanges.length > 0;
  const [toggledFor, setToggledFor] = useState<string | null>(null);
  const defaultShowTines = shown.tuning.length > 0;
  const showTines = toggledFor === shown.id ? !defaultShowTines : defaultShowTines;
  // Only while shown, and as a string, so that the diagram is redrawn only for a tine new or gone.
  const usedList = useEditor((s) =>
    showTines ? [...new Set((s.draft?.lines ?? shown.lines).flatMap(tinesIn))].sort().join(" ") : "",
  );
  const used = new Set(usedList.split(" ").filter(Boolean));

  return (
    <View
      style={[
        styles.tuningCard,
        {
          backgroundColor: c.card,
          borderColor: needsRetune ? c.accent : c.border,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: showTines }}
        onPress={() => setToggledFor((prev) => (prev === shown.id ? null : shown.id))}
        style={styles.tuningHeader}
      >
        <View style={styles.tuningHeaderLeft}>
          <View
            style={[
              styles.tuningPill,
              {
                backgroundColor: needsRetune ? c.accentSoft : c.okSoft,
              },
            ]}
          >
            <View
              style={[
                styles.tuningDot,
                { backgroundColor: needsRetune ? c.accent : c.ok },
              ]}
            />
            <Text
              style={[
                styles.tuningPillText,
                { color: needsRetune ? c.accent : c.ok },
              ]}
            >
              {needsRetune
                ? `Retune ${tuningChanges.length} tine${tuningChanges.length > 1 ? "s" : ""}`
                : "Standard C tuning"}
            </Text>
          </View>

          {needsRetune && (
            <View style={styles.changeRow}>
              {tuningChanges.map((t) => (
                <View
                  key={t.raw}
                  style={[
                    styles.changeChip,
                    { backgroundColor: c.well, borderColor: c.border },
                  ]}
                >
                  <Text style={[styles.changeTine, { color: c.accent }]}>
                    {t.label}
                  </Text>
                  <Text style={[styles.changeNotes, { color: c.text }]}>
                    {t.from} → {t.to}
                  </Text>
                  <Text style={[styles.changeDir, { color: c.muted }]}>
                    {t.direction === "sharp" ? "↑" : "↓"}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>

        <Text style={[styles.expandLabel, { color: c.accent }]}>
          {showTines ? "Hide keys" : "Show keys"}
        </Text>
      </Pressable>

      {shown.skipped > 0 && (
        <View
          style={[
            styles.skipBanner,
            { backgroundColor: c.warnSoft, borderTopColor: c.border },
          ]}
        >
          <Text style={[styles.skipMark, { color: c.warn }]}>×</Text>
          <Text style={[styles.skipText, { color: c.warn }]}>
            {shown.skipped} unplayable note{shown.skipped > 1 ? "s" : ""} out
            of 17-key range. Skip or hum where marked.
          </Text>
        </View>
      )}

      {shown.octavesUnsure && (
        <View
          style={[
            styles.skipBanner,
            { backgroundColor: c.warnSoft, borderTopColor: c.border },
          ]}
        >
          <Text style={[styles.skipText, { color: c.warn }]}>
            Check octaves by ear. The source left out octave marks, so some
            notes may be an octave too high or low.
          </Text>
        </View>
      )}

      {lower && (
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel={
            lower.octave ? "Play an octave lower" : "Play in a lower key"
          }
          accessibilityState={{ checked: playLower }}
          onPress={() => setPlayLower((v) => !v)}
          style={({ pressed }) => [
            styles.lowerRow,
            { borderTopColor: c.border, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Text style={[styles.lowerHint, { color: c.muted }]}>
            {lower.octave
              ? "Same tune, one octave down"
              : "Same tune in a lower key"}
          </Text>
          <View
            style={[
              styles.lowerPill,
              { backgroundColor: playLower ? c.accent : c.accentSoft },
            ]}
          >
            <Text
              style={[
                styles.tuningPillText,
                { color: playLower ? c.onAccent : c.accent },
              ]}
            >
              Lower
            </Text>
          </View>
        </Pressable>
      )}

      {showTines && (
        <View style={styles.diagramWrap}>
          <KalimbaDiagram
            c={c}
            keyCount={keyCount}
            tuning={tuningChanges}
            used={used}
          />
          <Text style={[styles.diagramHint, { color: c.subtle }]}>
            {needsRetune
              ? "Highlighted copper tines need a half-step adjustment. Brighter silver tines are used in this song."
              : "Brighter tines are used in this song; dimmed tines stay unplucked."}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tuningCard: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  tuningHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    padding: 13,
    gap: 10,
  },
  tuningHeaderLeft: {
    flex: 1,
    gap: 8,
  },
  tuningPill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  tuningDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  tuningPillText: {
    fontSize: 13,
    fontWeight: "700",
  },
  changeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  changeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  changeTine: {
    fontFamily: FONTS.notes,
    fontSize: 13,
    fontWeight: "800",
  },
  changeNotes: {
    fontSize: 13,
    fontWeight: "600",
  },
  changeDir: {
    fontSize: 12,
    fontWeight: "800",
  },
  expandLabel: {
    fontSize: 13,
    fontWeight: "700",
    paddingVertical: 5,
    paddingHorizontal: 4,
  },
  skipBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  skipMark: {
    fontFamily: FONTS.notes,
    fontSize: 16,
    fontWeight: "800",
  },
  skipText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
  },
  lowerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    minHeight: Platform.OS === "android" ? 48 : 44,
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  lowerHint: {
    flex: 1,
    fontSize: 13,
  },
  lowerPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  diagramWrap: {
    paddingHorizontal: 12,
    paddingBottom: 12,
    gap: 8,
  },
  diagramHint: {
    fontSize: 12,
    lineHeight: 16,
    textAlign: "center",
  },
});
