import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** The pane beside the main part of a wide screen. */
export const SIDE_PANE = { width: "42%", maxWidth: 400, flexGrow: 0 } as const;

/** The one rule for every screen size: wider than tall puts a side pane beside the main part. */
export function useLayout() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = width > height;
  return {
    wide,
    /** A phone on its side. A tablet has the height for full-size parts. */
    short: wide && height < 600,
    insets,
    /** For a screen's outermost view, so nothing inside it has to clear the notch. */
    root: {
      flex: 1,
      flexDirection: wide ? "row" : "column",
      paddingLeft: insets.left,
      paddingRight: insets.right,
    } as const,
  };
}
