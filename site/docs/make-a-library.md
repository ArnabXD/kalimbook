---
title: Make a playlist
description: Make your own Kalimbook playlist, with an AI agent or by hand.
order: 5
---

A playlist is one JSON file. You can start from MIDI files, western notes (C4 D4 E4) or sargam (S R G).

## From MIDI files

Use the [playlist maker](/playlists/), on a phone or a computer:

1. Tap **Add MIDI files** and pick them. Your first song starts a playlist called "My songs", which you can rename.
2. Tap the play button next to each song to hear it. If you hear the wrong part, open the song and pick another one. Lyrics come along if the file has them.
3. Tap **Export file**, then [import the file](/docs/libraries/#import-a-file) in the app.

Your playlists and their MIDI files stay in that browser, so you can add songs later and export again. Keep the name, and the app replaces the old songs. **Import** opens an exported file, or any playlist file, in another browser.

To see only the songs your kalimba can play, pick 17, 21, 34 or 42 keys above the songs. Some need a few tines retuned first: tick **No retuning** to hide those. Exporting still includes every song. Tabs are written for 17 keys, or for 21 if a song needs the low tines. On a chromatic kalimba (34 or 42 keys), play a retuned note on its sharp or flat key. Songs that only a chromatic kalimba can play cannot be added yet.

Play every song to check it. Chords keep only their top note, and a song keeps the tempo it starts with. A recording of someone playing freely gives an untidy rhythm.

The other two ways need a computer's command line. If you get stuck, ask in the [Telegram group](https://telegram.dog/xdbotschat).

### Edit a MIDI file

If a song has wrong notes, or needs too many different ones, change them in the MIDI file. [signal](https://signalmidi.app/edit) is a free editor that works in the browser, without an account:

1. In the **File** menu (**☰** on a phone), tap **Open** and pick your file.
2. Change the notes, then **Save** under the same file name.
3. In the playlist maker, remove the old song and add the new file. The same file name keeps the song's star in the app.

On a computer, [MuseScore Studio](https://musescore.org) is free too, and shows the song as sheet music.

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
