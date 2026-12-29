import assert from 'node:assert';
import { test } from 'node:test';
import { fromLetters, fromPiano, fromWestern, isNotes, problem, toTab } from '../convert';

const notes = (...lines: string[]) => toTab(lines)!.lines.map((l) => l.text);

test('keeps octave marks, holds, repeats and bars', () => {
  // Low/high octave marks, holds, repeats and bars survive.
  assert.deepEqual(notes(',P ,P | ,D ,P | S | ,N… (x2)', 'S’ N'), ['5 5 | 6 5 | 1° | 7… (x2)', '1°° 7°']);
  // The app would show a bare "(2)" as tine 2.
  assert.deepEqual(notes('S R (2)', 'S R x3', 'S’ N’'), ['1 2 (x2)', '1 2 (x3)', '1° 7°']);
  assert.equal(notes('S G..P .N S')[0].replace(/[^.]/g, '').length, 2); // ".." is a hold, ".N" is low Ni
});

test('retunes as few tines as possible', () => {
  // Bhairavi (r g d n) needs no tuning: it is the white keys from E.
  assert.deepEqual(toTab(['S r g M P d n S’'])!.tuning, []);
  // Harmonic minor cannot be all white keys, so one tine moves.
  assert.equal(toTab(['S R g M P d N'])!.tuning.length, 1);
  // All 12 semitones cannot fit.
  assert.equal(toTab(['S r R g G M M# P d D n N']), null);
});

test('marks notes that do not fit', () => {
  // One stray note in 89 is skipped and marked; the rest still plays.
  const stray = toTab([...Array(8).fill(',P ,D ,N S R G M P D N S’'), 'r'])!;
  assert.deepEqual([stray.skipped, stray.lines.at(-1)!.text], [1, '×']);
  // Bach's Minuet in G: the four C#5 are in the way, not the rarer B3 and E4.
  const minuet = { B3: 1, D4: 2, E4: 1, 'F#4': 7, G4: 25, A4: 17, B4: 17, C5: 12, 'C#5': 4, D5: 16, E5: 9, 'F#5': 7, G5: 7, A5: 2, B5: 2 };
  const lines = Object.entries(minuet).map(([note, times]) => fromPiano(Array(times).fill(note).join(' '))!);
  const tab = toTab(lines, 2, 0.05)!;
  assert.deepEqual([tab.skipped, tab.tuning, tab.lines[8].text], [4, [], '× × × ×']);
  assert.equal(toTab(['S R G’’'])!.lines[0].suspect, true);
});

test('rejects unclear notation', () => {
  const song = ['S R G', 'G M P', 'P D N', 'N D P'];
  assert.equal(problem([...song, 'R D Burman', 'C#', 'E']), null);
  assert.match(problem([...song, 'm g m P'])!, /unclear/);
  assert.match(problem([...song, 'G R G S P_low'])!, /unclear/);
  assert.match(problem([...song, 'G3 M R1'])!, /unclear/);
  assert.equal(problem([...song, 'C C D C F E', 'C C D C G F']), 'western letters');
  assert.equal(isNotes('Sach | mere | yaar'), false);
});

test('converts piano notes', () => {
  // Piano notes: C4 is Sa, octave digits become , and '. Anything else is not a note line.
  assert.equal(fromPiano('C4 C#4 Bb3 F#5 B5 – A4'), "S r ,n M#' N' – D");
  assert.equal(fromPiano('G4 ,B4 .C5'), "P  N  S'"); // stray punctuation is not a low-octave mark
  assert.equal(fromPiano('Ya re ya saare ya'), null);
  assert.equal(fromPiano('A4 D5 C#5/E5'), null);
  assert.equal(fromPiano('A4 D5 (x2)'), "D R' (x2)");
  const piano = toTab(['C4 D4 E4 G4', 'G4 E4 D4 C4', 'C5 A4 G4 E4', 'E4 D4 C4 C4'].map((l) => fromPiano(l)!))!;
  assert.deepEqual([piano.tuning, piano.lines[0].text.split(' ').length], [[], 4]); // the key is re-centred, so no exact digits
});

test('converts letters with octave marks', () => {
  assert.equal(fromLetters('B-DC#+ Bb'), fromPiano('B3D4C#5 Bb4'));
  assert.equal(fromLetters('GE, EDCED (x2)'), fromPiano('G4E4, E4D4C4E4D4 (x2)'));
  assert.equal(fromLetters('Main dekhoon jo tujhko'), null);
  assert.equal(fromLetters('F+E+D+ Jaan e jaan'), null);
});

test('flags songs whose source left out the octave marks', () => {
  assert.equal(toTab(['S N D N P', 'R S S', 'S R G G', 'G M P P'])!.octavesUnsure, true);
  assert.equal(toTab(['S ,N ,D ,N ,P', 'R S S', 'S R G G', 'G M P P'])!.octavesUnsure, undefined);
  assert.equal(toTab(['S R G M', 'P M G R', 'S R G G', 'G M P P'])!.octavesUnsure, undefined);
});

test('converts western songs and keeps the words', () => {
  const tab = fromWestern("VERSE:\nMGM\nLittle lamb\nE4 D4 C4 D4 | E4 E4 E4 (x2)\n\nBy a friend\nG4 E4 C5")!;
  assert.deepEqual(tab.lines.map((l) => !!l.notes), [false, false, false, true, false, true]);
  assert.deepEqual(tab.lines[1], { text: 'MGM' });
  assert.match(tab.lines[3].text, /^\S+ \S+ \S+ \S+ \| \S+ \S+ \S+ \(x2\)$/);
  // Octave numbers, octave marks and both ways to write accidentals mean the same.
  assert.deepEqual(fromWestern('B♭3 C4 F♯4 C5'), fromWestern('Bb- C F# C+'));
});

test('trusts octave numbers when a western tune leaps', () => {
  assert.equal(fromWestern('C4 A4 G4 E4')!.octavesUnsure, undefined);
  assert.equal(fromWestern('C A G E')!.octavesUnsure, true);
  assert.equal(fromWestern('C4 A4 G4 E4\nC A G E')!.octavesUnsure, true); // one line has no numbers
});

test('refuses western notes it cannot read', () => {
  for (const line of ['C4 D4 E', 'c d e f', 'C4 E4/G4 D4', 'C4q D4q E4h', 'C D Em G', 'C D H E'])
    assert.throws(() => fromWestern(`C4 D4\n${line}`), /unclear notes/, line);
  assert.throws(() => fromWestern('C-D-E'), /hyphen/);
  assert.throws(() => fromWestern('Only words here'), /No western/);
  assert.ok(fromWestern('B-DC#+\nA day at the beach\nBe a good friend')); // low B, and lyrics that hold note letters
});
