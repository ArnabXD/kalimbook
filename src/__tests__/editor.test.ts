import assert from 'node:assert';
import { test } from 'node:test';
import { blockTune, createEditor, createViews, idOf, isDirty } from '../editor';
import type { Line, Song } from '../library';
import { parseSongBlocks, plucksOf } from '../songs';
import { songs } from './fixture';

const [twinkle] = songs;
const notes = (text: string, times?: number[]): Line => ({ text, notes: true, ...(times && { times }) });

function open(song: Song = twinkle) {
  const said: string[] = [];
  const editor = createEditor({ pause: () => {}, say: (text) => void said.push(text) });
  const rows = () => editor.get().draft!.lines.filter((l) => l.notes).map(idOf);
  editor.open(song, idOf(song.lines.find((l) => l.notes)!));
  return { editor, said, rows, lines: () => editor.get().draft!.lines };
}

test('a block keeps its id through every edit, and undo goes back to the start', () => {
  const { editor, rows, lines } = open();
  const start = lines();
  const [first, second] = rows();
  editor.choose(0);
  editor.tine('2');
  assert.deepEqual(rows(), [first, second]);
  editor.insert();
  editor.tine('3');
  editor.remove();
  assert.deepEqual(rows(), [first, second]);
  editor.choose(2);
  editor.split();
  const split = rows();
  assert.deepEqual([split[0], split[2]], [first, second]);
  assert.equal(editor.get().choice.id, split[1]);
  editor.newBlock();
  assert.equal(rows().length, 4);
  editor.tine('5');
  assert.equal(editor.get().choice.id, rows()[2]);
  editor.drop(first);
  assert.equal(editor.get().choice.id, null);
  assert.deepEqual(rows().slice(2), [second]);
  while (editor.get().draft!.history.length) editor.undo();
  assert.deepEqual(lines(), start);
  assert.deepEqual(rows(), [first, second]);
});

test('empty blocks are not unsaved changes, but are undo steps', () => {
  const { editor, lines } = open();
  assert.equal(isDirty(editor.get().draft!, twinkle), false);
  editor.newBlock();
  assert.equal(isDirty(editor.get().draft!, twinkle), false);
  assert.equal(editor.get().draft!.history.length, 1);
  editor.undo();
  assert.equal(lines().length, twinkle.lines.length);
  editor.choose(0);
  editor.tine('2');
  assert.equal(isDirty(editor.get().draft!, twinkle), true);
  // The same note again is no change and no step.
  const steps = editor.get().draft!.history.length;
  editor.tine('2');
  assert.equal(editor.get().draft!.history.length, steps);
});

test('words and credits move lines down, not the open block', () => {
  const song: Song = { ...twinkle, lines: [notes('1 2'), notes('3 4')] };
  const { editor, rows, lines } = open(song);
  const [first, second] = rows();
  editor.open(song, second);
  editor.setWords('l');
  editor.setWords('la');
  assert.equal(editor.words(), 'la');
  editor.setCredit('Singer', 'N');
  editor.setTitle('T');
  assert.deepEqual(lines().map((l) => l.text), ['Singer:', 'N', '1 2', 'la', '3 4']);
  assert.deepEqual(rows(), [first, second]);
  assert.equal(editor.get().choice.id, second);
  assert.equal(editor.tools()!.open!.text, '3 4');
  // Typing on in one box is one step.
  assert.equal(editor.get().draft!.history.length, 3);
});

test('the last note takes its block with it, and the only block stays', () => {
  const { editor, said, rows } = open({ ...twinkle, lines: [notes('1'), notes('3')] });
  editor.choose(0);
  editor.remove();
  assert.equal(rows().length, 1);
  assert.equal(said.at(-1), 'Block deleted');
  const [left] = rows();
  editor.open(twinkle, left);
  editor.choose(0);
  editor.remove();
  assert.deepEqual(rows(), [left]);
  assert.equal(editor.tools()!.open!.text, '');
  editor.drop(left);
  assert.equal(editor.tools()!.noBlocks, true);
  editor.addFirst();
  assert.equal(editor.tools()!.open!.text, '');
});

const timed: Line[] = [
  { text: 'Singer' },
  { text: 'Nobody Known' },
  notes('1 2 3', [8, 8.4, 11]),
  notes('4 5', [11.2, 11.3]),
  notes('6 7', [30, 30.5]),
  // Times that do not match the notes: not timed.
  notes('1 2', [31]),
  notes('3', [40]),
];

test('note lengths and silences are the ones plucksOf gives', () => {
  for (const cut of [true, false]) {
    const { blocks } = parseSongBlocks({ ...twinkle, lines: timed });
    const plucks = plucksOf(blocks, [], cut);
    const { keys, blocks: views } = createViews(cut)(timed);
    let before: (typeof plucks)[number] | undefined;
    keys.forEach((key, i) => {
      const view = views.get(key)!;
      assert.equal(view.type, 'phrase');
      if (view.type !== 'phrase') return;
      const mine = plucks.filter((p) => p.block === i);
      assert.equal(view.lengths?.length ?? 0, mine.length);
      view.lengths?.forEach((length, n) => assert.ok(Math.abs(length - mine[n].length) < 1e-9, `${cut} ${i} ${n}`));
      if (!mine.length) return;
      const gap = mine[0].at - (before ? before.at + before.length : 0);
      assert.equal(view.silence, !cut && gap >= 5 ? Math.round(gap) : undefined);
      before = mine[mine.length - 1];
    });
  }
});

test('only the blocks that changed are new, and the list only when a block comes or goes', () => {
  const views = createViews(true);
  const { editor, rows, lines } = open({ ...twinkle, lines: [notes('1 2'), notes('3 4'), notes('5 6')] });
  const a = views(lines());
  editor.choose(0);
  editor.tine('7');
  const b = views(lines());
  assert.equal(b.keys, a.keys);
  const [first, second, third] = rows();
  assert.notEqual(b.blocks.get(first), a.blocks.get(first));
  assert.equal(b.blocks.get(second), a.blocks.get(second));
  editor.drop(second);
  const c = views(lines());
  assert.deepEqual(c.keys, [first, third]);
  assert.equal(c.blocks.get(third), b.blocks.get(third));
  assert.equal(c.blocks.get(first), b.blocks.get(first));
});

test('an open block loops its own notes, evenly without timings', () => {
  assert.deepEqual(blockTune(notes('1 2'), [], 0).map((p) => p.at), [0, 0.4]);
  assert.deepEqual(blockTune(notes('1 2', [3, 5]), [], 0).map((p) => p.at), [3, 5]);
  assert.deepEqual(blockTune(notes(''), [], 0), []);
  assert.deepEqual(blockTune(undefined, [], 0), []);
});
