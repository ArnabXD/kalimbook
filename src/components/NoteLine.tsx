import { StyleSheet, Text } from "react-native";

import { noteRuns, spokenLine } from "../songs";
import { FONTS, type Palette } from "../theme";

type Props = {
  text: string;
  size: number;
  c: Palette;
};

/**
 * Renders a converted kalimba tab line with clear visual hierarchy:
 * playable digits pop in high-contrast ink, bar dividers and holds recede,
 * repeats get an accent tint, and unplayable `×` notes stand out clearly.
 */
export function NoteLine({ text, size, c }: Props) {
  const tokens = noteRuns(text);
  const lineHeight = Math.round(size * 1.55);

  return (
    <Text
      accessibilityLabel={spokenLine(text)}
      style={[
        styles.base,
        {
          fontSize: size,
          lineHeight,
          // Songs often write a phrase as one run ("3°1°°7°6°"), which blurs together when set tight.
          letterSpacing: size * 0.22,
          color: c.text,
        },
      ]}
    >
      {tokens.map((tok, i) => {
        switch (tok.type) {
          case "skip":
            return (
              <Text
                key={i}
                style={[
                  styles.skip,
                  {
                    color: c.warn,
                    backgroundColor: c.warnSoft,
                  },
                ]}
              >
                {` ${tok.value} `}
              </Text>
            );
          case "repeat":
            return (
              <Text
                key={i}
                style={[
                  styles.repeat,
                  {
                    color: c.accent,
                    backgroundColor: c.accentSoft,
                    fontSize: Math.max(12, Math.round(size * 0.78)),
                  },
                ]}
              >
                {` ${tok.value} `}
              </Text>
            );
          case "bar":
            return (
              <Text key={i} style={[styles.bar, { color: c.borderStrong }]}>
                {tok.value}
              </Text>
            );
          case "hold":
            return (
              <Text key={i} style={[styles.hold, { color: c.subtle }]}>
                {tok.value}
              </Text>
            );
          case "note":
            return (
              <Text key={i} style={[styles.note, { color: c.text }]}>
                {tok.value}
              </Text>
            );
          default:
            return (
              <Text key={i} style={{ color: c.muted }}>
                {tok.value}
              </Text>
            );
        }
      })}
    </Text>
  );
}

const styles = StyleSheet.create({
  base: {
    fontFamily: FONTS.notes,
  },
  note: {
    fontWeight: "700",
  },
  bar: {
    fontWeight: "400",
  },
  hold: {
    fontWeight: "400",
  },
  skip: {
    fontWeight: "800",
  },
  repeat: {
    letterSpacing: 0,
    fontWeight: "700",
  },
});
