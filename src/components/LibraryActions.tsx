/** What the Song libraries page and a library's own page share. */
import { useState, useSyncExternalStore } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";

import { usePalette } from "../theme";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";

export const songCount = (n: number) => `${n} song${n === 1 ? "" : "s"}`;

/** Asks before something that loses songs. Tapping outside the dialog on Android is Cancel. */
export const confirm = (title: string, message: string, yes: string) =>
  new Promise<boolean>((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
        { text: yes, style: "destructive", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });

/** What to say under the thing that was changed. */
export type Notice = { at: string; text: string; failed?: boolean };

// One for both pages, so an update cannot bring back a library that is being removed.
let running: string | null = null;
const listeners = new Set<() => void>();
function setRunning(doing: string | null) {
  running = doing;
  listeners.forEach((fn) => fn());
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Runs one change to the libraries at a time, and says how it went. */
export function useTasks() {
  const busy = useSyncExternalStore(subscribe, () => running);
  const [notice, setNotice] = useState<Notice | null>(null);

  const say = (next: Notice) => {
    setNotice(next);
    // Said here for both platforms: a live region is Android only, and can miss text that appears
    // along with it. Queued, so iOS does not drop it while a dialog or picker is closing.
    AccessibilityInfo.announceForAccessibilityWithOptions(next.text, { queue: true });
  };

  /** `at` is where an error shows. `doing` is what `busy` is meanwhile. */
  const run = async (at: string, task: () => Promise<void>, doing = at) => {
    if (running) return;
    setRunning(doing);
    setNotice(null);
    try {
      await task();
    } catch (e) {
      say({ at, text: e instanceof Error ? e.message : String(e), failed: true });
    } finally {
      setRunning(null);
    }
  };

  return { busy, notice, setNotice, say, run };
}

export function NoticeText({ notice }: { notice: Notice }) {
  const c = usePalette();
  return (
    <Text style={[styles.hint, { color: notice.failed ? c.warn : c.muted }]}>
      {notice.text}
    </Text>
  );
}

/** An icon over a word. Tiles share a row, or go two by two when the text is large. */
export function ActionTile({
  icon,
  title,
  warn = false,
  disabled,
  working,
  onPress,
}: {
  icon: IconName;
  title: string;
  warn?: boolean;
  disabled: boolean;
  /** Shown with a spinner while this one runs. */
  working?: string | false;
  onPress: () => void;
}) {
  const c = usePalette();
  const { fontScale } = useWindowDimensions();
  const color = warn ? c.warn : c.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={working || title}
      accessibilityState={{ disabled, busy: !!working }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        {
          backgroundColor: c.card,
          borderColor: c.border,
          flexBasis: fontScale > 1.2 ? "40%" : 0,
          opacity: !working && (pressed || disabled) ? 0.6 : 1,
        },
      ]}
    >
      <View style={styles.tileIcon}>
        {working ? (
          <ActivityIndicator size="small" color={color} />
        ) : (
          <Icon name={icon} size={20} color={color} />
        )}
      </View>
      <Text style={[styles.tileText, { color: warn ? c.warn : c.text }]}>
        {working || title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: 14, lineHeight: 20 },
  tile: {
    flexGrow: 1,
    minHeight: 68,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tileIcon: { height: 20, justifyContent: "center" },
  tileText: { fontSize: 13, fontWeight: "600" },
});
