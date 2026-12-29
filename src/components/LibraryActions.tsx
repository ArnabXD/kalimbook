/** What the Song libraries page and a library's own page share. */
import { useState, useSyncExternalStore } from "react";
import { AccessibilityInfo, Alert } from "react-native";

import { usePalette } from "../theme";
import { Hint } from "./Page";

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
type Notice = { at: string; text: string; failed?: boolean };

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
  return <Hint style={notice.failed && { color: c.warn }}>{notice.text}</Hint>;
}
