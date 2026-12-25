// Where things are on the page, and keeping what is edited in sight. All in variables and shared
// values: a new height redraws nothing by itself.

import { type ComponentRef, useEffect, useMemo, useRef } from "react";
import { Dimensions, Keyboard, Platform, TextInput, View } from "react-native";
import Animated, { useAnimatedRef, useScrollOffset, useSharedValue } from "react-native-reanimated";

import type { BlockKey, Editor } from "../../editor";
import { GAP, rowSpan } from "../rows";

// Timed lines draw their rows on the screen and this much of a screen above and below it.
const MARGIN = 0.5;
// Under a block's line: the block's padding.
const FOOT = 11;

export function usePage(editor: Editor) {
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const offset = useScrollOffset(scrollRef);
  const contentHeight = useSharedValue(0);
  const layoutHeight = useSharedValue(0);
  // The height of the tools over the page.
  const dock = useSharedValue(0);
  const root = useRef<ComponentRef<typeof View>>(null);
  const words = useRef<ComponentRef<typeof TextInput>>(null);

  const page = useMemo(() => {
    const cards = new Map<BlockKey, { y: number; height: number }>();
    const size: { sheetY: number; view: number; dock: number; timer?: ReturnType<typeof setTimeout> } = {
      sheetY: 0,
      view: 0,
      dock: 0,
    };
    const last = { shownAt: { id: null as number | null, height: 0, away: false } };

    // What is near the screen. Lines read their rows from it, and are redrawn only when those change.
    // `margin` widens from nothing once the screen's own rows are drawn.
    const sight = { y: 0, draws: false, margin: 0 };
    const watchers = new Set<() => void>();
    const looked = () => watchers.forEach((tell) => tell());
    const viewHeight = () => size.view || Dimensions.get("window").height;

    /** A timed line's rows to draw, as "from to". A block not yet laid out has `atOpen` of them. */
    const span = (key: BlockKey, rows: number, step: number, atOpen: number) => {
      if (!sight.draws) return "0 0";
      const card = cards.get(key);
      if (!card) return `0 ${Math.min(rows, atOpen)}`;
      const top = size.sheetY + card.y + card.height - FOOT - (rows * step - GAP);
      const view = viewHeight();
      const shown = rowSpan(rows, step, sight.y - view * sight.margin - top, sight.y + view * (1 + sight.margin) - top);
      return `${shown.from} ${shown.to}`;
    };

    /** Brings a block near the top of the page, clear of the dock. `under` is what else covers the bottom. */
    const showBlock = (key: BlockKey, under = 0) => {
      const card = cards.get(key);
      if (!card) return;
      // In the middle of what the tools leave, but no further down than 160. Under a keyboard the top padding goes off the page too.
      const free = layoutHeight.get() - size.dock - under - card.height;
      const y = size.sheetY + card.y - Math.max(under ? -8 : 8, Math.min(160, free / 2));
      scrollRef.current?.scrollTo({ y: Math.max(0, y), animated: true });
    };

    /** After the tools, the keyboard or the screen changed: keeps what is being edited in sight. */
    const keepInView = () => {
      const { draft, choice, keyboard } = editor.get();
      const { id } = choice;
      const field = keyboard ? TextInput.State.currentlyFocusedInput() : null;
      // The title or a credit: only moved if the tools came over it.
      if (field && field !== words.current) {
        last.shownAt = { id, height: size.view, away: true };
        field.measureInWindow((_x, y, _w, height) =>
          root.current?.measureInWindow((_rx, rootY, _rw, rootHeight) => {
            const over = y + height - (rootY + rootHeight - keyboard - size.dock);
            if (over > 0) scrollRef.current?.scrollTo({ y: offset.get() + over + 8 });
          }),
        );
        return;
      }
      const moved = id !== last.shownAt.id || size.view !== last.shownAt.height;
      const { away } = last.shownAt;
      last.shownAt = { id, height: size.view, away: false };
      // Closing the keyboard of the title or a credit: stay up there.
      if (away && !moved) return;
      const card = id === null ? undefined : cards.get(id);
      if (!draft || !card) return;
      const top = size.sheetY + card.y - offset.get();
      const bottom = top + card.height;
      const limit = size.view - size.dock - keyboard;
      // Scrolled away to look at something else: the tools changing size is no reason to come back.
      if (!moved && !keyboard && (bottom < 0 || top > size.view)) return;
      // Left alone when it is all in sight, or fills what there is: a page that jumps at every tap is hard to follow.
      const inSight =
        card.height <= limit - 8 ? top >= 8 && bottom <= limit : top <= 16 && bottom >= limit;
      if (keyboard || !inSight) showBlock(id!, keyboard);
    };

    /** Once the new layout is in. */
    const later = () => {
      clearTimeout(size.timer);
      size.timer = setTimeout(keepInView, 100);
    };

    return {
      scroll: scrollRef,
      offset,
      contentHeight,
      layoutHeight,
      dock,
      showBlock,
      later,
      span,
      /** Whether a block is on the screen or near it. Not before it is laid out. */
      near: (key: BlockKey) => {
        const card = cards.get(key);
        if (!card) return false;
        const top = size.sheetY + card.y - sight.y;
        const view = viewHeight();
        return top + card.height > -view * MARGIN && top < view * (1 + MARGIN);
      },
      /** Draws the notes: until then each row of a timed line is a bar. */
      start() {
        if (sight.draws) return;
        sight.draws = true;
        looked();
        requestIdleCallback(() => {
          sight.margin = MARGIN;
          looked();
        });
      },
      watch: (tell: () => void) => {
        watchers.add(tell);
        return () => void watchers.delete(tell);
      },
      /** The page was scrolled to `y`. Not every point of it matters. */
      scrolled(y: number) {
        if (Math.abs(y - sight.y) < viewHeight() / 4) return;
        sight.y = y;
        sight.margin = MARGIN;
        looked();
      },
      cancel: () => clearTimeout(size.timer),
      place: (key: BlockKey, at: { y: number; height: number }) => {
        cards.set(key, at);
        looked();
      },
      placeSheet: (y: number) => {
        size.sheetY = y;
        looked();
      },
      setViewHeight(height: number) {
        layoutHeight.set(height);
        if (height === size.view) return;
        size.view = height;
        looked();
        later();
      },
      setDockHeight(height: number) {
        dock.set(height);
        if (height === size.dock) return;
        size.dock = height;
        later();
      },
    };
  }, [editor, scrollRef, offset, contentHeight, layoutHeight, dock]);

  // Another block chosen, or the keyboard.
  useEffect(() => {
    let { choice, keyboard } = editor.get();
    page.later();
    const stop = editor.subscribe(() => {
      const now = editor.get();
      if (now.choice.id === choice.id && now.keyboard === keyboard) return;
      ({ choice, keyboard } = now);
      page.later();
    });
    return () => {
      stop();
      page.cancel();
    };
  }, [editor, page]);

  useEffect(() => {
    const ios = Platform.OS === "ios";
    const shown = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", (e) =>
      root.current?.measureInWindow((_x, y, _w, height) =>
        editor.set({ keyboard: Math.max(0, y + height - e.endCoordinates.screenY) }),
      ),
    );
    const hidden = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", () =>
      editor.set({ keyboard: 0 }),
    );
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, [editor]);

  // The refs that are handed to views are not in `page`, which is read while drawing.
  return { page, rootRef: root, scrollRef, wordsRef: words };
}
export type Page = ReturnType<typeof usePage>["page"];
