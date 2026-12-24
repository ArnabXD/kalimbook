---
title: Make a library
description: Make your own Kalimbook song library, with an AI agent or by hand.
order: 5
---

This page is for people who are comfortable with a computer's command line. If that isn't you, ask in the [Telegram group](https://telegram.dog/xdbotschat).

A library is one JSON file, `songs.json`, at a public address. You can start from western notes (C4 D4 E4) or sargam (S R G).

Share only songs you have the right to share. Lyrics and transcriptions have their own copyright, apart from the tune.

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

Push `songs.json` to a public git repo, then [add the repo's address in the app](/docs/libraries/#add-a-library). Or copy the file to your phone and [import it](/docs/libraries/#import-a-file).

To let others add it with one link, see [Share a library](/docs/libraries/#share-a-library).

Never change a song's `id` or the file's address: saved songs depend on both.
