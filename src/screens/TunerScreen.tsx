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

import { detectPitch, loudness, nearestNote, trackNote } from "../pitch";
import { tineFor } from "../songs";
import { FONTS, usePalette } from "../theme";

const IN_TUNE_CENTS = 5;

// Further off than this, the sound is probably another tine.
const OTHER_TINE_CENTS = 300;

// Every tine from low to high, F3 to E6.
const TINES = Array.from({ length: 36 }, (_, i) => {
  const freq = 440 * 2 ** ((i + 53 - 69) / 12);
  const { name, octave } = nearestNote(freq);
  return { name, octave, freq, label: tineFor(name, octave) };
}).filter((t) => t.label !== undefined);

const sayTine = (label: string) =>
  label.includes("\u0323")
    ? `low ${label[0]}`
    : `${label[0]}${" dot".repeat(label.length - 1)}`;

type Reading = { freq: number; live: boolean };
type Problem = "denied" | { message: string };

// Shared by every visit to the screen, so a quick reopen starts only after the last visit has stopped.
let queue: Promise<void> = Promise.resolve();

function listen(
  onPitch: (freq: number | null, level: number) => void,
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
      ({ buffer }) => {
        const samples = buffer.getChannelData(0);
        onPitch(detectPitch(samples, buffer.sampleRate), loudness(samples));
      },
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
  // The tine being tuned; null follows whatever note is nearest.
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    const track = trackNote();
    return listen((freq, level) => {
      const settled = track(freq, level);
      // Keep the last note on screen, dimmed, once the tine fades.
      setReading((last) =>
        settled !== null
          ? { freq: settled, live: true }
          : last?.live
            ? { ...last, live: false }
            : last,
      );
    }, setProblem);
  }, [attempt]);

  const target = TINES.find((t) => t.label === picked);
  const heard = reading ? nearestNote(reading.freq) : null;
  const shown = target ?? heard;
  const tine = shown ? tineFor(shown.name, shown.octave) : undefined;
  const cents =
    reading && target
      ? Math.round(1200 * Math.log2(reading.freq / target.freq))
      : (heard?.cents ?? 0);

  let verdict = target ? "Pluck this tine" : "Listening…";
  let detail = "";
  let hint = target
    ? "Hold the phone close and let the tine ring."
    : "Pluck one tine, or choose the one you are tuning below.";
  let tone = c.muted;
  if (heard && shown) {
    detail =
      cents === 0
        ? `Exactly ${shown.name}`
        : `${Math.abs(cents)} cents ${cents > 0 ? "above" : "below"} ${shown.name}`;
    if (target && Math.abs(cents) > OTHER_TINE_CENTS) {
      verdict = `Heard ${heard.name}${heard.octave}`;
      detail = "";
      hint = `That is far from ${target.name}${target.octave}. Did you pluck another tine?`;
    } else if (!tine) {
      const below = TINES.findLast((t) => t.freq < reading!.freq);
      const above = TINES.find((t) => t.freq > reading!.freq);
      verdict = below && above ? "Between two tines" : "Not a kalimba note";
      hint =
        below && above
          ? `Between ${below.label} (${below.name}) and ${above.label} (${above.name}). Choose the tine you plucked below, unless a song asks for ${shown.name}.`
          : "This is outside the range of a C kalimba.";
    } else if (Math.abs(cents) <= IN_TUNE_CENTS) {
      verdict = "In tune";
      hint = "Leave this tine as it is.";
      tone = c.ok;
    } else if (cents > 0) {
      verdict = "Too high";
      hint =
        "↓ Gently tap the top end of the tine down, towards you, to make it longer.";
      tone = c.accent;
    } else {
      verdict = "Too low";
      hint =
        "↑ Gently tap the playing tip of the tine up, towards the bridge, to make it shorter.";
      tone = c.accent;
    }
  }

  const spoken =
    shown && reading?.live
      ? `${shown.name.replace("♯", " sharp")} ${shown.octave}${tine ? `, tab ${sayTine(tine)}` : ""}, ${verdict}`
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

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
    >
      <View
        accessible
        accessibilityLabel={spoken || verdict}
        style={[styles.meter, { opacity: reading && !reading.live ? 0.45 : 1 }]}
      >
        <Text
          allowFontScaling={false}
          style={[styles.note, { color: shown ? c.text : c.subtle }]}
        >
          {shown ? shown.name : "–"}
          {shown && <Text style={styles.octave}>{shown.octave}</Text>}
        </Text>
        <Text style={[styles.tine, { color: c.accent }]}>{tine ?? " "}</Text>

        <View style={[styles.bar, { backgroundColor: c.well }]}>
          <View style={[styles.center, { backgroundColor: c.borderStrong }]} />
          {reading && (
            <View
              style={[
                styles.marker,
                {
                  backgroundColor: tone,
                  // The bar spans a semitone either way.
                  left: `${50 + Math.max(-100, Math.min(100, cents)) / 2}%`,
                },
              ]}
            />
          )}
        </View>
        <View style={styles.scale}>
          <Text style={[styles.scaleText, { color: c.muted }]}>Too low</Text>
          <Text style={[styles.scaleText, { color: c.muted }]}>Too high</Text>
        </View>

        <Text style={[styles.state, { color: tone }]}>{verdict}</Text>
        <Text style={[styles.detail, { color: c.muted }]}>{detail || " "}</Text>
      </View>
      <Text style={[styles.hint, { color: c.text }]}>{hint}</Text>

      <View style={styles.picker}>
        <Text style={[styles.pickerTitle, { color: c.muted }]}>
          Which tine are you tuning?
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
        >
          {[null, ...TINES].map((t) => {
            const label = t?.label ?? null;
            const on = label === picked;
            const color = on ? c.onAccent : c.text;
            return (
              <Pressable
                key={label ?? "any"}
                accessibilityRole="button"
                accessibilityLabel={
                  t && label
                    ? `Tine ${sayTine(label)}, ${t.name} ${t.octave}`
                    : "Any tine"
                }
                accessibilityState={{ selected: on }}
                onPress={() => {
                  setPicked(label);
                  setReading(null);
                }}
                style={({ pressed }) => [
                  styles.chip,
                  {
                    backgroundColor: on ? c.accent : c.card,
                    borderColor: on ? c.accent : c.border,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Text style={[styles.chipLabel, { color }]}>
                  {label ?? "Any"}
                </Text>
                {t && (
                  <Text style={[styles.chipNote, { color }]}>
                    {t.name}
                    {t.octave}
                  </Text>
                )}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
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
  tine: {
    fontFamily: FONTS.mono,
    fontSize: 32,
    lineHeight: 40,
    fontWeight: "700",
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
    marginTop: 8,
    textAlign: "center",
  },
  detail: {
    fontSize: 15,
    fontVariant: ["tabular-nums"],
    marginTop: 2,
    textAlign: "center",
  },
  picker: {
    // Chips scroll edge to edge, past the padding of the content.
    alignSelf: "stretch",
    marginHorizontal: -24,
    marginTop: 16,
    gap: 10,
  },
  pickerTitle: {
    fontSize: 13,
    textAlign: "center",
  },
  chips: {
    gap: 8,
    paddingHorizontal: 24,
  },
  chip: {
    minWidth: 52,
    minHeight: 56,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipLabel: {
    fontFamily: FONTS.mono,
    fontSize: 17,
    fontWeight: "700",
  },
  chipNote: {
    fontSize: 12,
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
    // Room for three lines, so the screen does not jump when the advice changes.
    minHeight: 63,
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
