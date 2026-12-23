<div align="center">

# Kalimbook

<img src="assets/icon.png" width="96" alt="">

Kalimba tabs and a tuner, for Android and iOS.<br>
No accounts, no ads, no tracking.

<img src="docs/song.png" width="30%" alt="Ode to Joy as number tabs, with auto-scroll"> <img src="docs/keys.png" width="30%" alt="The keys the song uses, shown on a kalimba"> <img src="docs/tuner.png" width="30%" alt="The tuner showing A3 in tune">

</div>

## What it does

- **Tabs you can read while playing:** large notes, auto-scroll, lyrics on or off.
- **Made for your kalimba:** 17 or 21 keys. It shows which tines a song uses and which ones to retune.
- **Tuner:** pluck a tine and see how far off it is.
- **Offline:** songs stay on your phone. Search by title, film, singer or lyrics.

## Songs

Kalimbook comes with seven public domain tunes. The rest come from **libraries**: a library is one JSON file at a URL, which you add in Settings → Song libraries.

[Make your own library](https://tangled.org/arnabxd.bsky.social/kalimba-notes), by hand or with an AI agent. It can convert western notes and sargam.

Libraries are made and hosted by other people, who are responsible for what is in them.

## Build it

You need [Bun](https://bun.sh) and Android Studio or Xcode. Expo Go does not work.

```bash
bun install
bunx expo run:android   # or run:ios
```

Built with Expo and React Native. Read [AGENTS.md](AGENTS.md) before changing the code.

## Help

Ask in the [Telegram group](https://telegram.dog/xdbotschat). If you like the app, [buy me a coffee](https://buymeacoffee.com/arnabxd).

## License

[MIT](LICENSE). The font is under the [Open Font License](assets/fonts/OFL.txt).
