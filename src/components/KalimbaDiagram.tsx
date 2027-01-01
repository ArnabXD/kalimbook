import { memo } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { type SharedValue, useAnimatedStyle } from "react-native-reanimated";

import { noteName, saySigns } from "../pitch";
import {
  GUIDE_TINES,
  type Kalimba,
  type TuningChange,
  isChromatic,
  tineHeight,
  semitone,
  tinesOf,
  usesFlats,
} from "../songs";
import { FONTS, type Palette } from "../theme";
import { Text } from "./Text";

type Props = {
  c: Palette;
  kalimba: Kalimba;
  tuning?: TuningChange[];
  used?: Set<string>;
  compact?: boolean;
  /** Shorter tines, for a screen that is not tall. */
  short?: boolean;
  /** The same height for every kalimba, where the choice can change. */
  steady?: boolean;
  /** Index of the tine to light up, or -1. Changes without a React render. */
  lit?: SharedValue<number>;
};

/** Where the tines start and how far apart they are, for lanes that must end on them. */
export const TINE_ROW = { paddingHorizontal: 10, gap: 2 };

/** Tines on the left are for the left thumb. The two thumbs have their own color. */
export const thumbColor = (c: Palette, index: number, count: number) =>
  index < Math.floor(count / 2) ? c.accent : c.info;

function LitTine({ c, color, label, index, lit }: {
  c: Palette;
  color: string;
  label: string;
  index: number;
  lit: SharedValue<number>;
}) {
  const shown = useAnimatedStyle(() => ({ opacity: lit.get() === index ? 1 : 0 }));
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.tine, styles.litTine, { backgroundColor: color }, shown]}
    >
      <Text allowFontScaling={false} style={[styles.tineNum, { color: c.onAccent, fontWeight: "800" }]}>
        {label}
      </Text>
    </Animated.View>
  );
}

/**
 * Physical kalimba tine bridge diagram drawn with pure View geometry. A chromatic one has a
 * second row of shorter tines over the main ones, which `lit` counts after them.
 * Highlights retuned tines in accent copper/amber and marks tines used in a song.
 */
export const KalimbaDiagram = memo(function KalimbaDiagram({
  c,
  kalimba,
  tuning = [],
  used,
  compact = false,
  short = false,
  steady = false,
  lit,
}: Props) {
  const { keyCount, longest, tineOne } = kalimba;
  const flats = usesFlats(tineOne);
  const tuningByLabel = new Map(tuning.map((t) => [t.label, t]));
  const maxHeight = compact ? 52 : short ? 64 : 96;
  const minHeight = compact ? 22 : short ? 34 : 44;
  // iOS masks a view whose corners differ, and redraws it too slowly for smooth notes. So all
  // four are round, and the row hides the top ones.
  const corner = compact ? 3 : 6;
  const tines = tinesOf(kalimba);
  const chromatic = isChromatic(keyCount);
  const upperRow = compact ? 8 : 24;
  const extra = chromatic ? upperRow : 0;
  const below = compact ? 10 : 36;

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={
        tuning.length
          ? `${keyCount}-key ${chromatic ? "chromatic " : ""}kalimba diagram. Retune ${tuning.map((t) => `${t.label} from ${saySigns(t.from)} to ${saySigns(t.to)}`).join(", ")}.`
          : `${keyCount}-key ${chromatic ? "chromatic" : "standard"} kalimba diagram. Tine 1 is ${saySigns(noteName(tineOne, flats))}.`
      }
      style={[
        styles.board,
        {
          backgroundColor: c.wood,
          borderColor: c.woodBorder,
          paddingTop: compact ? 8 : 10,
          paddingBottom: compact ? 8 : 14,
          paddingHorizontal: compact ? 8 : TINE_ROW.paddingHorizontal,
          borderRadius: compact ? 12 : 16,
        },
      ]}
    >
      {/* Top wooden bridge bar & saddle */}
      <View style={[styles.bridgeBar, { backgroundColor: c.woodDark }]} />

      {/* Metallic tines radiating longest-in-center */}
      <View
        style={[
          styles.tinesRow,
          { height: maxHeight + (steady ? upperRow : extra) + (compact ? 4 : 18) },
        ]}
      >
        {tines.map((label, idx) => {
          const change = tuningByLabel.get(label);
          const showTuningFill = change && !lit;
          const ink = showTuningFill ? c.onAccent : c.tineText;
          const isUsed = used ? used.has(label) : true;
          const isGuide = tines.length === 17 && longest === "1" && GUIDE_TINES.has(label);
          const h =
            extra +
            Math.round(minHeight + (maxHeight - minHeight) * tineHeight(idx, tines.length));
          const sharp = `${label}♯`;
          const sharpUsed = used ? used.has(sharp) : true;

          const bg = showTuningFill
            ? c.accent
            : isUsed
              ? c.tineUsed
              : c.tineBase;

          const opacity = change ? 1 : used && !isUsed ? 0.42 : 1;

          return (
            <View key={label} style={styles.tineSlot}>
              <View
                style={[
                  styles.tine,
                  {
                    height: h + corner,
                    marginTop: -corner,
                    paddingTop: corner,
                    backgroundColor: bg,
                    opacity,
                    borderRadius: corner,
                  },
                ]}
              >
                {isGuide && !change && !compact && (
                  <View
                    style={[
                      styles.guideInlay,
                      { backgroundColor: c.tineGuide },
                    ]}
                  />
                )}
                {change && !compact && (
                  <Text
                    style={[styles.changeArrow, { color: ink }]}
                    allowFontScaling={false}
                  >
                    {change.direction === "sharp" ? "↑" : "↓"}
                  </Text>
                )}
                {!compact && (
                  <Text
                    allowFontScaling={false}
                    style={[
                      styles.tineNum,
                      {
                        color: ink,
                        fontWeight: change ? "800" : isUsed ? "700" : "500",
                      },
                    ]}
                  >
                    {label}
                  </Text>
                )}
                {lit && (
                  <LitTine c={c} color={thumbColor(c, idx, tines.length)} label={label} index={idx} lit={lit} />
                )}
              </View>

              {chromatic && (
                // Wood around it, to stand apart from the tine under it.
                <View style={[styles.upper, { top: -corner, height: h - below + corner, backgroundColor: c.wood }]}>
                  <View
                    style={[
                      styles.tine,
                      {
                        flex: 1,
                        paddingTop: corner,
                        borderRadius: corner,
                        backgroundColor: sharpUsed ? c.tineUsed : c.tineBase,
                        opacity: sharpUsed ? 1 : 0.42,
                      },
                    ]}
                  >
                    {!compact && (
                      // No number: a column is too narrow for two.
                      <Text
                        allowFontScaling={false}
                        style={[styles.tineNum, { color: c.tineText, fontWeight: sharpUsed ? "700" : "500" }]}
                      >
                        ♯
                      </Text>
                    )}
                    {lit && (
                      <LitTine
                        c={c}
                        color={thumbColor(c, idx, tines.length)}
                        label="♯"
                        index={idx + tines.length}
                        lit={lit}
                      />
                    )}
                  </View>
                </View>
              )}

              {!compact && (
                <Text
                  allowFontScaling={false}
                  style={[
                    styles.tineLetter,
                    {
                      color: change ? c.woodAccent : "#CBB8A3",
                      fontWeight: change ? "800" : "500",
                    },
                  ]}
                >
                  {change ? change.to : noteName(semitone(label) + tineOne, flats)}
                </Text>
              )}
            </View>
          );
        })}
      </View>

      {/* Soundhole silhouette */}
      {!compact && (
        <View
          style={[
            styles.soundhole,
            {
              backgroundColor: c.woodDark,
              borderColor: c.woodBorder,
            },
          ]}
        />
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  board: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    alignItems: "center",
  },
  bridgeBar: {
    width: "100%",
    height: 6,
    borderRadius: 3,
    marginBottom: 2,
    opacity: 0.75,
  },
  tinesRow: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: TINE_ROW.gap,
    overflow: "hidden",
  },
  tineSlot: {
    flex: 1,
    alignItems: "center",
  },
  tine: {
    width: "100%",
    alignItems: "center",
    justifyContent: "flex-end",
    paddingBottom: 3,
    gap: 1,
  },
  upper: {
    position: "absolute",
    left: 0,
    right: 0,
    paddingHorizontal: 1,
    paddingBottom: 2,
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
  },
  litTine: {
    ...StyleSheet.absoluteFill,
    borderRadius: 6,
  },
  guideInlay: {
    width: "55%",
    height: 2,
    borderRadius: 1,
    marginBottom: "auto",
    marginTop: 6,
    opacity: 0.65,
  },
  changeArrow: {
    fontSize: 9,
    lineHeight: 10,
    fontWeight: "800",
  },
  tineNum: {
    fontSize: 12,
    fontFamily: FONTS.notes,
    lineHeight: 18,
  },
  tineLetter: {
    marginTop: 4,
    fontSize: 11,
  },
  soundhole: {
    position: "absolute",
    bottom: -24,
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    opacity: 0.45,
    zIndex: -1,
  },
});
