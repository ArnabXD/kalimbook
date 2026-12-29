---
title: Publish a playlist
description: Put your kalimba playlist online for free, and share it with one link.
order: 6
---

Sending the file to a friend? They can [import it](/docs/libraries/#import-a-file), and you can skip this page. Publish it when you want to share a link, or send out new songs later.

You put the file on a free site, then share its address. Anyone with the address can open it, so publish only songs you have the right to share.

## Pick a site

| Site | Account | Edit later | Kept |
| --- | --- | --- | --- |
| [GitHub Gist](https://gist.github.com) | Yes | Yes | Until you delete it |
| [GitLab snippet](https://gitlab.com/-/snippets/new) | Yes | Yes | Until you delete it |
| [Pastebin](https://pastebin.com) | Only to edit | With an account | Until you delete it |
| [Catbox](https://catbox.moe) | No | No | Until nobody opens it for 2 years |
| [dpaste.com](https://dpaste.com) | No | No | 1 year at most |
| [paste.rs](https://paste.rs/web) | No | No | Not promised |

**Not sure?** Use GitHub Gist. A playlist of 16 short tunes is about 20 KB, so it fits on all of them. The smallest limits are 384 KB on paste.rs and 512 KB on Pastebin.

First, open your playlist in the [playlist maker](/playlists/) and tap **Copy as text**. That copies all of it, ready to paste. Only Catbox needs the file, so tap **Export file** for that one.

## GitHub Gist

1. Sign in and open [gist.github.com](https://gist.github.com).
2. Name the file `songs.json` and paste your playlist. Keep it the only file in the gist.
3. Create the gist. Secret gists work too: only people with the address find them.
4. Copy the address of the page and add `/raw` to the end:

<pre><code>https://gist.github.com/<wbr>&lt;user&gt;/&lt;id&gt;/raw</code></pre>

Don't copy the address behind the **Raw** button. It always gives the version you have now, so nobody would get your later changes.

## GitLab snippet

1. Sign in and open [a new snippet](https://gitlab.com/-/snippets/new).
2. Name the file `songs.json` and paste your playlist. Keep it the only file in the snippet.
3. Set the visibility to **Public**. The app can't open private snippets.
4. Create it, copy the address of the page and add `/raw` to the end:

<pre><code>https://gitlab.com/<wbr>-/snippets/<wbr>&lt;id&gt;/raw</code></pre>

## Pastebin

1. Open [pastebin.com](https://pastebin.com) and paste your playlist.
2. Set **Paste Expiration** to **Never**, and **Paste Exposure** to **Unlisted** or **Public**. The app can't open private pastes.
3. Create the paste, then put `raw/` before its id in the address:

<pre><code>https://pastebin.com/<wbr>raw/&lt;id&gt;</code></pre>

## Catbox

Catbox takes the file itself, so there is nothing to paste. You can't change the file later.

1. Open [catbox.moe](https://catbox.moe) and upload the file you exported.
2. Copy the address it gives you. It works as it is:

<pre><code>https://files.catbox.moe/<wbr>&lt;id&gt;.json</code></pre>

## dpaste.com

1. Open [dpaste.com](https://dpaste.com) and paste your playlist.
2. Set the expiry to **one year**. It starts at one day.
3. Create it, copy the address of the page and add `.txt` to the end:

<pre><code>https://dpaste.com/<wbr>&lt;id&gt;.txt</code></pre>

## paste.rs

Good for a quick share, but don't count on it to keep your playlist for long.

1. Open [paste.rs/web](https://paste.rs/web) and paste your playlist.
2. Submit it, and copy the address. If it ends in a dot and some letters, such as `.json`, remove that part:

<pre><code>https://paste.rs/<wbr>&lt;id&gt;</code></pre>

## Test and share it

1. In the app, open **Settings**, then **Song libraries**. Paste the address and tap **Add**.
2. Play a song or two.
3. Tap the library, then **Share**, and send the link. It opens Kalimbook with your playlist ready to add.

If the app says it is not a library file, open the address in a browser. You should see only the text of your file. If you see a normal web page, the `/raw`, `raw/` or `.txt` part is missing.

## Change it later

On Gist, GitLab and Pastebin, edit what you published and keep its address. People get the changes when they tap the library, then **Update**. It can take a few minutes to reach them.

A new address counts as a new library, and people lose their stars on the old songs. The same goes for a song's `id` in the file, so never change either.

## With a git repo

If you already use GitHub or Tangled, put the file at the top of a public repo as `songs.json`, on the `main` branch. Then share the repo's own address, such as `https://github.com/<user>/<repo>`.
