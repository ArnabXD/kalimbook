import assert from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseLibrary } from "../../skills/kalimba-library/scripts/library";
import { chromaticFor, fits, likelyMelody, readMidi, titleOf, toSong } from "../midi";

const text = (s: string) => [...new TextEncoder().encode(s)];
const vlq = (n: number): number[] => (n < 128 ? [n] : [128 + (n >> 7), n % 128]);
const meta = (type: number, data: number[], wait = 0) => [...vlq(wait), 0xff, type, data.length, ...data];
const chunk = (id: string, data: number[]) => [...text(id), 0, 0, data.length >> 8, data.length % 256, ...data];
/** 96 MIDI ticks to a quarter note. */
const file = (...tracks: number[][]) =>
  new Uint8Array([...chunk("MThd", [0, 1, 0, tracks.length, 0, 96]), ...tracks.flatMap((t) => chunk("MTrk", [...t, ...meta(0x2f, [])]))]);
const note = (pitch: number, ticks = 96, channel = 0) => [0, 0x90 + channel, pitch, 90, ...vlq(ticks), 0x80 + channel, pitch, 0];
const METER = (beats: number, power: number) => meta(0x58, [beats, power, 24, 8]);
const BPM_120 = meta(0x51, [0x07, 0xa1, 0x20]);

const songOf = (bytes: Uint8Array, part = 0) => {
  const midi = readMidi(bytes);
  const song = toSong(midi, midi.parts[part]);
  if (song) parseLibrary(JSON.stringify({ name: "L", songs: [{ id: "a", title: "A", ...song }] }));
  return song;
};

test("reads notes, bars and rhythm", () => {
  const notes = [72, 72, 74, 76].flatMap((p) => note(p)).concat(note(77, 48), note(79, 144));
  const song = songOf(file([...METER(4, 2), ...BPM_120, ...notes]))!;
  assert.deepEqual(song.timing, { bpm: 120, cycle: [4], start: 0 });
  assert.equal(song.lines[0].text, "1° 1° 2° 3° | 4° 5°");
  assert.deepEqual(song.lines[0].ticks, [24, 24, 24, 24, 12, 36]);
});

test("counts 6/8 in eighth notes, and says when the tempo is a guess", () => {
  const { timing, lines } = songOf(file([...METER(6, 3), ...note(72, 48), ...note(74, 96)]))!;
  assert.deepEqual(timing, { bpm: 240, bpmUnsure: true, cycle: [3, 3], start: 0 });
  assert.deepEqual(lines[0].ticks, [24, 48]);
});

test("a short first bar is a pickup, but another change of meter leaves the timing out", () => {
  const pickup = songOf(file([...METER(1, 2), ...note(72), ...METER(3, 2), ...note(74), ...note(76)]))!;
  assert.deepEqual(pickup.timing?.cycle, [3]);
  assert.equal(pickup.timing?.start, 48);
  assert.equal(pickup.lines[0].text, "1° | 2° 3°");
  const threeBeats = songOf(file([...METER(3, 2), ...note(72), ...note(72), ...note(72), ...METER(4, 2), ...note(74, 384), ...note(76)]))!;
  assert.deepEqual([threeBeats.timing?.start, threeBeats.lines[0].text], [24, "1° 1° 1° | 2° | 3°"]);
  const changing = songOf(file([...METER(2, 2), ...note(72), ...note(72), ...METER(3, 2), ...note(74), ...METER(2, 2), ...note(74)]))!;
  assert.equal(changing.timing, undefined);
});

test("the song starts in 4/4 until the file sets a meter, and only one short bar is a pickup", () => {
  const four = [72, 72, 74, 74].flatMap((p) => note(p));
  const three = [76, 76, 76].flatMap((p) => note(p));
  assert.equal(songOf(file([...four, ...METER(3, 2), ...three]))!.timing, undefined);
  assert.equal(songOf(file([...METER(1, 2), ...note(72), ...note(72), ...METER(4, 2), ...four]))!.timing, undefined);
  assert.deepEqual(songOf(file([...note(72), ...METER(3, 2), ...three]))!.timing, { bpm: 120, bpmUnsure: true, cycle: [3], start: 48 });
  const held = (wait: number) => [0, 0x90, 76, 90, ...meta(0x58, [3, 2, 24, 8], wait), ...vlq(384 - wait), 0x80, 76, 0];
  assert.equal(songOf(file([...four, ...held(192)]))!.timing, undefined);
  assert.deepEqual(songOf(file([...four, ...held(384)]))!.timing?.cycle, [4]);
  // A meter that ends before the first note does not matter.
  const late = songOf(file([...meta(0x58, [3, 2, 24, 8], 384), ...three]))!;
  assert.deepEqual(late.timing, { bpm: 120, bpmUnsure: true, cycle: [3], start: 0 });
});

test("skips system messages between the notes", () => {
  const sysex = (length: number) => [0, 0xf0, ...vlq(length), ...new Array(length - 1).fill(1), 0xf7];
  for (const length of [5, 200]) {
    const song = songOf(file([...note(72), ...sysex(length), ...note(74)]))!;
    assert.deepEqual(song.lines[0].ticks, [24, 24]);
  }
});

test("keeps the top of a chord, and drops notes under a held one", () => {
  const chord = [0, 0x90, 72, 90, 0, 76, 90, 0, 79, 90, 96, 72, 0, 0, 76, 0, 0, 79, 0]; // running status
  const held = [0, 0x90, 77, 90, 0, 65, 90, 48, 65, 0, 0, 67, 90, 48, 67, 0, 0, 77, 0];
  assert.equal(songOf(file([...chord, ...held]))!.lines[0].text, "2° 1°");
});

test("keeps every note of a fast run, but takes a rolled chord as one note", () => {
  const run = songOf(file([72, 74, 76, 77, 79, 77, 76, 74].flatMap((p) => note(p, 6))))!;
  assert.equal(run.lines[0].text, "1° 2° 3° 4° 5° 4° 3° 2°");
  assert.equal(run.lines[0].ticks!.reduce((a, b) => a + b), 12);
  const fastest = songOf(file([72, 74, 76, 77].flatMap((p) => note(p, 2)).concat(note(79))))!;
  assert.equal(fastest.lines[0].text, "1° 2° 3° 4° 5°");
  const rolled = [0, 0x90, 72, 90, 5, 76, 90, 5, 79, 90, 86, 72, 0, 0, 76, 0, 0, 79, 0];
  assert.deepEqual(songOf(file([...rolled, ...note(74)]))!.lines[0].ticks, [24, 24]);
});

test("takes the tempo at the first note, and keeps the speed when the app cannot count that fast or slow", () => {
  const tempo = (quarterBpm: number) => {
    const micros = Math.round(60e6 / quarterBpm);
    return meta(0x51, [micros >> 16, (micros >> 8) & 255, micros & 255]);
  };
  assert.deepEqual(songOf(file([...note(72), ...tempo(60), ...note(74)]))!.timing, { bpm: 120, cycle: [4], start: 0 });
  for (const [beats, power, quarterBpm, bpm, cycle] of [
    [6, 3, 240, 160, [2]],
    [4, 2, 480, 240, [2]],
    [5, 2, 480, 96, [1]],
    [4, 2, 15, 30, [8]],
    [6, 3, 30, 60, [3, 3]],
    [6, 3, 8, 32, [6, 6]],
  ] as const) {
    const { timing, lines } = songOf(file([...METER(beats, power), ...tempo(quarterBpm), ...note(72), ...note(74)]))!;
    assert.equal(timing!.bpm, bpm);
    assert.deepEqual(timing!.cycle, cycle);
    const seconds = (lines[0].ticks![0] + lines[0].ticks![1]) / 24 / (bpm / 60);
    assert.ok(Math.abs(seconds - 120 / quarterBpm) < 0.02 * (120 / quarterBpm) + 0.03, `${beats}: ${seconds}`);
  }
});

test("puts lyrics above their notes, a line for each line", () => {
  const sing = (s: string, pitch: number) => [...meta(0x05, text(s)), ...note(pitch)];
  const song = songOf(file([...sing("Twin-", 72), ...sing("kle ", 72), ...sing("star\r", 79), ...sing("How ", 77), ...sing("I", 76)]))!;
  assert.deepEqual(song.lines.map((l) => l.text), ["Twinkle star", "1° 1° 5°", "How I", "4° | 3°"]);
});

test("leaves out drums and finds the melody", () => {
  const midi = readMidi(file([...note(40, 96, 9)], [...meta(3, text("Bass")), ...note(48)], [...meta(3, text("Vocals")), ...note(72)]));
  assert.deepEqual(midi.parts.map((p) => p.name), ["Bass", "Vocals"]);
  assert.equal(likelyMelody(midi).part, 1);
});

test("the melody is a part that fits, even if another has the right name", () => {
  const name = (n: string) => meta(0x03, text(n));
  const wide = [40, 60, 80, 100].flatMap((p) => note(p));
  const midi = readMidi(file([...name("Melody"), ...wide], [...name("Flute"), ...note(72)], [...name("Piano"), ...note(74)]));
  assert.equal(likelyMelody(midi).part, 1);
  assert.equal(likelyMelody(readMidi(file([...name("Bass"), ...wide], [...name("Melody"), ...wide]))).part, 1);
});

test("gives up quickly on a part no kalimba can play", () => {
  // Every half step of four octaves: this used to take minutes.
  const wide = Array.from({ length: 48 }, (_, i) => note(40 + i)).flat();
  const midi = readMidi(file(...new Array(40).fill(wide)));
  const start = performance.now();
  assert.equal(likelyMelody(midi).song, null);
  assert.ok(performance.now() - start < 1000);
});

test("knows which kalimbas play a song", () => {
  const sizes = (...pitches: number[]) => {
    const song = songOf(file(pitches.flatMap((p) => note(p))))!;
    return ([17, 21, 34, 42] as const).filter((keys) => fits(song, keys));
  };
  assert.deepEqual(sizes(60, 62, 64, 65, 67, 69, 71), [17, 21, 34, 42]);
  assert.deepEqual(sizes(60, 62, 64, 65, 67, 69, 71, 78), [17, 21, 34, 42]);
  const wide = [53, 55, 57, 59, 60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83, 84, 86, 88];
  assert.deepEqual(sizes(...wide), [21, 42]);
  assert.equal(songOf(file(wide.flatMap((p) => note(p))))!.lines[0].text.split(" ")[0], "4\u0323");
  assert.equal(fits({ tuning: [], skipped: 0, lines: [{ text: "1 × 2", notes: true }] }, 42), false);
});

test("names the chromatic kalimba for a tune that gets no tab", () => {
  const size = (from: number, to: number) => {
    const midi = readMidi(file(Array.from({ length: to - from + 1 }, (_, i) => note(from + i)).flat()));
    assert.equal(toSong(midi, midi.parts[0]), null);
    return chromaticFor(midi, midi.parts[0]);
  };
  assert.deepEqual([size(60, 88), size(53, 88), size(50, 88)], [34, 42, undefined]);
});

test("a tune too wide for 21 keys gives null", () => {
  assert.equal(songOf(file([40, 60, 80, 100].flatMap((p) => note(p)))), null);
});

test("refuses what it cannot read", () => {
  assert.throws(() => readMidi(new Uint8Array(text("<html> not a midi file"))), /not a MIDI file/);
  const good = file([...note(72), ...note(74)]);
  assert.throws(() => readMidi(good.slice(0, -6)), /damaged/);
  assert.throws(() => readMidi(file([...note(40, 96, 9)])), /only drums/);
});

test("takes the title from the file name, without any MIDI extension", () => {
  for (const [name, title] of [
    ["Tum_Hi_Ho.mid", "Tum Hi Ho"],
    ["Tum Hi Ho.mid.mid", "Tum Hi Ho"],
    ["Tum Hi Ho.mid (1).MIDI", "Tum Hi Ho (1)"],
    ["Op. 9 No. 2.kar", "Op. 9 No. 2"],
    ["No.Midnight.mid", "No.Midnight"],
    [".mid", "Untitled"],
  ]) assert.equal(titleOf(name), title);
});

test("the example of the website has words, a left hand, and needs no retuning", () => {
  const midi = readMidi(new Uint8Array(readFileSync(`${__dirname}/../example.mid`)));
  assert.deepEqual(midi.parts.map((p) => p.name), ["Melody", "Left hand"]);
  assert.equal(likelyMelody(midi).part, 0);
  const song = toSong(midi, midi.parts[0])!;
  assert.deepEqual([song.tuning, song.skipped, song.timing?.bpm], [[], 0, 100]);
  assert.deepEqual(song.lines.slice(0, 2).map((l) => l.text), ["Twinkle, twinkle, little star", "5 5 2° 2° | 3° 3° 2°"]);
});
