import { Text as NativeText, type TextProps } from "react-native";

import { FONTS } from "../theme";

/** Text in the app's font. A nested one needs its own `fontFamily` if its parent sets another. */
export const Text = ({ style, ...props }: TextProps) => (
  <NativeText {...props} style={[{ fontFamily: FONTS.text }, style]} />
);
