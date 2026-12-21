import { Platform, useColorScheme } from "react-native";

const light = {
  bg: "#F7F2EA",
  card: "#FFFCF7",
  well: "#EDE5D8",
  surfaceMuted: "#F2ECE2",
  text: "#1F1914",
  muted: "#6E6256",
  subtle: "#776A5D",
  border: "#E2D7C7",
  borderStrong: "#D1C2AE",
  accent: "#9A4D12",
  accentPressed: "#7C3D0E",
  onAccent: "#FFFFFF",
  accentSoft: "#F4E3CE",
  ok: "#2B6A44",
  okSoft: "#E3F0E7",
  warn: "#B83B2A",
  warnSoft: "#FAE5E1",
  info: "#2E5E7E",
  infoSoft: "#E3EDF3",
  wood: "#5C3D28",
  woodDark: "#3E281A",
  woodBorder: "#7B563B",
  tineBase: "#D9CFC1",
  emblemTine: "#E4D8C8",
  tineUsed: "#B8AA97",
  tineGuide: "#6D543D",
  tineText: "#1F1914",
  shadow: "#2C1E12",
};

const dark: typeof light = {
  bg: "#120F0C",
  card: "#1C1713",
  well: "#26201A",
  surfaceMuted: "#211B16",
  text: "#F4EDE3",
  muted: "#A39688",
  subtle: "#8F8274",
  border: "#322A22",
  borderStrong: "#463B30",
  accent: "#E8A85E",
  accentPressed: "#D49348",
  onAccent: "#1B140E",
  accentSoft: "#332617",
  ok: "#6FC490",
  okSoft: "#182B20",
  warn: "#F08272",
  warnSoft: "#361E1A",
  info: "#7DB4D6",
  infoSoft: "#182732",
  wood: "#3B281B",
  woodDark: "#241810",
  woodBorder: "#593E2B",
  tineBase: "#3A322A",
  emblemTine: "#E4D8C8",
  tineUsed: "#6A5D4E",
  tineGuide: "#D2A774",
  tineText: "#F4EDE3",
  shadow: "#000000",
};

export type Palette = typeof light;

export const usePalette = (): Palette =>
  useColorScheme() === "dark" ? dark : light;

export const FONTS = {
  serif: Platform.select({
    ios: "Georgia",
    android: "serif",
    default: "Georgia, serif",
  }),
  mono: Platform.select({
    ios: "Menlo",
    android: "monospace",
    default: "monospace",
  }),
};

export const NOTE_SIZES = [15, 17, 19, 22, 26, 30] as const;
