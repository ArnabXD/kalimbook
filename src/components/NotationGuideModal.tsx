import { StyleSheet, View } from "react-native";

import { isChromatic, tinesOf } from "../songs";
import { useLibraryState } from "../storage";
import { FONTS, type Palette } from "../theme";
import { KalimbaDiagram } from "./KalimbaDiagram";
import { Sheet } from "./Sheet";
import { Text } from "./Text";

type Props = {
  visible: boolean;
  onClose: () => void;
  c: Palette;
};

type SymbolRow = { token: string; title: string; detail: string; tone?: "warn" | "accent" | "muted" };

// The token starts from the lowest tine of the kalimba: low 3 on some, low 4 on most.
const lowRow = (lowest = "4\u0323"): SymbolRow => ({
  token: `${lowest} – 7\u0323`,
  title: "Low tines",
  detail: "A dot below means one octave down. Mostly 21 and 42-key kalimbas have these.",
});

const SYMBOLS: SymbolRow[] = [
  {
    token: "1 – 7",
    title: "Lower octave tines",
    detail: "No dot. The picture above shows where each one is on your kalimba.",
  },
  {
    token: "1° – 7°",
    title: "Middle & high octave",
    detail: "A dot above means one octave up, and two dots mean two octaves up.",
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

const SHARP_ROW: SymbolRow = {
  token: "4♯",
  title: "Upper row",
  detail: "The key in the upper row, above the number.",
};

export function NotationGuideModal({ visible, onClose, c }: Props) {
  const { kalimba } = useLibraryState();
  const { keyCount } = kalimba;
  const low = lowRow(tinesOf(kalimba).filter((t) => t.endsWith("\u0323")).sort()[0]);
  return (
    <Sheet title="How to read tabs" visible={visible} onClose={onClose} c={c}>
      <Text style={[styles.lead, { color: c.muted }]}>
        Songs are written for a standard C kalimba. In another key, follow the same numbers.{" "}
        {isChromatic(keyCount)
          ? "Your upper row plays most notes that others retune for."
          : "Some need a few tines retuned first."}
      </Text>

      <KalimbaDiagram c={c} kalimba={kalimba} />

      <Text style={[styles.sectionTitle, { color: c.text }]}>
        Symbol key
      </Text>

      <View
        style={[
          styles.card,
          { backgroundColor: c.card, borderColor: c.border },
        ]}
      >
        {[...(isChromatic(keyCount) ? [SHARP_ROW] : []), low, ...SYMBOLS].map((item, idx) => {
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
    fontFamily: FONTS.notes,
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
