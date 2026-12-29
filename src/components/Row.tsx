import { Children, Fragment, type ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import { usePalette } from "../theme";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";

/** A card of rows with a line between them. */
export function RowGroup({ children }: { children: ReactNode }) {
  const c = usePalette();
  return (
    <View style={[styles.group, { backgroundColor: c.card, borderColor: c.border }]}>
      {Children.toArray(children).map((row, i) => (
        <Fragment key={i}>
          {i > 0 && <View style={[styles.rule, { backgroundColor: c.border }]} />}
          {row}
        </Fragment>
      ))}
    </View>
  );
}

export function Row({
  icon,
  title,
  detail,
  link = false,
  disabled = false,
  busy = false,
  onPress,
}: {
  icon: IconName;
  title: string;
  detail: string;
  /** Opens the browser. */
  link?: boolean;
  disabled?: boolean;
  /** Shows a spinner in place of the arrow. */
  busy?: boolean;
  onPress: () => void;
}) {
  const c = usePalette();
  return (
    <Pressable
      accessibilityRole={link ? "link" : "button"}
      accessibilityLabel={`${title}. ${detail}`}
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { opacity: !busy && (pressed || disabled) ? 0.6 : 1 },
      ]}
    >
      <Icon name={icon} size={22} color={c.accent} />
      <View style={styles.copy}>
        <Text style={[styles.title, { color: c.text }]}>{title}</Text>
        <Text style={[styles.detail, { color: c.muted }]}>{detail}</Text>
      </View>
      <View style={styles.end}>
        {busy ? (
          <ActivityIndicator size="small" color={c.accent} />
        ) : (
          <Icon
            name={link ? "arrow-up-right" : "chevron-right"}
            size={18}
            color={c.subtle}
          />
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 68,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  copy: { flex: 1 },
  end: { width: 18, alignItems: "center" },
  title: { fontSize: 16, fontWeight: "600" },
  detail: { fontSize: 14, lineHeight: 20 },
  // Starts under the row's text, past the icon.
  rule: { height: StyleSheet.hairlineWidth, marginLeft: 50 },
});
