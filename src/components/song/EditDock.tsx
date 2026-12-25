import { useNavigation } from "@react-navigation/native";
import { Fragment, useEffect } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";

import { saveProblem, skippedIn } from "../../editing";
import { blockTune, isDirty } from "../../editor";
import { rest, warm } from "../../playback";
import { KALIMBA_TINES, tineHz } from "../../songs";
import { NEW_SONG, isOwnSong, saveOwnCopy, saveOwnSong } from "../../storage";
import type { Palette } from "../../theme";
import { Icon, type IconName } from "../Icon";
import { Tines } from "../NoteEditor";
import { Text } from "../Text";
import { useEditor, useScreen } from "./context";
import { DockButton, DockLabel, dockColors, dockStyles } from "./DockButton";
import { START, setTuneAt } from "./player";

const RATES = [1, 0.75, 0.5];

/** Asks before edits are thrown away. */
export const confirmDiscard = (discard: () => void) =>
  Alert.alert("Discard changes?", undefined, [
    { text: "Keep editing", style: "cancel" },
    { text: "Discard", style: "destructive", onPress: discard },
  ]);

/**
 * The editor's tools. Each part reads only what it shows, so that a tap on a note or a tine redraws
 * none of the buttons that stay the same.
 */
export function EditDock({ c }: { c: Palette }) {
  const navigation = useNavigation();
  const { original, editor, player, shift } = useScreen();
  const isNew = original.id === NEW_SONG;
  const open = useEditor(() => Boolean(editor.tools()?.open));
  const failed = useEditor((s) => s.failed);
  const typing = useEditor((s) => s.keyboard > 0);
  const window = useWindowDimensions();
  // A phone on its side: the editing tools go into one row and shorter tines.
  const short = window.height < 500;
  // Too little room for notes about the tools while a block is open.
  const tight = short || window.fontScale > 1.5;

  // The sounds of the tines are made ahead, one while nothing else waits, so that a tap does not wait.
  useEffect(() => {
    let next = 0;
    let idle = requestIdleCallback(function make() {
      warm(tineHz(KALIMBA_TINES[next], original.tuning, shift));
      if (++next < KALIMBA_TINES.length) idle = requestIdleCallback(make);
    });
    return () => cancelIdleCallback(idle);
  }, [original, shift]);

  const stopEdit = () => {
    player.pause();
    rest();
    // Not left where the last block played.
    setTuneAt(START);
    editor.close();
  };
  /** Shows why saving failed, and says it: the text appearing is silent. */
  const fail = (problem: string) => {
    editor.set({ failed: problem });
    AccessibilityInfo.announceForAccessibility(problem);
  };
  const saveEdit = () => {
    const { draft } = editor.get();
    if (!draft) return;
    const problem = saveProblem(draft);
    if (problem) {
      // The title may not be a box yet.
      if (!draft.title.trim()) editor.set({ details: true });
      return fail(problem);
    }
    try {
      const kept = draft.lines.filter((l) => l.text.trim());
      const next = {
        ...original,
        title: draft.title,
        lines: kept,
        skipped: skippedIn(kept),
      };
      const id = isNew
        ? saveOwnSong({ ...next, id: `song-${Date.now()}` })
        : saveOwnCopy(next);
      stopEdit();
      // A song from a library with an address is saved as a copy, which this page now shows.
      navigation.setParams({ id });
      AccessibilityInfo.announceForAccessibility("Saved");
    } catch (e) {
      fail(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <View style={[dockStyles.dock, styles.editDock, short && styles.editDockShort, typing && styles.editDockTyping, dockColors(c)]}>
      <View style={[dockStyles.tuneRow, styles.editRow]}>
        <DockButton
          label="Cancel"
          hint="Drops the changes"
          compact
          round
          background={c.borderStrong}
          // A new song has nothing to go back to: leaving asks by itself, as Back does.
          onPress={() =>
            isNew
              ? navigation.goBack()
              : isDirty(editor.get().draft!, original)
                ? confirmDiscard(stopEdit)
                : stopEdit()
          }
        >
          <Icon name="x" size={20} color={c.text} />
        </DockButton>
        <UndoButton c={c} />
        {short && !typing && <Actions short c={c} />}
        <View style={styles.fill} />
        {open && <LoopButtons c={c} />}
        <DockButton
          label="Save"
          hint="Saves the changes"
          compact
          round
          background={c.accent}
          onPress={saveEdit}
        >
          <Icon name="check" size={20} color={c.onAccent} />
        </DockButton>
      </View>
      {open && !typing && <EditTines height={short ? 96 : undefined} c={c} />}
      {!typing && !(tight && open) && <Hint c={c} />}
      {!short && !typing && <ActionRow c={c} />}
      {failed && (
        <Text
          maxFontSizeMultiplier={1.3}
          accessibilityRole="alert"
          style={[styles.editHint, { color: c.warn }]}
        >
          {failed}
        </Text>
      )}
      {!typing && !(tight && open) && !isOwnSong(original.id) && (
        <Text maxFontSizeMultiplier={1.3} style={[styles.editHint, { color: c.muted }]}>
          Saving makes a copy in My songs.
        </Text>
      )}
    </View>
  );
}

function UndoButton({ c }: { c: Palette }) {
  const { editor } = useScreen();
  const canUndo = useEditor((s) => Boolean(s.draft?.history.length));
  return (
    <DockButton
      label="Undo"
      compact
      round
      background={c.borderStrong}
      disabled={!canUndo}
      onPress={editor.undo}
    >
      <Icon name="undo" size={20} color={c.text} />
    </DockButton>
  );
}

/** Plays the open block, and how fast. */
function LoopButtons({ c }: { c: Palette }) {
  const { original, editor, player, source, shift } = useScreen();
  const playing = useEditor((s) => s.playing);
  const rate = useEditor((s) => s.rate);
  const playable = useEditor(() => Boolean(editor.tools()?.playable));

  /** Plays the open block round and round, until it is stopped. */
  const playBlock = () => {
    const list = blockTune(editor.tools()?.open, original.tuning, shift);
    // Emptied while it looped.
    if (!list.length) return player.pause();
    const from = Math.max(0, list[0].at - 0.3);
    const until = list[list.length - 1].at + 1.2;
    void player.play(source, list, from, { until, rate: editor.get().rate }, playBlock);
  };

  return (
    <>
      <DockButton
        label={playing === "loading" ? "Loading" : playing === "yes" ? "Stop" : "Play block"}
        hint={playing === "no" ? "Plays this block again and again" : undefined}
        disabled={playing === "no" && !playable}
        compact
        round
        background={c.accentSoft}
        onPress={playing === "no" ? playBlock : player.pause}
      >
        {playing === "loading" ? (
          <ActivityIndicator color={c.accent} />
        ) : (
          <Icon name={playing === "no" ? "play" : "pause"} size={20} color={c.accent} />
        )}
      </DockButton>
      <DockButton
        label={`${rate}× speed`}
        hint="Changes the speed"
        compact
        round
        background={c.borderStrong}
        onPress={() => editor.set({ rate: RATES[(RATES.indexOf(rate) + 1) % RATES.length] })}
      >
        <DockLabel color={c.text}>{`${rate}×`}</DockLabel>
      </DockButton>
    </>
  );
}

/** The kalimba, with the chosen note's tine lit. */
function EditTines({ height, c }: { height?: number; c: Palette }) {
  const { editor, sound } = useScreen();
  const lit = useEditor(() => {
    const t = editor.tools();
    return t?.chosen?.type === "note" && !t.insert ? t.chosen.value : undefined;
  });
  return (
    <Tines
      height={height}
      lit={lit}
      c={c}
      // Written, and heard.
      onPluck={(tine) => {
        editor.tine(tine);
        sound(tine);
      }}
    />
  );
}

/** What a tap will do now. */
function Hint({ c }: { c: Palette }) {
  const { editor } = useScreen();
  const hint = useEditor(() => {
    const t = editor.tools();
    if (!t) return "";
    if (t.noBlocks) return "No blocks left. Add one to carry on.";
    if (!t.open) return "Tap a block or the title to edit it.";
    if (!t.chips.length) return "Tap a tine to start this block.";
    return t.chosen && !t.insert
      ? "Tap a tine to change it, or + to add more."
      : "Tap tines to add notes here.";
  });
  return (
    <Text maxFontSizeMultiplier={1.3} style={[styles.editHint, { color: c.muted }]}>
      {hint}
    </Text>
  );
}

/** The tools for the chosen chip, on their own row. */
function ActionRow({ c }: { c: Palette }) {
  const { editor } = useScreen();
  const shown = useEditor(() => Boolean(editor.tools()?.chosen || editor.tools()?.noBlocks));
  return shown ? (
    <View style={styles.actions}>
      <Actions c={c} />
    </View>
  ) : null;
}

function Actions({ short, c }: { short?: boolean; c: Palette }) {
  const { editor } = useScreen();
  // Which tools there are and which work, as one string.
  const state = useEditor(() => {
    const t = editor.tools();
    if (t?.noBlocks) return "none";
    if (!t?.chosen) return "";
    return `${Boolean(t.open?.times && t.chosen.type === "note")} ${t.canSplit}`;
  });
  if (!state) return null;
  const [timed, canSplit] = state.split(" ").map((word) => word === "true");

  // Each tool: its icon, its colour, the tint behind it, whether it can be used and what it does.
  type Tool = [string, IconName, string, string, boolean, () => void];
  const add = state === "none" ? editor.addFirst : editor.newBlock;
  const newBlock: Tool = ["New block", "list-plus", c.ok, c.okSoft, true, add];
  const tools: Tool[] =
    state === "none"
      ? [newBlock]
      : [
          ["Remove", "delete", c.warn, c.warnSoft, true, editor.remove],
          ...(timed
            ? ([
                ["Earlier", "arrow-left", c.text, c.borderStrong, true, () => editor.move(-0.05)],
                ["Later", "arrow-right", c.text, c.borderStrong, true, () => editor.move(0.05)],
              ] as Tool[])
            : []),
          ["Split here", "scissors", c.info, c.infoSoft, canSplit, editor.split],
          newBlock,
        ];
  return tools.map(([label, icon, color, background, enabled, run]) => {
    const button = (
      <DockButton
        key={label}
        label={label}
        compact
        round
        disabled={!enabled}
        background={background}
        onPress={run}
      >
        <Icon name={icon} size={20} color={color} />
      </DockButton>
    );
    // Room around Remove, so that it is not tapped by mistake.
    return label === "Remove" ? (
      <Fragment key={label}>
        {short && <View style={styles.toolGap} />}
        {button}
        <View style={short ? styles.toolGap : styles.fill} />
      </Fragment>
    ) : (
      button
    );
  });
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  editDock: {
    flexDirection: "column",
    alignItems: "stretch",
    width: "100%",
    maxWidth: 640,
    padding: 10,
    gap: 10,
    borderRadius: 22,
  },
  editDockShort: { gap: 6 },
  editDockTyping: { padding: 4 },
  // Wraps rather than runs off a narrow screen or large text.
  editRow: { flexWrap: "wrap", gap: 6 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  editHint: { fontSize: 14, lineHeight: 20, paddingHorizontal: 4 },
  toolGap: { width: 8 },
});
