---
title: Install and update
description: How to install Kalimbook on Android or iPhone, which file to choose, and how to update.
order: 1
---

Kalimbook needs Android 7 or newer. It is not in the App Store, but you can [sideload it on an iPhone](#iphone).

## Install

1. On your phone, open the [latest release](https://github.com/ArnabXD/kalimbook/releases/latest).
2. Under **Assets**, tap the file whose name ends in **`arm64-v8a.apk`**. It fits almost every phone.
3. Open the downloaded file. If Android asks, allow your browser to install apps, then tap **Install**.

If it says the app can't be installed, get the file ending in **`universal.apk`** instead. It is a bigger download, but works on every phone.

## Which file?

| File ends in | For |
|---|---|
| `arm64-v8a.apk` | Almost every phone and tablet |
| `armeabi-v7a.apk` | Old or very cheap phones |
| `x86_64.apk`, `x86.apk` | Emulators and some Chromebooks |
| `universal.apk` | Any of the above |
| `unsigned.ipa` | iPhone and iPad, by [sideloading](#iphone) |

The other files are for developers.

## iPhone

For iOS 16.4 or newer. Kalimbook isn't in the App Store, so you install it with a sideloading tool that signs it with your own Apple ID. You need a computer to set the tool up.

1. Set up one of these, following its own guide: [SideStore](https://docs.sidestore.io/docs/intro), [AltStore Classic](https://faq.altstore.io/) or [Sideloadly](https://sideloadly.io/).
2. Download the file ending in **`unsigned.ipa`** from the [latest release](https://github.com/ArnabXD/kalimbook/releases/latest).
3. Install that file with the tool.

With a free Apple ID, Apple sets two limits:

- The app stops opening after 7 days unless the tool refreshes it. SideStore can do that on the phone; the other two need your computer.
- You can have only 3 sideloaded apps at a time.

These tools are made by other people. Read what they do with your Apple ID before you sign in.

On iPhone, a [shared library link](/docs/libraries/#share-a-library) opens a web page first. Tap **Open in Kalimbook** there.

## Update

Install the new file over the old app. On iPhone, use the same tool and Apple ID. Your songs stay. To see which version you have, open **Settings** and scroll to the bottom.

## First steps

Open **Settings** and choose 17 or 21 keys under **My kalimba**. Then [learn to read the tabs](/docs/reading-tabs/) or [tune your kalimba](/docs/tuner/).
