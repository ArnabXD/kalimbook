---
name: kalimba-library
description: Make, edit or check a song library (songs.json) for the Kalimbook app, and convert western notes (C4 D4 E4) or sargam (S R G) to 17-key kalimba tabs. Use when the user wants kalimba tabs, or wants to add songs to a Kalimba library or publish one.
---

# Making a Kalimba song library

A library for the Kalimbook app is one JSON file, `songs.json`, at a public URL. It holds data only, no code.

## Steps

The scripts are in the `scripts` folder next to this file. `<skill>` below is the folder that holds this file. They need [Bun](https://bun.sh) and nothing else. If `bun --version` fails, ask the user to install it.

1. Get the notation: from the user, or from a source you can read.
2. Save each song in its own temporary text file: only lyrics and notes, each lyric above its notes, without title or credits. Apply the key signature first (see Notes), because no script can notice a missing sharp or flat. Then convert the file with `bun <skill>/scripts/convert.ts`.
3. Add the result to `songs.json` in the user's folder, with an `id` and a `title`. Put credits at the start of `lines`, and leave out any you don't know. Keep the songs that are already there.
4. Run `bun <skill>/scripts/check.ts songs.json` until it passes.
5. List any song you left out and why. Ask the user to play each new song, because the check cannot hear a wrong octave.
6. If the user wants to publish it, they push the folder to a public git repo and add the raw address of `songs.json` in the app, under Settings, Playlists (Song libraries in version 0.3.1 and older):
   - Tangled: `https://tangled.org/<user>/<repo>/raw/main/songs.json`
   - GitHub: `https://raw.githubusercontent.com/<user>/<repo>/main/songs.json`

   To share it, give them this link, which opens the app with the library ready to add: `https://kalimbook.arnabxd.me/add/?url=<raw address>`

## Rules

- Which songs to add, and whether to publish them, is the user's choice.
- Never guess notes. If a line is unclear, leave the song out and tell the user.
- Run `check.ts` after every change. It uses the app's own reader, so a file that passes will load.

## Format

```json
{
  "name": "My songs",
  "songs": [
    {
      "id": "ode-to-joy",
      "title": "Ode to Joy",
      "url": "https://en.wikipedia.org/wiki/Ode_to_Joy",
      "tuning": [],
      "lines": [
        { "text": "Music" },
        { "text": "Ludwig van Beethoven" },
        { "text": "VERSE:" },
        { "text": "Main theme" },
        { "text": "3 3 4 5 | 5 4 3 2 | 1 1 2 3 | 3 2 2", "notes": true }
      ]
    }
  ]
}
```

| Field | Needed | Meaning |
| --- | --- | --- |
| `name` | yes | The library's name in the app's settings |
| `id` | yes | Text or whole number, unique in the file. Never change it: saved songs depend on it |
| `title` | yes | Shown in the list and searched first |
| `url` | no | Where the song came from, starting with `https://` |
| `tuning` | no | Tines to retune, such as `"4: F → F♯"` or `"7°: B → B♭"`. The note after the arrow is what the tine plays, one or two half steps away |
| `lines` | yes | The song from top to bottom. At least one line has `"notes": true` |
| `timing` | no | The rhythm, for **Play along**. See Timing |
| `octavesUnsure` | no | `true` if the source left out octave marks |
| `skipped` | no | How many notes are written as `×` because no tine plays them. The app lists the song and marks those notes |

Lines:

- Credits come first, as two lines each: a label (`Singer`, `Lyrics`, `Music`, `Movie`, `Album` or `Source`), then the name. For a folk tune, use `Music` and `Traditional`.
- A line in capitals that ends in a colon, such as `CHORUS:`, is a heading.
- A lyric goes right above the notes it is sung to.
- `"suspect": true` on a notes line asks the player to check its octave by ear.

## Timing

A song with `timing` gets a **Play along** button. Add it only when the source shows the rhythm, and never guess it. It works for any meter or taal:

```json
{
  "timing": { "bpm": 90, "cycle": [3, 3], "start": 120 },
  "lines": [{ "text": "1 | 2 3 1°", "notes": true, "ticks": [24, 24, 12, 36] }]
}
```

- `bpm`: beats a minute, from 20 to 400. The beat is the lower number of the time signature, so an eighth note in 6/8. In a taal it is the matra.
- `bpmUnsure`: `true` if the source shows the rhythm but no tempo, so `bpm` is a guess. The app says so.
- `cycle`: the beats in each group of one bar or taal. 4/4 is `[4]`, 3/4 is `[3]`, 6/8 and Dadra are `[3, 3]`, Jhaptal is `[2, 3, 2, 3]`, Teental is `[4, 4, 4, 4]`.
- `start`: how many ticks into the cycle the first note falls. Leave it out if the song starts on beat 1.
- `ticks`: on every notes line, one whole number for each note and each `×`: the time until the next note, rests included. A beat is 24 ticks, a half beat 12, a third of a beat 8. The most is 2400.

Write repeats out: `(x2)` is not allowed in a song with `timing`. Leave `timing` out for free rhythm or a song that changes meter.

## Notes

The keys are those of a 17-key kalimba in C, from low to high:

```
1 2 3 4 5 6 7   1° 2° 3° 4° 5° 6° 7°   1°° 2°° 3°°
C D E F G A B   C  D  E  F  G  A  B    C   D   E
C4              C5                     C6
```

Between notes you can use spaces, `|` for a bar, `…` for a hold and `(x2)` for a repeat. `°` is the degree sign, U+00B0. A 21-key kalimba has four low tines, written `4̣ 5̣ 6̣ 7̣` with a dot below; the app says when a song needs them. There is no `♯` in the notes: retune the tine with `tuning`.

To fit a song on these keys, move every note by the same number of half steps. Prefer the move that needs no retuning, then the one that sits nearest the middle. A song in another raga is playable if the tines are tuned to that raga: write each tine in `tuning`, as `"2: D → D♭"` for a tine a half step lower. Move a tine by two half steps at most, and keep the list short: every tine is work for the player. Never move single notes by an octave to make them fit.

`convert.ts` does this for you. It prints `tuning`, `skipped` and `lines`, ready for `songs.json`:

```bash
bun <skill>/scripts/convert.ts western song.txt
bun <skill>/scripts/convert.ts sargam song.txt
```

Letters like G and D mean different notes in the two notations, so find out which one the source uses.

Western notes can be written in two ways. Do not mix them in one line:

- With octave numbers: `C4 F#4 Bb4 C5`.
- With octave marks: `B- C D C+`. No mark is the middle octave, `-` is one lower and `+` one higher. Never put hyphens between notes.

Sharps and flats are `#` and `b`, or `♯` and `♭`. Take the key signature into account: in G major, write every F as `F#`. Chords are not supported, so keep only the melody. The script does not read note lengths: add `timing` and `ticks` afterwards.

If the script refuses a line, fix that line from the source. Do not guess.
