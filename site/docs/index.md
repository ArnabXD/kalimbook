---
title: Install and update
description: How to install Kalimbook on Android or iPhone, which file to choose, and how to update.
order: 1
---

You need a phone with Android 7 or newer. Have an iPhone? [Go to the iPhone steps](#iphone).

## Install

1. On your phone, [download Kalimbook](https://github.com/ArnabXD/kalimbook/releases/latest/download/kalimbook.apk).
2. Open the downloaded file.
3. If Android asks, allow your browser to install apps. Then tap **Install**.

**Why does Android warn me?** It does that for apps that don't come from the Play Store, and Kalimbook isn't there. It is made by [ArnabXD](https://github.com/ArnabXD), and [its code](https://github.com/ArnabXD/kalimbook) is public, so anyone can check what it does. Only download it from this site or its GitHub page.

**It says the app can't be installed?** Your phone may need the version that works on every Android phone. Open the [list of files](https://github.com/ArnabXD/kalimbook/releases/latest), scroll down to **Assets**, and tap the one ending in **`universal.apk`**. It is a bigger download.

## First steps

1. Open **Settings → My kalimba** and choose 17, 21, 34 or 42 keys. 34 and 42 are chromatic kalimbas. Does the picture there not match yours? Change the [longest tine](/docs/reading-tabs/#if-your-kalimba-looks-different). If yours is not in C, also choose [the note tine 1 plays](/docs/tuner/#a-kalimba-in-another-key).
2. [Tune your kalimba](/docs/tuner/).
3. Pick a song and [learn to read the tabs](/docs/reading-tabs/).

## iPhone

This takes more work than on Android. Kalimbook isn't in the App Store, so you install it yourself with a helper tool. That is called sideloading. You need a computer, an Apple ID, and iOS 16.4 or newer.

1. Set up one of these tools, following its own guide: [SideStore](https://docs.sidestore.io/docs/intro), [AltStore Classic](https://faq.altstore.io/) or [Sideloadly](https://sideloadly.io/).
2. On your iPhone, tap [Add to SideStore](sidestore://source?url=https%3A%2F%2Fkalimbook.arnabxd.me%2Faltstore.json) or [Add to AltStore](altstore://source?url=https%3A%2F%2Fkalimbook.arnabxd.me%2Faltstore.json). Then install Kalimbook from there.
3. Using Sideloadly? Download the file ending in **`unsigned.ipa`** from the [latest release](https://github.com/ArnabXD/kalimbook/releases/latest) on your computer, and install that.
4. If iOS says **Untrusted Developer**, open **Settings → General → VPN & Device Management**, tap your Apple ID, then **Trust**.
5. If iOS asks for Developer Mode, turn it on in **Settings → Privacy & Security → Developer Mode**. The phone restarts.

Apple sets two limits for a free Apple ID:

- The app stops opening after 7 days unless the tool refreshes it. SideStore can do that on the phone; the other two need your computer.
- You can have only 3 sideloaded apps at a time.

These tools are made by other people. Read what they do with your Apple ID before you sign in.

On iPhone, a [shared playlist link](/docs/libraries/#share-a-playlist) opens a web page first. Tap **Open in Kalimbook** there.

## Update

[Download Kalimbook](https://github.com/ArnabXD/kalimbook/releases/latest/download/kalimbook.apk) again and install it over the old app. Your songs stay. On iPhone, SideStore and AltStore show the update themselves. With Sideloadly, install the new file with the same Apple ID as before. To see which version you have, open **Settings** and scroll to the bottom.

## All the files

You only need this if you want to pick a file yourself from the [list of files](https://github.com/ArnabXD/kalimbook/releases/latest).

| File ends in | For |
|---|---|
| `kalimbook.apk` | Almost every phone and tablet |
| `universal.apk` | Every Android phone |
| `armeabi-v7a.apk` | Old or very cheap phones |
| `x86_64.apk`, `x86.apk` | Emulators and some Chromebooks |
| `unsigned.ipa` | [iPhone and iPad](#iphone) |

The other files are for developers.
