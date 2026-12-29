<div align="center">

# Kalimbook

<img src="assets/icon.png" width="96" alt="">

**Your thumbs have better things to do than scroll.**<br>Kalimba tabs that move by themselves while you play, and a tuner.<br>
Free, without ads, for Android and iPhone.

**[Website](https://kalimbook.arnabxd.me)** · **[Help](https://kalimbook.arnabxd.me/docs/)**

<img src="docs/song.png" width="30%" alt="Ode to Joy as number tabs, with auto-scroll"> <img src="docs/keys.png" width="30%" alt="The keys the song uses, shown on a kalimba"> <img src="docs/tuner.png" width="30%" alt="The tuner hearing a note between two tines">

</div>

## Download

For Android 7 or newer. Have an iPhone? [See below](#iphone).

1. On your phone, [download Kalimbook](https://github.com/ArnabXD/kalimbook/releases/latest/download/kalimbook.apk).
2. Open the downloaded file. If Android asks, allow your browser to install apps, then tap **Install**.

If it says the app can't be installed, open the [latest release](https://github.com/ArnabXD/kalimbook/releases/latest) and get the file ending in **`universal.apk`** instead. It is a bigger download, but works on every Android phone.

<details>
<summary>What are the other files?</summary>

| File ends in | For |
|---|---|
| `kalimbook.apk` | Almost every phone and tablet |
| `armeabi-v7a.apk` | Old or very cheap phones |
| `x86_64.apk`, `x86.apk` | Emulators and some Chromebooks |
| `universal.apk` | Any of the above |
| `unsigned.ipa` | iPhone and iPad, by [sideloading](https://kalimbook.arnabxd.me/docs/#iphone) |
| `sourcemap.map.gz`, `mapping.txt.gz`, Source code | Developers |

</details>

To update, install the new file over the old app. Your songs stay.

### iPhone

It works on iPhone too, but it isn't in the App Store, so you need a computer to set it up. You can install it through SideStore, AltStore or Sideloadly: [follow the iPhone steps](https://kalimbook.arnabxd.me/docs/#iphone).

## What it does

- **Tabs that scroll.** The song moves by itself while you play. Show the lyrics, or hide them.
- **Play along.** Pluck each note as it reaches the line. Slow the song to 75% or 50% while you learn.
- **Your keys.** See which tines a song uses on your 17 or 21 keys, and which to retune first.
- **A tuner.** Pluck a tine, and it tells you which way to tap it.
- **Works offline.** Your songs stay on your phone. You can also search by a line of the lyrics.

## Songs

You start with 16 public domain tunes, and Play along works with all of them. Some you already know: *Twinkle, Twinkle, Little Star*, *Ode to Joy*, *Jingle Bells*, *Frère Jacques*, *Mary Had a Little Lamb*, *London Bridge Is Falling Down* and *Au clair de la lune*. Nine more, from *Brahms’ Lullaby* to Schubert’s *An die Musik*, come from the [OpenScore Lieder Corpus](https://github.com/OpenScore/Lieder), which volunteers typed in and released under CC0. Thank you!

Anyone can put more songs together in a playlist and share it. If a friend sends you a link to one, open it and tap **Add**. [More about adding songs](https://kalimbook.arnabxd.me/docs/libraries/)

You can also [make your own playlist](https://kalimbook.arnabxd.me/docs/make-a-library/). It is one JSON file, written by hand or by an AI agent, which can convert western notes and sargam for you.

Playlists are made and hosted by other people, who are responsible for what is in them.

## Build it

You need [Bun](https://bun.sh) and Android Studio or Xcode. Expo Go does not work.

```bash
bun install
bunx expo run:android   # or run:ios
```

Built with Expo and React Native. The website is in `site/`, and the agent skill that makes playlists is in `skills/`. Read [AGENTS.md](AGENTS.md) before changing the code.

## Help

Ask in the [Telegram group](https://telegram.dog/xdbotschat). If you like the app, [buy me a coffee](https://buymeacoffee.com/arnabxd).

## License

[MIT](LICENSE). The font is under the [Open Font License](assets/fonts/OFL.txt).
