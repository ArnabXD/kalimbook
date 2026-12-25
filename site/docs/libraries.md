---
title: Add more songs
description: Add, share, import, export, update and remove song libraries in Kalimbook.
order: 4
---

A library is a collection of songs that someone put together. Kalimbook comes with one, with seven well-known tunes. You can add as many as you like.

Libraries are made and hosted by other people, who are responsible for what is in them.

## Add a library

**Someone sent you a Kalimbook link?** Tap it. The app opens with the address filled in, and you tap **Add**. If a web page opens instead, tap **Open in Kalimbook** there. Links need version 0.2.0 or newer.

**You have a web address?**

1. Open **Settings**, then **Song libraries**.
2. Paste the library's address and tap **Add**.

Paste the address just as you got it. If it doesn't work, ask the person who shared it. These work:

- Any address that gives the library file itself, often ending in `.json`
- A GitHub or Tangled repo with `songs.json` at the top of its `main` branch: `https://github.com/<user>/<repo>`
- The page of a file in such a repo

## Share a library

In **Song libraries**, tap **Share** under a library. The link opens Kalimbook with that library ready to add. People without the app see a page where they can download it. Imported libraries have no address, so [export](#export-a-file) those instead.

You can also write the link yourself, for a README or a post. Put the library's address after `?url=`:

<pre><code>https://kalimbook.arnabxd.me/<wbr>add/?url=<wbr>https://github.com/<wbr>&lt;user&gt;/&lt;repo&gt;</code></pre>

If the address has a `&`, `#` or `%` in it, use **Share** instead, which encodes it.

## Import a file

If someone sent you the library as a file, save it on your phone. Then tap **Import from file** and pick it. You can [edit](/docs/edit-songs/) the songs of an imported library, because it is only on your phone.

If you already have a library with that name, the app asks: **Replace** drops the one on your phone, edits included, and **Keep both** adds the new one with a number after its name.

## Export a file

Tap **Export** under any library and pick a folder. The file has all of its songs, but not your stars. You can import it on another phone, or put it on the web and add its address.

## Update or remove

Libraries don't update by themselves. Tap **Update** under a library to get its new songs. To update an imported one, import its new file.

**Remove** takes its songs off your phone. Your stars are kept, and show again if you add the same address back, or import a file with the same library name.

## My songs

When you [write a song](/docs/edit-songs/#write-a-new-song), [edit one](/docs/edit-songs/) or [make a tab from a recording](/docs/make-a-tab/), the app saves it in a library called **My songs**. It works like an imported library: you can export it, and **Remove** takes its songs off your phone. Importing a file named "My songs" asks before it replaces it.

## From a recording

No tab for a song? Kalimbook can [make one from a recording](/docs/make-a-tab/) with a singer. It is a draft, saved in **My songs**.

## Make your own

See [Make a library](/docs/make-a-library/). It takes some computer skills.
