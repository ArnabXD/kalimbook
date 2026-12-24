<div align="center">

# Kalimbook

<img src="assets/icon.png" width="96" alt="">

Kalimba tabs and a tuner, for Android and iOS.<br>
No accounts, no ads, no tracking.

**[Website](https://kalimbook.arnabxd.me)** · **[Docs](https://kalimbook.arnabxd.me/docs/)**

<img src="docs/song.png" width="30%" alt="Ode to Joy as number tabs, with auto-scroll"> <img src="docs/keys.png" width="30%" alt="The keys the song uses, shown on a kalimba"> <img src="docs/tuner.png" width="30%" alt="The tuner hearing a note between two tines">

</div>

## Download

For Android 7 or newer. On iPhone, you can [sideload it](https://kalimbook.arnabxd.me/docs/#iphone).

1. On your phone, [download Kalimbook](https://github.com/ArnabXD/kalimbook/releases/latest/download/kalimbook.apk).
2. Open the downloaded file. If Android asks, allow your browser to install apps, then tap **Install**.

If it says the app can't be installed, open the [latest release](https://github.com/ArnabXD/kalimbook/releases/latest) and get the file ending in **`universal.apk`** instead. It is a bigger download, but works on every Android phone.

<details>
<summary>What are the other files?</summary>

| File ends in | For |
|---|---|
| `kalimbook.apk`, `arm64-v8a.apk` | Almost every phone and tablet. They are the same |
| `armeabi-v7a.apk` | Old or very cheap phones |
| `x86_64.apk`, `x86.apk` | Emulators and some Chromebooks |
| `universal.apk` | Any of the above |
| `unsigned.ipa` | iPhone and iPad, by [sideloading](https://kalimbook.arnabxd.me/docs/#iphone) |
| `sourcemap.map.gz`, `mapping.txt.gz`, Source code | Developers |

</details>

To update, install the new file over the old app. Your songs stay.

## What it does

- **Tabs you can read while playing:** large notes, auto-scroll, lyrics on or off.
- **Made for your kalimba:** 17 or 21 keys. It shows which tines a song uses and which ones to retune.
- **Tuner:** pluck a tine and see how far off it is.
- **Offline:** songs stay on your phone. Search by title, film, singer or lyrics.

## Songs

Kalimbook comes with seven public domain tunes. The rest come from **libraries**: a library is one JSON file, which you add in Settings → Song libraries by its URL or import from your phone. You can export any library to a file there too.

[Make your own library](https://kalimbook.arnabxd.me/docs/make-a-library/), by hand or with an AI agent. It can convert western notes and sargam.

Libraries are made and hosted by other people, who are responsible for what is in them.

## Build it

You need [Bun](https://bun.sh) and Android Studio or Xcode. Expo Go does not work.

```bash
bun install
bunx expo run:android   # or run:ios
```

Built with Expo and React Native. The website is in `site/`, and the agent skill that makes libraries is in `skills/`. Read [AGENTS.md](AGENTS.md) before changing the code.

## Help

Ask in the [Telegram group](https://telegram.dog/xdbotschat). If you like the app, [buy me a coffee](https://buymeacoffee.com/arnabxd).

## License

[MIT](LICENSE). The font is under the [Open Font License](assets/fonts/OFL.txt).
