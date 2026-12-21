import { StyleSheet, Text, View } from "react-native";

import {
  GUIDE_TINES,
  KALIMBA_TINES,
  type TuningChange,
  tineHeight,
  tineLetter,
} from "../songs";
import { FONTS, type Palette } from "../theme";

type Props = {
  c: Palette;
  tuning?: TuningChange[];
  used?: Set<string>;
  compact?: boolean;
};

/**
 * Physical 17-key C kalimba tine bridge diagram drawn with pure View geometry.
 * Highlights retuned tines in accent copper/amber and marks tines used in a song.
 */
export function KalimbaDiagram({
  c,
  tuning = [],
  used,
  compact = false,
}: Props) {
  const tuningByLabel = new Map(tuning.map((t) => [t.label, t]));
  const maxHeight = compact ? 52 : 96;
  const minHeight = compact ? 22 : 44;

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={
        tuning.length
          ? `17-key kalimba diagram. Retune ${tuning.map((t) => `${t.label} from ${t.from} to ${t.to}`).join(", ")}.`
          : "17-key standard C kalimba diagram."
      }
      style={[
        styles.board,
        {
          backgroundColor: c.wood,
          borderColor: c.woodBorder,
          paddingTop: compact ? 8 : 10,
          paddingBottom: compact ? 8 : 14,
          paddingHorizontal: compact ? 8 : 10,
          borderRadius: compact ? 12 : 16,
        },
      ]}
    >
      {/* Top wooden bridge bar & saddle */}
      <View style={[styles.bridgeBar, { backgroundColor: c.woodDark }]} />

      {/* 17 metallic tines radiating longest-in-center */}
      <View
        style={[
          styles.tinesRow,
          { height: maxHeight + (compact ? 4 : 18) },
        ]}
      >
        {KALIMBA_TINES.map((label, idx) => {
          const change = tuningByLabel.get(label);
          const isUsed = used ? used.has(label) : true;
          const isGuide = GUIDE_TINES.has(label);
          const h = Math.round(
            minHeight + (maxHeight - minHeight) * tineHeight(idx),
          );

          const bg = change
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
                    height: h,
                    backgroundColor: bg,
                    opacity,
                    borderBottomLeftRadius: compact ? 3 : 6,
                    borderBottomRightRadius: compact ? 3 : 6,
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
                    style={[styles.changeArrow, { color: c.onAccent }]}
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
                        color: change ? c.onAccent : c.tineText,
                        fontWeight: change ? "800" : isUsed ? "700" : "500",
                      },
                    ]}
                  >
                    {label}
                  </Text>
                )}
              </View>

              {!compact && (
                <Text
                  allowFontScaling={false}
                  style={[
                    styles.tineLetter,
                    {
                      color: change ? c.accent : "#CBB8A3",
                      fontWeight: change ? "800" : "500",
                    },
                  ]}
                >
                  {change ? change.to : tineLetter(label)}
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
}

/** Tiny decorative kalimba emblem used in the Home masthead. */
export function KalimbaEmblem({ c }: { c: Palette }) {
  const bars = [14, 19, 24, 29, 24, 19, 14];
  return (
    <View
      accessible={false}
      style={[
        styles.emblem,
        { backgroundColor: c.wood, borderColor: c.woodBorder },
      ]}
    >
      <View style={[styles.emblemBridge, { backgroundColor: c.woodDark }]} />
      <View style={styles.emblemRow}>
        {bars.map((h, i) => (
          <View
            key={i}
            style={[
              styles.emblemTine,
              {
                height: h,
                backgroundColor: i === 3 ? c.accent : c.emblemTine,
              },
            ]}
          />
        ))}
      </View>
    </View>
  );
}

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
    gap: 2,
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
    fontSize: 7.5,
    fontFamily: FONTS.mono,
    lineHeight: 9,
  },
  tineLetter: {
    marginTop: 4,
    fontSize: 8.5,
    fontFamily: FONTS.mono,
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
  emblem: {
    width: 48,
    height: 44,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 6,
    paddingTop: 6,
    alignItems: "center",
  },
  emblemBridge: {
    width: "100%",
    height: 3,
    borderRadius: 1.5,
    marginBottom: 1.5,
  },
  emblemRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 2,
  },
  emblemTine: {
    flex: 1,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
});
