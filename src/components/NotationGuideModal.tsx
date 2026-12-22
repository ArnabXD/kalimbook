import { StyleSheet, Text, View } from "react-native";

import { useLibraryState } from "../storage";
import { FONTS, type Palette } from "../theme";
import { KalimbaDiagram } from "./KalimbaDiagram";
import { Sheet } from "./Sheet";

type Props = {
  visible: boolean;
  onClose: () => void;
  c: Palette;
};

type SymbolRow = { token: string; title: string; detail: string; tone?: "warn" | "accent" | "muted" };

const LOW_ROW: SymbolRow = {
  token: "4\u0323 – 7\u0323",
  title: "Low tines",
  detail: "A dot below means one octave down. Songs use them when you tap Lower.",
};

const SYMBOLS: SymbolRow[] = [
  {
    token: "1 – 7",
    title: "Lower octave tines",
    detail: "1 is middle C, with 2, 4, 6 to its left and 3, 5, 7 to its right.",
  },
  {
    token: "1° – 7°",
    title: "Middle & high octave",
    detail: "Each ° dot raises the pitch by one octave (2°° and 3°° are highest).",
  },
  {
    token: "…  ~",
    title: "Hold or slide",
    detail: "Let the previous tine ring out or glide gently into the next note.",
    tone: "muted",
  },
  {
    token: "|",
    title: "Phrase divider",
    detail: "Separates musical phrases, matching the lyrics directly above.",
    tone: "muted",
  },
  {
    token: "(x2)",
    title: "Repeat phrase",
    detail: "Play the preceding phrase or bracketed section that many times.",
    tone: "accent",
  },
  {
    token: "×",
    title: "Unplayable note",
    detail: "Falls outside a 17-key C kalimba even after retuning 1–2 tines. Skip or hum it.",
    tone: "warn",
  },
];

export function NotationGuideModal({ visible, onClose, c }: Props) {
  const { keyCount } = useLibraryState();
  return (
    <Sheet title="How to read tabs" visible={visible} onClose={onClose} c={c}>
      <Text style={[styles.lead, { color: c.muted }]}>
        Every song is mapped from Indian sargam notation onto a standard C
        kalimba, retuning at most two tines by a half step.
      </Text>

      <KalimbaDiagram c={c} keyCount={keyCount} />

      <Text style={[styles.sectionTitle, { color: c.text }]}>
        Symbol key
      </Text>

      <View
        style={[
          styles.card,
          { backgroundColor: c.card, borderColor: c.border },
        ]}
      >
        {(keyCount === 21 ? [LOW_ROW, ...SYMBOLS] : SYMBOLS).map((item, idx) => {
          const badgeBg =
            item.tone === "warn"
              ? c.warnSoft
              : item.tone === "accent"
                ? c.accentSoft
                : c.well;
          const badgeFg =
            item.tone === "warn"
              ? c.warn
              : item.tone === "accent"
                ? c.accent
                : c.text;
          return (
            <View
              key={item.token}
              style={[
                styles.row,
                idx > 0 && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: c.border,
                },
              ]}
            >
              <View style={[styles.tokenBox, { backgroundColor: badgeBg }]}>
                <Text style={[styles.tokenText, { color: badgeFg }]}>
                  {item.token}
                </Text>
              </View>
              <View style={styles.rowCopy}>
                <Text style={[styles.rowTitle, { color: c.text }]}>
                  {item.title}
                </Text>
                <Text style={[styles.rowDetail, { color: c.muted }]}>
                  {item.detail}
                </Text>
              </View>
            </View>
          );
        })}
      </View>

      <View
        style={[
          styles.tip,
          { backgroundColor: c.okSoft, borderColor: c.border },
        ]}
      >
        <Text style={[styles.tipTitle, { color: c.ok }]}>
          Hands-free tip
        </Text>
        <Text style={[styles.tipText, { color: c.text }]}>
          Inside any song, tap Auto-scroll in the bottom bar to gently glide
          through the tabs while both thumbs stay on the tines.
        </Text>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  lead: { fontSize: 15, lineHeight: 22 },
  sectionTitle: {
    fontFamily: FONTS.serif,
    fontSize: 19,
    fontWeight: "700",
    marginTop: 4,
  },
  card: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14,
  },
  tokenBox: {
    minWidth: 74,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  tokenText: {
    fontFamily: FONTS.mono,
    fontSize: 14,
    fontWeight: "700",
  },
  rowCopy: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 15, fontWeight: "700" },
  rowDetail: { fontSize: 13, lineHeight: 18 },
  tip: {
    padding: 14,
    borderRadius: 14,
    gap: 4,
  },
  tipTitle: {
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  tipText: { fontSize: 14, lineHeight: 20 },
});
