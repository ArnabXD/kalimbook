---
title: Make a library
description: Make your own Kalimbook song library, with an AI agent or by hand.
order: 5
---

A library is one JSON file. You can start from MIDI files, western notes (C4 D4 E4) or sargam (S R G).

Share only songs you have the right to share. Lyrics and transcriptions have their own copyright, apart from the tune.

## From MIDI files

Use the [playlist maker](/playlists/), on a phone or a computer:

1. Tap **New playlist** and name it.
2. Pick your MIDI files. Open each song and tap **Listen**. If you hear the wrong part, pick another one. Lyrics come along if the file has them.
3. Tap **Export file**, then [import the file](/docs/libraries/#import-a-file) in the app.

Your playlists stay in that browser, so you can add songs later and export again. Keep the name, and the app replaces the old songs. **Import** opens an exported file, or any library file, in another browser.

Play every song to check it. Chords keep only their top note, and a song keeps the tempo it starts with. A recording of someone playing freely gives an untidy rhythm.

The other two ways need a computer's command line. If you get stuck, ask in the [Telegram group](https://telegram.dog/xdbotschat).

## With an AI agent

You need [Bun](https://bun.sh) and an agent such as Claude Code or Codex.

1. In an empty folder, install the skill:

   ```bash
   npx skills add https://github.com/ArnabXD/kalimbook/tree/main/skills/kalimba-library
   ```

2. Open your agent in that folder and paste this, with your own songs:

   ```text
   Make a kalimba library named "My songs" with the songs below.

   <paste western notes or sargam, or name the files that hold them>
   ```

3. [Publish it](#publish), then play every song. Agents make mistakes with octaves, and the check cannot hear them.

## By hand

Get the scripts:

```bash
git clone https://github.com/ArnabXD/kalimbook
cd kalimbook/skills/kalimba-library/scripts
```

Put the lyrics and notes of one song in a text file, then convert it. The converter moves the song to a key that fits a 17-key kalimba:

```bash
bun convert.ts western song.txt   # C4 D4 E4 or C D E
bun convert.ts sargam song.txt    # S R G
```

Put the result in your `songs.json`. The [format](https://github.com/ArnabXD/kalimbook/blob/main/skills/kalimba-library/SKILL.md#format) lists every field, and the app's own tunes are [an example](/songs.json). Then check the file with the same code the app uses:

```bash
bun check.ts path/to/songs.json
```

## Publish

See [Publish a playlist](/docs/publish/). Name the file `songs.json` if you put it in a git repo.
