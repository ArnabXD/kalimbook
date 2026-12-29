---
title: Add more songs
description: Add, share, import, export, update and remove playlists in Kalimbook.
order: 4
---

A playlist is a collection of songs that someone put together. Kalimbook comes with one, with 16 tunes. You can add as many as you like.

Playlists are made and hosted by other people, who are responsible for what is in them.

You find them under **Settings**, then **Playlists**. Tap a playlist to see its songs. Version 0.3.1 and older call this **Song libraries**.

## Add a playlist

**Someone sent you a Kalimbook link?** Tap it. The app asks if you want the songs, and shows where they come from. Tap **Add**, or **Not now**. If a web page opens instead, tap **Open in Kalimbook** there. Links need version 0.2.0 or newer.

**You have a web address?**

1. Open **Settings**, then **Playlists**.
2. Paste the playlist's address and tap **Add**.

Paste the address just as you got it. If it doesn't work, ask the person who shared it. These work:

- Any address that gives the playlist file itself, often ending in `.json`
- A GitHub or Tangled repo with `songs.json` at the top of its `main` branch: `https://github.com/<user>/<repo>`
- The page of a file in such a repo

## Share a playlist

In **Playlists**, tap a playlist, then **Share**. The link opens Kalimbook with that playlist ready to add. People without the app see a page where they can download it. Imported playlists have no address, so [export](#export-a-file) those, or [publish them](/docs/publish/).

You can also write the link yourself, for a README or a post. Put the playlist's address after `?url=`:

<pre><code>https://kalimbook.arnabxd.me/<wbr>add/?url=<wbr>https://github.com/<wbr>&lt;user&gt;/&lt;repo&gt;</code></pre>

If the address has a `&`, `#` or `%` in it, use **Share** instead, which encodes it.

## Import a file

If someone sent you the playlist as a file, save it on your phone. Then tap **Import from file** and pick it. If you import another file with the same playlist name, the app asks before it replaces the first one.

## Export a file

Tap a playlist, then **Export**, and pick a folder. The file has all of its songs, but not your stars. You can import it on another phone, or put it on the web and add its address.

## Update or remove

Playlists don't update by themselves. Tap a playlist, then **Update**, to get its new songs. To update an imported one, import its new file.

To remove one, tap it, then **Remove**. The app asks first, then takes its songs off your phone. Your stars are kept, and show again if you add the same address back, or import a file with the same playlist name. To get the app's own tunes back, add `https://kalimbook.arnabxd.me/songs.json`.

## Make your own

[Turn MIDI files into a playlist](/playlists/), or see [the other ways to make one](/docs/make-a-library/).
