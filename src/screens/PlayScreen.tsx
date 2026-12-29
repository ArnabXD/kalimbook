import type { StaticScreenProps } from "@react-navigation/native";
import { useKeepAwake } from "expo-keep-awake";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, StyleSheet, View, useWindowDimensions } from "react-native";
import { type AudioBuffer, AudioContext, AudioManager } from "react-native-audio-api";
import Animated, {
  Easing,
  ReduceMotion,
  cancelAnimation,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DockButton, DockLabel } from "../components/DockButton";
import { Icon } from "../components/Icon";
import { KalimbaDiagram, TINE_ROW } from "../components/KalimbaDiagram";
import { Text } from "../components/Text";
import { TICKS_PER_BEAT } from "../library";
import { lowerOf, parseTuning, timelineOf, tinesOf } from "../songs";
import { click, play, pluckOf } from "../sound";
import { getSong, useLibraryState } from "../storage";
import { FONTS, type Palette, usePalette } from "../theme";

const SPEEDS = [0.5, 0.75, 1];
const PX_PER_TICK = 3;
/** Sound is handed to the audio clock this far ahead, so a busy moment in JS is not heard. */
const AHEAD = 0.25;
/** Seconds the falling notes may be off from the sound. */
const MAX_DRIFT = 0.06;
/** Seconds the last note may ring before the song goes back to the start. */
const RING = 2;
/** Milliseconds without progress after which the sound counts as stopped, by a call for example. */
const STALLED = 2000;

type Timeline = NonNullable<ReturnType<typeof timelineOf>>;

/** Every note and bar line at its place in time. Drawn once: only the layer around it moves. */
const Score = memo(function Score({
  c,
  timeline,
  tines,
}: {
  c: Palette;
  timeline: Timeline;
  tines: readonly string[];
}) {
  const lines: { at: number; strong: boolean }[] = [];
  for (let bar = 0; bar < timeline.end; bar += timeline.cycleTicks) {
    let at = bar;
    for (const beats of timeline.timing.cycle) {
      lines.push({ at, strong: at === bar });
      at += beats * TICKS_PER_BEAT;
    }
  }
  return (
    <>
      {lines.map(({ at, strong }) => (
        <View
          key={at}
          style={[
            styles.barLine,
            {
              bottom: at * PX_PER_TICK,
              height: strong ? 2 : StyleSheet.hairlineWidth,
              backgroundColor: strong ? c.borderStrong : c.border,
            },
          ]}
        />
      ))}
      <View style={styles.lanes}>
        {tines.map((tine) => (
          <View key={tine} style={styles.lane}>
            {timeline.notes
              .filter((n) => n.tine === tine)
              .map((n) => (
                <View
                  key={n.at}
                  style={[
                    styles.note,
                    {
                      bottom: n.at * PX_PER_TICK,
                      height: Math.min(28, n.ticks * PX_PER_TICK - 2),
                      backgroundColor: c.accent,
                    },
                  ]}
                >
                  <Text allowFontScaling={false} style={[styles.noteText, { color: c.onAccent }]}>
                    {tine}
                  </Text>
                </View>
              ))}
          </View>
        ))}
      </View>
    </>
  );
});

export default function PlayScreen({
  route,
}: StaticScreenProps<{ id: string; lower: boolean }>) {
  useKeepAwake();
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const wide = width > height;
  const { keyCount } = useLibraryState();
  const { id, lower } = route.params;
  const song = useMemo(() => {
    const original = getSong(id);
    return (lower && original && lowerOf(original, keyCount)?.song) || original;
  }, [id, lower, keyCount]);
  const timeline = useMemo(() => song && timelineOf(song), [song]);
  const tuning = useMemo(() => parseTuning(song?.tuning ?? []), [song]);
  const tines = useMemo(() => tinesOf(keyCount), [keyCount]);

  // The count-in is one cycle long.
  const startTick = timeline ? timeline.timing.start - timeline.cycleTicks : 0;
  const [playing, setPlaying] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(SPEEDS.length - 1);
  const firstLyric = timeline?.notes[0].lyric;
  const [lyric, setLyric] = useState(firstLyric);
  const tick = useSharedValue(startTick);
  const position = useRef(startTick);
  const closing = useRef<Promise<unknown>>(undefined);

  const restart = useCallback(() => {
    setPlaying(false);
    setLyric(firstLyric);
    position.current = startTick;
    tick.set(startTick);
  }, [startTick, tick, firstLyric]);

  const [failed, setFailed] = useState(false);
  const fail = useCallback((e: unknown) => {
    console.warn("Play along failed", e);
    setPlaying(false);
    setFailed(true);
  }, []);

  const [sounds, setSounds] = useState<Map<string, AudioBuffer> | null>(null);
  useEffect(() => {
    // Pressing Play after a failure clears it, which tries again.
    if (failed) return;
    let left = false;
    const bends = new Map(tuning.map((t) => [t.label, t.direction === "sharp" ? 1 : -1]));
    const used = [...new Set(timeline?.notes.map((n) => n.tine))];
    Promise.all(used.map(async (t) => [t, await pluckOf(t, bends.get(t) ?? 0)] as const))
      .then((made) => !left && setSounds(new Map(made)))
      .catch((e) => !left && fail(e));
    return () => {
      left = true;
    };
  }, [timeline, tuning, failed, fail]);

  const speed = SPEEDS[speedIdx];
  useEffect(() => {
    if (!playing || !timeline || !sounds) return;
    const { timing, notes, cycleTicks, end } = timeline;
    const secPerTick = 60 / (timing.bpm * speed * TICKS_PER_BEAT);
    const from = position.current;
    // The tuner leaves iOS set to record.
    AudioManager.setSystemOptions({ ios: { category: "playback", mode: "default", options: [] } });
    AudioManager.setAudioSessionActivity(true).catch(() => {});
    // A new one each time: closing it also drops the notes already handed over.
    const ctx = new AudioContext();
    // It starts suspended, with its clock at 0.
    let closed = false;
    ctx.resume().catch((e) => !closed && fail(e));
    const timeOf = (t: number) => 0.2 + (t - from) * secPerTick;
    const waiting = notes.filter((n) => n.at >= from);
    let nextBeat = Math.ceil(from / TICKS_PER_BEAT) * TICKS_PER_BEAT;
    // Where the falling notes were at a moment of the phone's clock, once they move.
    let fall: { at: number; ms: number } | null = null;
    let latency = 0;
    let clock = { now: 0, ms: performance.now() };

    const timer = setInterval(() => {
      const now = ctx.currentTime;
      const ms = performance.now();
      if (now !== clock.now) clock = { now, ms };
      else if (ms - clock.ms > STALLED) setPlaying(false);
      // The audio clock starts late on some phones, and the notes must fall with it.
      if (now <= 0) return;
      // What is heard now left the audio clock a moment ago. The reported delay jumps about, so it is smoothed.
      latency = fall ? latency + (ctx.outputLatency - latency) * 0.08 : ctx.outputLatency;
      const at = from + (now - latency - 0.2) / secPerTick;
      position.current = Math.max(from, at);
      const shown = fall && fall.at + (ms - fall.ms) / 1000 / secPerTick;
      // A hiccup in the sound holds its clock back, so the notes are put right again.
      if (at < end && (shown === null || Math.abs(shown - at) * secPerTick > MAX_DRIFT)) {
        fall = { at, ms };
        tick.set(at);
        tick.set(
          withTiming(end, {
            duration: (end - at) * secPerTick * 1000,
            easing: Easing.linear,
            // The movement is the content: without it there is nothing to play along with.
            reduceMotion: ReduceMotion.Never,
          }),
        );
      }
      for (; nextBeat < timing.start && timeOf(nextBeat) < now + AHEAD; nextBeat += TICKS_PER_BEAT) {
        click(ctx, nextBeat % cycleTicks === 0, timeOf(nextBeat));
      }
      while (waiting.length > 0 && timeOf(waiting[0].at) < now + AHEAD) {
        const note = waiting.shift()!;
        play(ctx, sounds.get(note.tine)!, timeOf(note.at));
      }
      // Only a new line of lyrics renders the screen again.
      setLyric((notes.findLast((n) => n.at <= at) ?? notes[0]).lyric);
      if (at >= end + RING / secPerTick) restart();
    }, 50);

    return () => {
      clearInterval(timer);
      cancelAnimation(tick);
      closed = true;
      closing.current = ctx.close().catch(() => {});
    };
  }, [playing, speed, timeline, sounds, tick, restart, fail]);

  // After the effect above, so the last context is closing already.
  useEffect(
    () => () => {
      // Lets another app's music go on.
      closing.current?.then(() => AudioManager.setAudioSessionActivity(false)).catch(() => {});
    },
    [],
  );

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background") setPlaying(false);
    });
    return () => sub.remove();
  }, []);

  const plucks = useMemo(
    () =>
      (timeline?.notes ?? []).map((n) => ({
        from: n.at,
        // Off a little early, so the same tine twice in a row blinks.
        to: n.at + n.ticks * 0.85,
        index: tines.indexOf(n.tine),
      })),
    [timeline, tines],
  );
  const lit = useDerivedValue(() => {
    const t = tick.get();
    return plucks.find((p) => p.from <= t && t < p.to)?.index ?? -1;
  });
  const falling = useAnimatedStyle(() => ({ transform: [{ translateY: tick.get() * PX_PER_TICK }] }));

  if (!song || !timeline) {
    return (
      <View style={[styles.root, styles.missing, { backgroundColor: c.bg }]}>
        <Text style={{ color: c.text }}>This song has no timing to play along with.</Text>
      </View>
    );
  }

  const words = (
    <View>
      <Text numberOfLines={1} style={[styles.title, { color: c.text }]}>
        {song.title}
      </Text>
      <Text
        numberOfLines={2}
        accessibilityLiveRegion={failed ? "polite" : "none"}
        style={[styles.lyric, { color: failed ? c.warn : c.muted }]}
      >
        {failed ? "The sound could not start. Tap Play to try again." : (lyric ?? "")}
      </Text>
    </View>
  );

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: c.bg,
          flexDirection: wide ? "row" : "column",
          paddingLeft: Math.max(12, insets.left),
          paddingRight: Math.max(12, insets.right),
          paddingBottom: Math.max(12, insets.bottom),
        },
      ]}
    >
      {!wide && words}
      <View style={styles.root}>
        <View
          accessible
          accessibilityLabel="Notes falling onto the tines"
          style={[styles.stage, { borderBottomColor: c.accent }]}
        >
          <Animated.View style={[styles.score, { height: timeline.end * PX_PER_TICK }, falling]}>
            <Score c={c} timeline={timeline} tines={tines} />
          </Animated.View>
        </View>
        <KalimbaDiagram c={c} keyCount={keyCount} tuning={tuning} lit={lit} />
      </View>
      <View style={wide && styles.side}>
        {wide && words}
        <View style={styles.controls}>
          <DockButton hint="Start again" compact background={c.well} onPress={restart}>
            <Icon name="restart" size={20} color={c.text} />
          </DockButton>
          <DockButton
            hint={playing ? "Pause" : "Play"}
            background={c.accentSoft}
            onPress={() => {
              setFailed(false);
              setPlaying((v) => !v);
            }}
          >
            <Icon name={playing ? "pause" : "play"} filled size={20} color={c.accent} />
            <DockLabel color={c.accent}>{playing ? "Pause" : "Play"}</DockLabel>
          </DockButton>
          <DockButton
            hint={`Speed ${speed * 100}%. Tap to change.`}
            background={c.well}
            onPress={() => setSpeedIdx((i) => (i + 1) % SPEEDS.length)}
          >
            <Icon name="gauge" size={18} color={c.muted} />
            <DockLabel color={c.text}>{`${speed * 100}%`}</DockLabel>
          </DockButton>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  missing: { alignItems: "center", justifyContent: "center", padding: 24 },
  title: { fontSize: 20, fontWeight: "700", textAlign: "center" },
  // Always two lines high, so the notes do not jump when the lyric changes.
  lyric: { fontSize: 15, lineHeight: 20, minHeight: 40, textAlign: "center", marginTop: 4 },
  stage: { flex: 1, overflow: "hidden", borderBottomWidth: 3 },
  score: { position: "absolute", left: 0, right: 0, bottom: 0 },
  barLine: { position: "absolute", left: 0, right: 0 },
  lanes: { ...StyleSheet.absoluteFill, flexDirection: "row", ...TINE_ROW },
  lane: { flex: 1 },
  note: {
    position: "absolute",
    left: 0,
    right: 0,
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "flex-end",
    overflow: "hidden",
  },
  noteText: { fontSize: 10, lineHeight: 15, fontFamily: FONTS.notes, fontWeight: "800" },
  side: { width: 220, paddingLeft: 12, justifyContent: "center" },
  controls: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8, paddingTop: 12 },
});
