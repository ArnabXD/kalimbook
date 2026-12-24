---
title: Song libraries
description: Add, share, import, export, update and remove song libraries in Kalimbook.
order: 4
---

A library is one file that holds songs, on the web or on your phone. Kalimbook comes with one, with seven public domain tunes.

Libraries are made and hosted by other people, who are responsible for what is in them.

## Add a library

1. Open **Settings**, then **Song libraries**.
2. Paste the library's address and tap **Add**.

If someone sent you a Kalimbook link, tap it. The app opens with the address filled in, and you tap **Add**. Links need a version newer than 0.1.0.

The address can be:

- A GitHub or Tangled repo with `songs.json` at the top of its `main` branch: `https://github.com/<user>/<repo>`
- The page of a file in such a repo
- Any other address that gives the raw file

## Share a library

In **Song libraries**, tap **Share** under a library. The link opens Kalimbook with that library ready to add. People without the app see a page where they can download it. Imported libraries have no address, so [export](#export-a-file) those instead.

You can also write the link yourself, for a README or a post. Put the library's address after `?url=`:

<pre><code>https://kalimbook.arnabxd.me/<wbr>add/?url=<wbr>https://github.com/<wbr>&lt;user&gt;/&lt;repo&gt;</code></pre>

If the address has a `&`, `#` or `%` in it, use **Share** instead, which encodes it.

## Import a file

If the library's file is on your phone, tap **Import from file** and pick it. Importing another file with the same library name replaces the first one.

## Export a file

Tap **Export** under any library and pick a folder. The file has all of its songs, but not your stars. You can import it on another phone, or put it on the web and add its address.

## Update or remove

Libraries don't update by themselves. Tap **Update** under a library to get its new songs. To update an imported one, import its new file.

**Remove** takes its songs off your phone. Your stars are kept, and show again if you add the same address back, or import a file with the same library name.

## Make your own

See [Make a library](/docs/make-a-library/).
