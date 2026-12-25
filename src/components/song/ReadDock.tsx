import { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { type FrameInfo, scrollTo, useFrameCallback, useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import type { Editor } from "../../editor";
import type { Volumes } from "../../playback";
import type { Palette } from "../../theme";
import { Icon } from "../Icon";
import { Slider } from "../Slider";
import { Text } from "../Text";
import { useEditor, useReading, useScreen } from "./context";
import { DockButton, DockLabel, dockColors, dockStyles } from "./DockButton";
import { START, VOLUMES, setTuneAt, tuneAt, useTuneAt } from "./player";

export const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

const SCROLL_SPEEDS = [
  { label: "Slow", pxPerSec: 18 },
  { label: "Medium", pxPerSec: 30 },
  { label: "Fast", pxPerSec: 48 },
] as const;

/** Plays the song from `from` seconds. */
export function usePlayFrom() {
  const { player, source } = useScreen();
  const { plucks } = useReading();
  return (from: number) =>
    void player.play(source, plucks, from, {}, () => {
      player.pause();
      setTuneAt(START);
    });
}

/** For a song with timings: play, where it is, and the volumes. */
export function TuneDock({ c }: { c: Palette }) {
  const { editor, player, source } = useScreen();
  const { plucks } = useReading();
  const playFrom = usePlayFrom();
  const playing = useEditor((s) => s.playing);
  const mixOpen = useEditor((s) => s.mix);
  const hasRecording = source.hasRecording;

  return (
    <View style={[dockStyles.dock, styles.tuneDock, dockColors(c)]}>
      <Mixer
        open={mixOpen}
        withSong={hasRecording}
        c={c}
        onChange={player.setVolumes}
      />
      <View style={dockStyles.tuneRow}>
        <DockButton
          label={playing === "loading" ? "Loading" : playing === "yes" ? "Pause the tune" : "Play the tune"}
          background={c.accentSoft}
          compact
          onPress={() =>
            playing === "no" ? playFrom(tuneAt.time) : player.pause()
          }
        >
          <Icon
            name={playing === "no" ? "play" : "pause"}
            filled
            size={20}
            color={c.accent}
          />
          <DockLabel color={c.accent}>
            {playing === "loading"
              ? "Loading"
              : playing === "yes"
                ? "Pause"
                : "Play"}
          </DockLabel>
        </DockButton>
        <Clock
          until={plucks[plucks.length - 1].at}
          color={c.muted}
        />
        <DockButton
          label="Mix"
          hint="Volumes and reverb"
          compact
          background={mixOpen ? c.well : undefined}
          onPress={() => editor.set({ mix: !mixOpen })}
        >
          <Icon name="sliders" size={18} color={c.muted} />
          <DockLabel color={c.text}>Mix</DockLabel>
        </DockButton>
      </View>
    </View>
  );
}

// One function for every song, not one that holds the page: the UI thread keeps what it is given to
// call long after the page is left, and all of the page with it.
let scroller: Editor | undefined;
const stopScrolling = () => scroller?.set({ scrolling: false });

/** For any other song: scrolls the page by itself. */
export function ScrollDock({ c }: { c: Palette }) {
  const { editor, page } = useScreen();
  const scrolling = useEditor((s) => s.scrolling);
  const speed = useEditor((s) => s.speed);
  const { scroll: scrollRef, offset, contentHeight, layoutHeight } = page;
  // Where auto-scroll is, or -1 before its first frame. The real offset is rounded to
  // pixels, which would stall the slow speed.
  const autoY = useSharedValue(-1);
  useEffect(() => {
    scroller = editor;
    return () => {
      if (scroller === editor) scroller = undefined;
    };
  }, [editor]);
  const pxPerSec = SCROLL_SPEEDS[speed].pxPerSec;
  // The same function between renders, or each render registers it again.
  const step = useCallback(
    ({ timeSincePreviousFrame }: FrameInfo) => {
      "worklet";
      const max = contentHeight.get() - layoutHeight.get();
      if (max <= 0) return;
      const from = autoY.get() < 0 ? offset.get() : autoY.get();
      const dt = Math.min((timeSincePreviousFrame ?? 0) / 1000, 0.1);
      const next = Math.min(max, from + pxPerSec * dt);
      autoY.set(next);
      if (from < max) scrollTo(scrollRef, 0, next, false);
      if (next >= max) scheduleOnRN(stopScrolling);
    },
    [pxPerSec, autoY, offset, contentHeight, layoutHeight, scrollRef],
  );
  const autoScroll = useFrameCallback(step, false);

  useEffect(() => {
    autoY.set(-1);
    autoScroll.setActive(scrolling);
  }, [scrolling, autoScroll, autoY]);

  return (
    <View style={[dockStyles.dock, dockColors(c)]}>
      <DockButton
        label={scrolling ? "Pause auto-scroll" : "Start auto-scroll"}
        background={c.accentSoft}
        onPress={() => editor.set({ scrolling: !scrolling })}
      >
        <Icon
          name={scrolling ? "pause" : "play"}
          filled
          size={20}
          color={c.accent}
        />
        <DockLabel color={c.accent}>
          {scrolling ? "Pause" : "Scroll"}
        </DockLabel>
      </DockButton>
      <DockButton
        label={`Scroll speed ${SCROLL_SPEEDS[speed].label}`}
        hint="Changes the speed"
        onPress={() => editor.set({ speed: (speed + 1) % SCROLL_SPEEDS.length })}
      >
        <Icon name="gauge" size={18} color={c.muted} />
        <DockLabel color={c.text}>
          {SCROLL_SPEEDS[speed].label}
        </DockLabel>
      </DockButton>
    </View>
  );
}

function Clock({ until, color }: { until: number; color: string }) {
  const now = useTuneAt((at) => clock(at.time));
  return (
    <Text style={[styles.clock, { color }]}>
      {now} / {clock(until)}
    </Text>
  );
}

/** The volumes. On its own, so that dragging a slider redraws only this and not the song. */
function Mixer(p: {
  open: boolean;
  withSong: boolean;
  c: Palette;
  onChange: (volumes: Volumes) => void;
}) {
  const [volumes, setVolumes] = useState(VOLUMES);
  const change = (next: Volumes) => {
    setVolumes(next);
    p.onChange(next);
  };
  // Kept while closed, or the sliders would start again from the middle.
  if (!p.open) return null;
  return (
    <View style={styles.mix}>
      {p.withSong && (
        <Slider
          label="Song"
          value={volumes.song}
          onChange={(song) => change({ ...volumes, song })}
          c={p.c}
        />
      )}
      <Slider
        label="Kalimba"
        value={volumes.kalimba}
        onChange={(kalimba) => change({ ...volumes, kalimba })}
        c={p.c}
      />
      <Slider
        label="Reverb"
        value={volumes.room}
        onChange={(room) => change({ ...volumes, room })}
        c={p.c}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  tuneDock: {
    flexDirection: "column",
    alignItems: "stretch",
    width: 320,
  },
  clock: {
    flex: 1,
    textAlign: "center",
    fontSize: 14,
    fontVariant: ["tabular-nums"],
  },
  mix: {
    paddingHorizontal: 12,
    paddingTop: 4,
  },
});
