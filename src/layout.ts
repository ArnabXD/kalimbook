import { Platform, useWindowDimensions } from "react-native";
import { useSafeAreaFrame, useSafeAreaInsets } from "react-native-safe-area-context";

/** The pane beside the main part of a wide screen. */
export const SIDE_PANE = { width: "42%", maxWidth: 400, flexGrow: 0 } as const;

// The side pane at its widest and a 640 column. A wider screen centers the two together.
const PANES_WIDTH = SIDE_PANE.maxWidth + 640;

// On an iPad with a sheet open the window size can stay one turn behind. On Android the frame comes a second late.
const useScreenSize = Platform.OS === "ios" ? useSafeAreaFrame : useWindowDimensions;

/** The one rule for every screen size: wider than tall puts a side pane beside the main part. */
export function useLayout() {
  const { width, height } = useScreenSize();
  const insets = useSafeAreaInsets();
  const wide = width > height;
  const spare = wide ? (width - PANES_WIDTH) / 2 : 0;
  return {
    wide,
    /** A phone on its side. A tablet has the height for full-size parts. */
    short: wide && height < 600,
    insets,
    /** For a screen's outermost view, so nothing inside it has to clear the notch. */
    root: {
      flex: 1,
      flexDirection: wide ? "row" : "column",
      paddingLeft: Math.max(insets.left, spare),
      paddingRight: Math.max(insets.right, spare),
    } as const,
  };
}
