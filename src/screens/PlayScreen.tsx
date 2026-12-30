import { type StaticScreenProps, useNavigation } from "@react-navigation/native";
import { useKeepAwake } from "expo-keep-awake";
import { memo, startTransition, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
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
import { KalimbaDiagram, TINE_ROW, thumbColor } from "../components/KalimbaDiagram";
import { Slider } from "../components/Slider";
import { Text } from "../components/Text";
import { TICKS_PER_BEAT } from "../library";
import {
  type KeyCount,
  baseOf,
  countInOf,
  isChromatic,
  lineAt,
  lowerOf,
  parseTuning,
  songFor,
  timelineOf,
  tineCount,
  tinesOf,
} from "../songs";
import { click, play, pluckOf } from "../sound";
import { SPEED_STEP, clampSpeed, placeOf, scaleOf, speedAt, ticksPerSecond } from "../speed";
import { getSong, useLibraryState } from "../storage";
import { FONTS, type Palette, usePalette } from "../theme";

/** The tallest a note is drawn. A longer one has a tail. */
const NOTE = 28;
/** Wider than a tine, so its number can be read from a music stand. Each note ends before the next, so they never overlap. */
const NOTE_WIDTH = 26;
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
  keyCount,
  scale,
}: {
  c: Palette;
  timeline: Timeline;
  keyCount: KeyCount;
  scale: number;
}) {
  const { notes, skips, end, timing, cycleTicks } = timeline;
  const tines = tinesOf(keyCount);
  const lines: { at: number; strong: boolean }[] = [];
  for (let bar = 0; bar < end; bar += cycleTicks) {
    let at = bar;
    for (const beats of timing.cycle) {
      lines.push({ at, strong: at === bar });
      at += beats * TICKS_PER_BEAT;
    }
  }
  const byTine = new Map<string, typeof notes>(tines.map((t) => [t, []]));
  // A 17-key kalimba lacks the low tines of a 21-key one.
  const missing = [...skips];
  for (const n of notes) {
    // A sharp falls in the lane of the tine below it.
    const lane = byTine.get(isChromatic(keyCount) ? baseOf(n.tine) : n.tine);
    if (lane) lane.push(n);
    else missing.push(n.at);
  }
  return (
    <>
      {lines.map(({ at, strong }) => (
        <View
          key={at}
          style={[
            styles.barLine,
            { bottom: at * scale, backgroundColor: strong ? c.subtle : c.borderStrong },
          ]}
        />
      ))}
      {missing.map((at) => (
        <Text
          key={at}
          allowFontScaling={false}
          style={[styles.skip, { bottom: at * scale, color: c.warn }]}
        >
          ×
        </Text>
      ))}
      <View style={styles.lanes}>
        {tines.map((tine, lane) => (
          <View key={tine} style={styles.lane}>
            {byTine.get(tine)!.map((n) => {
              const color = thumbColor(c, lane, tines.length);
              // Hollow, so a sharp is told apart without its colour.
              const sharp = n.tine !== tine;
              const length = n.ticks * scale * 0.9;
              const height = Math.min(NOTE, length);
              // A number and its ♯ fit the outlined note at 14.
              const digit = Math.min(sharp ? 14 : 16, Math.floor(height / 1.5));
              return (
                <View key={n.at} style={[styles.place, { bottom: n.at * scale }]}>
                  {length > NOTE && (
                    <View style={[styles.tail, { height: length, backgroundColor: color }]} />
                  )}
                  <View
                    style={[
                      styles.note,
                      { height, backgroundColor: color },
                      sharp && [styles.sharpNote, { backgroundColor: c.bg, borderColor: color }],
                    ]}
                  >
                    {digit >= 8 && (
                      <Text
                        allowFontScaling={false}
                        numberOfLines={1}
                        style={[
                          styles.noteText,
                          { color: sharp ? c.text : c.onAccent, fontSize: digit, lineHeight: digit * 1.5 },
                        ]}
                      >
                        {n.tine}
                      </Text>
                    )}
                  </View>
                </View>
              );
            })}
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
    const chosen = (lower && original && lowerOf(original, keyCount)?.song) || original;
    return chosen && songFor(chosen, keyCount);
  }, [id, lower, keyCount]);
  const timeline = useMemo(() => song && timelineOf(song), [song]);
  const tuning = useMemo(() => parseTuning(song?.tuning ?? []), [song]);
  const navigation = useNavigation();
  useLayoutEffect(() => navigation.setOptions({ title: song?.title }), [navigation, song]);

  const [playing, setPlaying] = useState(false);
  // In percent. The sound starts anew at each speed, so it waits for the finger to lift.
  const [speed, setSpeed] = useState(100);
  const [shownSpeed, setShownSpeed] = useState(100);
  const changeSpeed = (to: number) => {
    setShownSpeed(to);
    setSpeed(to);
  };
  const first = timeline?.timing.start ?? 0;
  const last = timeline?.end ?? 1;
  const [line, setLine] = useState(0);
  /** The line the sound starts from. A new object starts the sound again from `position`. */
  const [start, setStart] = useState({ line: 0 });
  /** The tick of that line. Before it is the count-in. */
  const begin = timeline?.lines[start.line].at ?? 0;
  const [looping, setLooping] = useState(false);
  const [ended, setEnded] = useState(false);
  /** The number of the beat in its cycle, while counting in. */
  const [count, setCount] = useState<number | null>(null);
  /** Where the finger holds the progress slider, and the line there. */
  const held = useSharedValue<number | null>(null);
  const [heldLine, setHeldLine] = useState<number | null>(null);
  const position = useRef(timeline ? countInOf(timeline.lines, 0, timeline.cycleTicks) : 0);
  // At rest the first notes wait on the line. Playing goes back to the count-in.
  const tick = useSharedValue(first);
  const closing = useRef<Promise<unknown>>(undefined);

  const jump = useCallback(
    (to: number) => {
      if (!timeline) return;
      position.current = countInOf(timeline.lines, to, timeline.cycleTicks);
      tick.set(timeline.lines[to].at);
      setStart({ line: to });
      setLine(to);
      setCount(null);
      setEnded(false);
    },
    [timeline, tick],
  );

  const [melody, setMelody] = useState(true);
  const [clicks, setClicks] = useState(false);
  // Read while playing, so turning one on or off does not start the sound again.
  const heard = useRef({ melody, clicks });
  useEffect(() => {
    heard.current = { melody, clicks };
  }, [melody, clicks]);

  const [stage, setStage] = useState(0);
  const scale = timeline
    ? scaleOf(stage, ticksPerSecond(timeline.timing.bpm, speed))
    : 1;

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
    const bends = new Map(tuning.map((t) => [t.label, t.semitones]));
    const used = [...new Set(timeline?.notes.map((n) => n.tine))];
    Promise.all(used.map(async (t) => [t, await pluckOf(t, bends.get(t) ?? 0)] as const))
      .then((made) => !left && setSounds(new Map(made)))
      .catch((e) => !left && fail(e));
    return () => {
      left = true;
    };
  }, [timeline, tuning, failed, fail]);

  useEffect(() => {
    if (!playing || !timeline || !sounds) return;
    const { timing, notes, lines, cycleTicks, end } = timeline;
    const beatsInCycle = cycleTicks / TICKS_PER_BEAT;
    const secPerTick = 1 / ticksPerSecond(timing.bpm, speed);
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
    const stop = looping ? lines[start.line].end : end;
    const waiting = notes.filter((n) => n.at >= Math.max(from, begin) && n.at < stop);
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
      for (; nextBeat < stop && timeOf(nextBeat) < now + AHEAD; nextBeat += TICKS_PER_BEAT) {
        if (nextBeat < begin || heard.current.clicks) {
          click(ctx, nextBeat % cycleTicks === 0, timeOf(nextBeat));
        }
      }
      while (waiting.length > 0 && timeOf(waiting[0].at) < now + AHEAD) {
        const note = waiting.shift()!;
        if (heard.current.melody) play(ctx, sounds.get(note.tine)!, timeOf(note.at));
      }
      // Only a new line, or a beat of the count-in, renders the screen again.
      setLine(lineAt(lines, Math.max(at, begin)));
      const beat = Math.floor(at / TICKS_PER_BEAT) % beatsInCycle;
      setCount(at < begin ? ((beat + beatsInCycle) % beatsInCycle) + 1 : null);
      if (looping && at >= stop) {
        clearInterval(timer);
        jump(start.line);
      } else if (at >= end + RING / secPerTick) {
        clearInterval(timer);
        jump(0);
        setPlaying(false);
        setEnded(true);
      }
    }, 50);

    return () => {
      clearInterval(timer);
      cancelAnimation(tick);
      closed = true;
      closing.current = ctx.close().catch(() => {});
    };
  }, [playing, speed, timeline, sounds, tick, begin, looping, start, jump, fail]);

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

  const plucks = useMemo(() => {
    const tines = tinesOf(keyCount);
    return (timeline?.notes ?? []).map((n) => {
      const base = isChromatic(keyCount) ? baseOf(n.tine) : n.tine;
      const index = tines.indexOf(base);
      return {
        from: n.at,
        // Off a little early, so the same tine twice in a row blinks.
        to: n.at + n.ticks * 0.85,
        // The diagram counts the upper row after the main one.
        index: base === n.tine || index < 0 ? index : index + tines.length,
      };
    });
  }, [timeline, keyCount]);
  const lit = useDerivedValue(() => {
    const t = tick.get();
    return plucks.find((p) => p.from >= begin && p.from <= t && t < p.to)?.index ?? -1;
  });
  const falling = useAnimatedStyle(() => ({ transform: [{ translateY: tick.get() * scale }] }));
  const progress = useDerivedValue(
    // Rounded, so the thumb is only drawn again when it moves about a pixel.
    () =>
      held.get() ??
      Math.round(1000 * Math.min(1, Math.max(0, (tick.get() - first) / (last - first)))) / 1000,
  );
  const speedPlace = placeOf(shownSpeed);
  const speedThumb = useDerivedValue(() => speedPlace);

  if (!song || !timeline) {
    return (
      <View style={[styles.root, styles.missing, { backgroundColor: c.bg }]}>
        <Text style={{ color: c.text }}>This song has no timing to play along with.</Text>
      </View>
    );
  }

  const { lines } = timeline;
  const placeLine = (place: number) => lineAt(lines, first + place * (last - first));
  const shownLine = heldLine ?? line;
  const seek = (to: number) => {
    // Before letting go of the thumb, so it does not flash at the old place.
    jump(to);
    held.set(null);
    setHeldLine(null);
  };
  const message = failed
    ? "The sound could not start. Tap Play to try again."
    : playing
      ? !sounds && "Getting the sound ready…"
      : ended
        ? "That was the whole song. Tap Play to go again."
        : tuning.length > 0 &&
          line === 0 &&
          `Tune ${tineCount(tuning.length)} first, to the copper letters below.`;

  const words = (
    <View style={styles.words}>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        style={[styles.lyric, { color: c.text }]}
      >
        {lines[shownLine].lyric ?? ""}
      </Text>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        style={[styles.lyric, { color: c.muted }]}
      >
        {lines[shownLine + 1]?.lyric ?? ""}
      </Text>
    </View>
  );
  const toggle = (on: boolean) => ({
    compact: true,
    selected: on,
    background: on ? c.accentSoft : c.well,
  });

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
          onLayout={(e) => {
            const { height } = e.nativeEvent.layout;
            // iOS first lays this out without the header. A transition drops that drawing for the next.
            startTransition(() => setStage(height));
          }}
          style={[styles.stage, { borderBottomColor: c.accent }]}
        >
          <View accessible accessibilityLabel="Notes falling onto the tines" style={StyleSheet.absoluteFill}>
            {stage > 0 && (
              <Animated.View style={[styles.score, { height: timeline.end * scale }, falling]}>
                <Score c={c} timeline={timeline} keyCount={keyCount} scale={scale} />
                {/* Notes before the line it starts from are not played. */}
                {begin > first && (
                  <View style={[styles.cover, { height: begin * scale - 1, backgroundColor: c.bg }]} />
                )}
              </Animated.View>
            )}
          </View>
          {count !== null && (
            <Text allowFontScaling={false} style={[styles.count, { color: c.text }]}>
              {count}
            </Text>
          )}
          <View pointerEvents="none" accessibilityLiveRegion="polite" style={styles.messageRow}>
            {message && (
              <Text
                style={[
                  styles.message,
                  { backgroundColor: failed ? c.warnSoft : c.accentSoft, color: failed ? c.warn : c.text },
                ]}
              >
                {message}
              </Text>
            )}
          </View>
        </View>
        <KalimbaDiagram c={c} keyCount={keyCount} tuning={tuning} lit={lit} short={wide} />
      </View>
      <View style={wide && styles.side}>
        {wide && words}
        <View style={styles.sliderRow}>
          <Slider
            c={c}
            label="Place in the song"
            value={`Line ${shownLine + 1} of ${lines.length}`}
            place={progress}
            onChange={(place) => {
              held.set(place);
              setHeldLine(placeLine(place));
            }}
            onDone={(place) => seek(placeLine(place))}
            onCancel={() => {
              held.set(null);
              setHeldLine(null);
            }}
            onStep={(by) => seek(Math.min(lines.length - 1, Math.max(0, line + by)))}
          />
        </View>
        <View style={styles.controls}>
          <DockButton hint="Start again" compact background={c.well} onPress={() => seek(0)}>
            <Icon name="restart" size={20} color={c.text} />
          </DockButton>
          <DockButton
            hint="Repeat this line"
            {...toggle(looping)}
            onPress={() => {
              if (!looping) setStart({ line });
              setLooping(!looping);
            }}
          >
            <Icon name="repeat" size={20} color={looping ? c.accent : c.muted} />
          </DockButton>
          <DockButton
            hint={playing ? "Pause" : "Play"}
            compact
            background={c.accent}
            onPress={() => {
              setFailed(false);
              setEnded(false);
              setPlaying((v) => !v);
            }}
          >
            <Icon name={playing ? "pause" : "play"} filled size={22} color={c.onAccent} />
          </DockButton>
          <DockButton hint="Melody" {...toggle(melody)} onPress={() => setMelody((v) => !v)}>
            <Icon name={melody ? "volume" : "volume-off"} size={20} color={melody ? c.accent : c.muted} />
          </DockButton>
          <DockButton hint="Click on every beat" {...toggle(clicks)} onPress={() => setClicks((v) => !v)}>
            <Icon name="metronome" size={20} color={clicks ? c.accent : c.muted} />
          </DockButton>
        </View>
        <View style={styles.sliderRow}>
          <Slider
            c={c}
            label="Speed"
            value={`${shownSpeed}%`}
            place={speedThumb}
            middle
            onChange={(place) => setShownSpeed(speedAt(place))}
            onDone={(place) => changeSpeed(speedAt(place))}
            onCancel={() => setShownSpeed(speed)}
            onStep={(by) => changeSpeed(clampSpeed(speed + by * SPEED_STEP))}
          />
          <DockButton
            hint={shownSpeed === 100 ? "Speed 100%" : `Speed ${shownSpeed}%. Tap for 100%.`}
            compact
            background={shownSpeed === 100 ? undefined : c.well}
            onPress={() => changeSpeed(100)}
          >
            <Icon name={shownSpeed === 100 ? "gauge" : "restart"} size={16} color={c.muted} />
            <DockLabel color={c.text}>{`${shownSpeed}%`}</DockLabel>
          </DockButton>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  missing: { alignItems: "center", justifyContent: "center", padding: 24 },
  // Always two lines high, so the notes do not jump when the lyric changes.
  words: { height: 46 },
  lyric: { fontSize: 16, lineHeight: 22, height: 23, textAlign: "center" },
  stage: { flex: 1, overflow: "hidden", borderBottomWidth: 3 },
  score: { position: "absolute", left: 0, right: 0, bottom: 0 },
  cover: { position: "absolute", left: 0, right: 0, bottom: 0, opacity: 0.75 },
  barLine: { position: "absolute", left: 0, right: 0, height: 1 },
  skip: { position: "absolute", left: 0, right: 0, textAlign: "center", fontSize: 20, lineHeight: 24 },
  lanes: { ...StyleSheet.absoluteFill, flexDirection: "row", ...TINE_ROW },
  lane: { flex: 1 },
  place: { position: "absolute", left: -20, right: -20, paddingHorizontal: 20, alignItems: "center" },
  note: {
    width: NOTE_WIDTH,
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "flex-end",
  },
  sharpNote: { borderWidth: 2.5, borderTopLeftRadius: 13, borderTopRightRadius: 13 },
  tail: { position: "absolute", bottom: 0, width: 4, borderRadius: 2, opacity: 0.4 },
  noteText: { fontFamily: FONTS.notes, fontWeight: "800" },
  count: {
    position: "absolute",
    left: 0,
    right: 0,
    top: "50%",
    marginTop: -44,
    textAlign: "center",
    fontSize: 72,
    lineHeight: 88,
    fontWeight: "700",
  },
  messageRow: { position: "absolute", top: 8, left: 0, right: 0, alignItems: "center" },
  message: { fontSize: 14, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, overflow: "hidden", textAlign: "center" },
  side: { width: 324, paddingLeft: 12, justifyContent: "center" },
  sliderRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  controls: { flexDirection: "row", justifyContent: "center", gap: 8 },
});
