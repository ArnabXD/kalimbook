import { useKeepAwake } from "expo-keep-awake";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import {
  AccessibilityInfo,
  AppState,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { AudioManager, AudioRecorder } from "react-native-audio-api";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useLayout } from "../layout";
import { detectPitch, loudness, nearestNote, trackNote } from "../pitch";
import { type Kalimba, baseOf, isChromatic, pitchesOf, standardLongest } from "../songs";
import { useLibraryState } from "../storage";
import { FONTS, type Palette, usePalette } from "../theme";
import { Text } from "../components/Text";

const IN_TUNE_CENTS = 5;

// Further off than this, the sound is probably another tine.
const OTHER_TINE_CENTS = 300;
// On a chromatic kalimba, a tine this far off may belong to the next key.
const UNSURE_CENTS = 25;

// Every tine from low to high. A standard 17-key kalimba is offered the low ones of a 21-key too.
const tunerTines = (kalimba: Kalimba) =>
  [...pitchesOf(
    kalimba.keyCount === 17 && kalimba.longest === standardLongest(17)
      ? { ...kalimba, keyCount: 21, longest: standardLongest(21) }
      : kalimba,
  )]
    .sort(([a], [b]) => a - b)
    .map(([pitch, label]) => {
      const freq = 440 * 2 ** ((pitch + kalimba.tineOne - 9) / 12);
      const { name, octave } = nearestNote(freq);
      return { name, octave, freq, label };
    });

const sayNote = (name: string, octave: number) =>
  `${name.replace("♯", " sharp")} ${octave}`;

const sayTine = (label: string) => {
  const base = baseOf(label);
  const tine = base.includes("\u0323") ? `low ${base[0]}` : `${base[0]}${" dot".repeat(base.length - 1)}`;
  return base === label ? tine : `${tine} sharp`;
};

type Reading = { freq: number; live: boolean };
type Problem = "denied" | "failed";

// Shared by every visit to the screen, so a quick reopen starts only after the last visit has stopped.
let queue: Promise<void> = Promise.resolve();

function listen(
  tines: ReturnType<typeof tunerTines>,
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
        onPitch(detectPitch(samples, buffer.sampleRate, tines[0].freq, tines[tines.length - 1].freq), loudness(samples));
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
        console.warn("Tuner failed", e);
        onProblem("failed");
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

/** Separate from the screen so a reading, about 8 a second, does not redraw every tine. */
const TinePicker = memo(function TinePicker({
  c,
  tines,
  picked,
  onPick,
}: {
  c: Palette;
  tines: ReturnType<typeof tunerTines>;
  picked: string | null;
  onPick: (label: string | null) => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.picker,
        {
          borderTopColor: c.border,
          paddingBottom: Math.max(insets.bottom, 12),
        },
      ]}
    >
      <Text
        maxFontSizeMultiplier={1.5}
        style={[styles.pickerTitle, { color: c.muted }]}
      >
        Which tine are you tuning?
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[
          styles.chips,
          {
            paddingLeft: Math.max(insets.left, 24),
            paddingRight: Math.max(insets.right, 24),
          },
        ]}
      >
        {[null, ...tines].map((t) => {
          const label = t?.label ?? null;
          const on = label === picked;
          const color = on ? c.onAccent : c.text;
          return (
            <Pressable
              key={label ?? "any"}
              accessibilityRole="button"
              accessibilityLabel={
                t && label
                  ? `Tine ${sayTine(label)}, ${sayNote(t.name, t.octave)}`
                  : "Any tine"
              }
              accessibilityState={{ selected: on }}
              onPress={() => onPick(label)}
              style={({ pressed }) => [
                styles.chip,
                {
                  backgroundColor: on ? c.accent : c.card,
                  borderColor: on ? c.accent : c.border,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <Text
                maxFontSizeMultiplier={1.5}
                style={[styles.chipLabel, { color }]}
              >
                {label ?? "Any"}
              </Text>
              {t && (
                <Text
                  maxFontSizeMultiplier={1.5}
                  style={[styles.chipNote, { color }]}
                >
                  {t.name}
                  {t.octave}
                </Text>
              )}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
});

export default function TunerScreen() {
  useKeepAwake();
  const c = usePalette();
  const { wide, short, insets } = useLayout();
  const [reading, setReading] = useState<Reading | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [attempt, setAttempt] = useState(0);
  const { kalimba } = useLibraryState();
  const tines = useMemo(() => tunerTines(kalimba), [kalimba]);
  // The tine being tuned; null follows whatever note is nearest.
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    const track = trackNote();
    return listen(tines, (freq, level) => {
      const settled = track(freq, level);
      // Keep the last note on screen, marked as such, once the tine fades.
      setReading((last) =>
        settled !== null
          ? { freq: settled, live: true }
          : last?.live
            ? { ...last, live: false }
            : last,
      );
    }, setProblem);
  }, [attempt, tines]);

  const pick = useCallback((label: string | null) => {
    setPicked(label);
    setReading(null);
  }, []);

  const target = tines.find((t) => t.label === picked);
  const heard = reading ? nearestNote(reading.freq) : null;
  const shown = target ?? heard;
  const tine = shown && tines.find((t) => t.name === shown.name && t.octave === shown.octave)?.label;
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
  let tap = "";
  // The bar only means something against a tine the note could belong to.
  let comparable = false;
  if (heard && shown) {
    const below = tines.findLast((t) => t.freq < reading!.freq);
    const above = tines.find((t) => t.freq > reading!.freq);
    const unsure =
      !target && isChromatic(kalimba.keyCount) && Math.abs(cents) > UNSURE_CENTS && below && above;
    detail =
      cents === 0
        ? `Exactly ${shown.name}`
        : `${Math.abs(cents)} ${Math.abs(cents) === 1 ? "cent" : "cents"} ${cents > 0 ? "above" : "below"} ${shown.name}`;
    if (target && Math.abs(cents) > OTHER_TINE_CENTS) {
      verdict = `Heard ${heard.name}${heard.octave}`;
      detail = "";
      hint = `That is far from ${target.name}${target.octave}. Did you pluck another tine?`;
    } else if (!tine || unsure) {
      verdict = below && above ? "Between two tines" : "Not a kalimba note";
      hint =
        below && above
          ? `Between ${below.label} (${below.name}) and ${above.label} (${above.name}). Choose the tine you plucked below, unless a song asks for ${shown.name}.`
          : "This is outside your kalimba's range. Is it set up right under Settings → My kalimba?";
    } else if (Math.abs(cents) <= IN_TUNE_CENTS) {
      verdict = "In tune";
      hint = "Leave this tine as it is.";
      tone = c.ok;
      comparable = true;
    } else if (cents > 0) {
      verdict = "Too high";
      hint =
        "↓ Gently tap the top end of the tine down, towards you, to make it longer.";
      tone = c.accent;
      tap = ", tap the tine down";
      comparable = true;
    } else {
      verdict = "Too low";
      hint =
        "↑ Gently tap the playing tip of the tine up, towards the bridge, to make it shorter.";
      tone = c.accent;
      tap = ", tap the tine up";
      comparable = true;
    }
  }

  if (reading && !reading.live) {
    detail = detail ? `${detail} · last note` : "Last note";
  }

  const spokenNote = shown
    ? `${sayNote(shown.name, shown.octave)}${tine ? `, tab ${sayTine(tine)}` : ""}`
    : "No note yet";
  const spoken = reading?.live ? `${spokenNote}, ${verdict}${tap}` : "";

  // Speaks only when the note or its state changes, not on every reading.
  useEffect(() => {
    if (spoken) AccessibilityInfo.announceForAccessibility(spoken);
  }, [spoken]);

  if (problem) {
    const denied = problem === "denied";
    return (
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          styles.content,
          {
            paddingLeft: Math.max(insets.left, 24),
            paddingRight: Math.max(insets.right, 24),
          },
        ]}
      >
        <Text style={[styles.problemTitle, { color: c.text }]}>
          {denied ? "Microphone is off" : "The tuner could not start"}
        </Text>
        <Text style={[styles.hint, { color: c.muted }]}>
          {denied
            ? "Allow microphone access in Settings so the tuner can hear your kalimba."
            : "Another app may be using the microphone. Close it, then try again."}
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
    <View style={styles.screen}>
      <ScrollView
        style={styles.screen}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          styles.content,
          wide && styles.contentWide,
          {
            paddingLeft: Math.max(insets.left, 24),
            paddingRight: Math.max(insets.right, 24),
          },
        ]}
      >
        <View
          accessible
          accessibilityLabel={spokenNote}
          style={[styles.meter, wide && styles.column]}
        >
          <Text
            allowFontScaling={false}
            style={[
              styles.note,
              short && styles.noteShort,
              { color: reading?.live ? c.text : c.muted },
            ]}
          >
            {shown ? shown.name : "–"}
            {shown && (
              <Text style={short ? styles.octaveShort : styles.octave}>
                {shown.octave}
              </Text>
            )}
          </Text>
          <Text
            maxFontSizeMultiplier={1.3}
            style={[styles.tine, { color: c.accent }]}
          >
            {tine ?? " "}
          </Text>

          <View style={[styles.bar, { backgroundColor: c.well }]}>
            <View style={[styles.center, { backgroundColor: c.muted }]} />
            {comparable && (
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
            <Text
              maxFontSizeMultiplier={1.5}
              style={[styles.scaleText, { color: c.muted }]}
            >
              Too low
            </Text>
            <Text
              maxFontSizeMultiplier={1.5}
              style={[styles.scaleText, { color: c.muted }]}
            >
              Too high
            </Text>
          </View>
        </View>

        <View
          accessible
          accessibilityLabel={[verdict, detail, hint.replace(/^[↑↓] /, "")]
            .filter(Boolean)
            .join(". ")
            .replaceAll("♯", " sharp")}
          style={[styles.advice, wide && styles.column]}
        >
          <Text
            maxFontSizeMultiplier={2}
            style={[styles.state, { color: tone }]}
          >
            {verdict}
          </Text>
          <Text
            maxFontSizeMultiplier={2}
            style={[styles.detail, { color: c.muted }]}
          >
            {detail || " "}
          </Text>
          <Text style={[styles.hint, { color: c.text }]}>
            {hint.split(/([1-7](?:(?:°+|\u0323)♯?|♯))/).map((part, i) =>
              i % 2 ? (
                <Text key={i} style={styles.hintNote}>
                  {part}
                </Text>
              ) : (
                part
              ),
            )}
          </Text>
        </View>
      </ScrollView>
      <TinePicker c={c} tines={tines} picked={picked} onPick={pick} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    padding: 24,
  },
  contentWide: {
    flexDirection: "row",
    gap: 32,
    paddingVertical: 8,
    maxWidth: 840,
    width: "100%",
    alignSelf: "center",
  },
  column: {
    flex: 1,
  },
  meter: {
    width: "100%",
    maxWidth: 420,
    alignItems: "center",
  },
  note: {
    fontSize: 112,
    lineHeight: 132,
    fontWeight: "700",
  },
  noteShort: {
    fontSize: 64,
    lineHeight: 76,
  },
  octave: {
    fontSize: 40,
  },
  octaveShort: {
    fontSize: 24,
  },
  tine: {
    fontFamily: FONTS.notes,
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
    textAlign: "center",
  },
  advice: {
    width: "100%",
    maxWidth: 420,
    alignItems: "center",
  },
  detail: {
    fontSize: 15,
    fontVariant: ["tabular-nums"],
    marginTop: 2,
    marginBottom: 12,
    textAlign: "center",
  },
  picker: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    gap: 8,
  },
  pickerTitle: {
    fontSize: 13,
    textAlign: "center",
  },
  chips: {
    gap: 8,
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
    fontFamily: FONTS.notes,
    fontSize: 17,
    fontWeight: "700",
  },
  chipNote: {
    fontSize: 12,
  },
  problemTitle: {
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
  hintNote: {
    fontFamily: FONTS.notes,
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
