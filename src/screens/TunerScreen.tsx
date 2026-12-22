import { useKeepAwake } from "expo-keep-awake";
import { useEffect, useState } from "react";
import {
  AccessibilityInfo,
  AppState,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { AudioManager, AudioRecorder } from "react-native-audio-api";

import { detectPitch, nearestNote } from "../pitch";
import { tineFor } from "../songs";
import { FONTS, usePalette } from "../theme";

const IN_TUNE_CENTS = 5;

type Reading = ReturnType<typeof nearestNote> & { live: boolean };
type Problem = "denied" | { message: string };

// Shared by every visit to the screen, so a quick reopen starts only after the last visit has stopped.
let queue: Promise<void> = Promise.resolve();

function listen(
  onPitch: (freq: number | null) => void,
  onProblem: (problem: Problem | null) => void,
) {
  const recorder = new AudioRecorder();
  let wanted = false;
  let started = false;
  let asked = false;

  const start = async () => {
    // Ask once: Android reports the prompt itself as a trip to the background, which would ask again.
    const permission = asked
      ? await AudioManager.checkRecordingPermissions()
      : await AudioManager.requestRecordingPermissions();
    asked = true;
    onProblem(permission === "Granted" ? null : "denied");
    if (permission !== "Granted" || !wanted) return;

    started = true;
    AudioManager.setSystemOptions({
      ios: { category: "record", mode: "measurement", options: [] },
    });
    await AudioManager.setAudioSessionActivity(true);
    const ready = recorder.onAudioReady(
      { sampleRate: 16000, bufferLength: 2048, channelCount: 1 },
      ({ buffer }) =>
        onPitch(detectPitch(buffer.getChannelData(0), buffer.sampleRate)),
    );
    if (ready.status === "error") throw new Error(ready.message);
    const result = await recorder.start();
    if (result.status === "error") throw new Error(result.message);
  };

  const stop = async () => {
    started = false;
    recorder.clearOnAudioReady();
    await recorder.stop();
    await AudioManager.setAudioSessionActivity(false);
  };

  const setWanted = (on: boolean) => {
    wanted = on;
    queue = queue.then(async () => {
      try {
        // A call or alarm can silence a started recorder, so restart that too.
        if (started && !(wanted && recorder.isRecording())) await stop();
        if (wanted && !started) await start();
      } catch (e) {
        onProblem({ message: e instanceof Error ? e.message : String(e) });
        if (started) await stop().catch(() => {});
      }
    });
  };

  setWanted(true);
  const sub = AppState.addEventListener("change", (state) => {
    // "inactive" is skipped: the iOS permission prompt causes it.
    if (state === "active") setWanted(true);
    if (state === "background") setWanted(false);
  });
  return () => {
    sub.remove();
    setWanted(false);
  };
}

export default function TunerScreen() {
  useKeepAwake();
  const c = usePalette();
  const [reading, setReading] = useState<Reading | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let previous: number | null = null;
    return listen((freq) => {
      // Show a reading only once the next one hears a note too: a muted tine cuts its last reading short, which skews it.
      const settled = freq === null ? null : previous;
      previous = freq;
      // Keep the last note on screen, dimmed, once the tine fades.
      setReading((last) =>
        settled !== null
          ? { ...nearestNote(settled), live: true }
          : freq === null && last?.live
            ? { ...last, live: false }
            : last,
      );
    }, setProblem);
  }, [attempt]);

  const inTune = reading !== null && Math.abs(reading.cents) <= IN_TUNE_CENTS;
  const direction = !reading
    ? ""
    : inTune
      ? "In tune"
      : reading.cents > 0
        ? "sharp"
        : "flat";
  const tine = reading ? tineFor(reading.name, reading.octave) : undefined;
  const note = reading ? `${reading.name}${reading.octave}` : "";
  const spoken = reading?.live
    ? `${note.replace("♯", " sharp ")}, ${tine ? `tab ${tine[0]}${" dot".repeat(tine.length - 1)}, ` : ""}${inTune ? "in tune" : direction === "sharp" ? "too high, tap the tine down" : "too low, tap the tine up"}`
    : "";

  // Speaks only when the note or its state changes, not on every reading.
  useEffect(() => {
    if (spoken) AccessibilityInfo.announceForAccessibility(spoken);
  }, [spoken]);

  if (problem) {
    const denied = problem === "denied";
    return (
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
      >
        <Text style={[styles.problemTitle, { color: c.text }]}>
          {denied ? "Microphone is off" : "The tuner could not start"}
        </Text>
        <Text style={[styles.hint, { color: c.muted }]}>
          {denied
            ? "Allow microphone access in Settings so the tuner can hear your kalimba."
            : problem.message}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            if (denied) {
              Linking.openSettings();
            } else {
              setProblem(null);
              setAttempt((n) => n + 1);
            }
          }}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: c.accentSoft, opacity: pressed ? 0.65 : 1 },
          ]}
        >
          <Text style={[styles.buttonText, { color: c.accent }]}>
            {denied ? "Open Settings" : "Try again"}
          </Text>
        </Pressable>
      </ScrollView>
    );
  }

  const tone = inTune ? c.ok : c.accent;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
    >
      <View
        accessible
        accessibilityLabel={spoken || "Listening. Pluck one tine."}
        style={[styles.meter, { opacity: reading && !reading.live ? 0.45 : 1 }]}
      >
        <Text
          allowFontScaling={false}
          style={[styles.note, { color: reading ? c.text : c.subtle }]}
        >
          {reading ? reading.name : "–"}
          {reading && <Text style={styles.octave}>{reading.octave}</Text>}
        </Text>
        <Text
          style={[
            tine ? styles.tine : styles.noTine,
            { color: tine ? c.accent : c.muted },
          ]}
        >
          {tine ?? (reading ? "Not a standard C tine" : " ")}
        </Text>

        <View style={[styles.bar, { backgroundColor: c.well }]}>
          <View style={[styles.center, { backgroundColor: c.borderStrong }]} />
          {reading && (
            <View
              style={[
                styles.marker,
                { backgroundColor: tone, left: `${reading.cents + 50}%` },
              ]}
            />
          )}
        </View>
        <View style={styles.scale}>
          <Text style={[styles.scaleText, { color: c.muted }]}>Flat</Text>
          <Text style={[styles.scaleText, { color: c.muted }]}>Sharp</Text>
        </View>

        <Text style={[styles.state, { color: reading ? tone : c.muted }]}>
          {!reading
            ? "Listening…"
            : inTune
              ? direction
              : `${Math.abs(reading.cents)} cents ${direction}`}
        </Text>
      </View>
      <Text style={[styles.hint, { color: c.muted }]}>
        {!reading || inTune
          ? "Pluck one tine at a time, close to the phone."
          : direction === "sharp"
            ? "↓ Too high. Gently tap the top end of the tine down, towards you, to make it longer."
            : "↑ Too low. Gently tap the playing tip of the tine up, towards the bridge, to make it shorter."}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    padding: 24,
  },
  meter: {
    width: "100%",
    maxWidth: 420,
    alignItems: "center",
  },
  note: {
    fontFamily: FONTS.serif,
    fontSize: 112,
    lineHeight: 132,
    fontWeight: "700",
  },
  octave: {
    fontSize: 40,
  },
  // Same line height, so the meter does not jump between them.
  tine: {
    fontFamily: FONTS.mono,
    fontSize: 32,
    lineHeight: 40,
    fontWeight: "700",
  },
  noTine: {
    fontSize: 15,
    lineHeight: 40,
  },
  bar: {
    width: "100%",
    height: 16,
    borderRadius: 8,
    marginTop: 16,
  },
  center: {
    position: "absolute",
    left: "50%",
    top: -6,
    width: 2,
    height: 28,
    marginLeft: -1,
  },
  marker: {
    position: "absolute",
    top: -6,
    width: 8,
    height: 28,
    borderRadius: 4,
    marginLeft: -4,
  },
  scale: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 12,
  },
  scaleText: {
    fontSize: 13,
  },
  state: {
    fontSize: 22,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    marginTop: 8,
    textAlign: "center",
  },
  problemTitle: {
    fontFamily: FONTS.serif,
    fontSize: 22,
    fontWeight: "700",
    textAlign: "center",
  },
  hint: {
    fontSize: 15,
    lineHeight: 21,
    textAlign: "center",
    maxWidth: 420,
    // Room for two lines, so the meter does not jump when the advice changes.
    minHeight: 42,
  },
  button: {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: 24,
    borderRadius: 24,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: "700",
  },
});
