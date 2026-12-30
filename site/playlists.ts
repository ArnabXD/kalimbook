import { type LibraryFile, parseLibrary, type Song, TICKS_PER_BEAT } from "../skills/kalimba-library/scripts/library";
import { KALIMBA_TINES, parseTuning, semitone, songCount, tineCount, tokenizeNoteLine } from "../src/songs";
import { chromaticFor, fits, type Keys, likelyMelody, readMidi, titleOf, toSong } from "./midi";
import { keepFile, keptFile, openFiles } from "./sources";
import { kalimbaSound } from "./sound";

type Playlist = LibraryFile & { key: string };

const $ = <T extends HTMLElement>(selector: string, root: ParentNode = document) => root.querySelector<T>(selector)!;
const list = $("#playlists");
const nameInput = $<HTMLInputElement>("#name");
const midiFiles = $<HTMLInputElement>("#files");
const libraryFiles = $<HTMLInputElement>("#import");
const copy = $<HTMLButtonElement>("#copy");
const exportButton = $<HTMLButtonElement>("#export");
const songList = $("#songs");
const filter = $<HTMLSelectElement>("#filter");
const noRetuning = $<HTMLInputElement>("#no-retuning");
const songOf = new WeakMap<Element, Song>();
const next = $("#next");
const status = $("#status");
const importProblems = $("#import-problems");
const saveProblems = $("#save-problems");
const fileProblems = $("#file-problems");
const reading = $("#reading");
/** Where files can be added. */
const filePlaces = [midiFiles.parentElement!, libraryFiles.parentElement!, $("#sample")];

const PREFIX = "playlist:";
const LAST_OPEN = "last-playlist";
let playlists: Playlist[] = [];
let current: Playlist | undefined;
/** The MIDI file of a song, to pick another part. */
type Source = { bytes: Uint8Array; part: number };
const sources = new WeakMap<Song, Source>();
const sourceKey = (playlist: { key: string }, song: Song) => `${playlist.key}/${song.id}`;

/** The songs this page has shown. Undo can bring back any of them, also one that came from another tab. */
const shown = new Set<string>();

/** Reads the storage, so it has what other tabs just saved. Throws if a playlist is damaged. */
function neededSources() {
  const needed = new Set(shown);
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(PREFIX)) continue;
    const { songs } = JSON.parse(localStorage.getItem(key)!) as LibraryFile;
    for (const song of songs) needed.add(sourceKey({ key }, song));
  }
  return needed;
}

const keepSource = (playlist: Playlist, song: Song, { bytes, part }: Source) =>
  keepFile(sourceKey(playlist, song), { bytes, part });

async function sourceOf(playlist: Playlist, song: Song) {
  if (!sources.has(song)) {
    const kept = await keptFile(sourceKey(playlist, song));
    if (kept) sources.set(song, kept);
  }
  return sources.get(song);
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, ...content: (string | Node)[]) => {
  const element = document.createElement(tag);
  element.className = className;
  element.append(...content);
  if (element instanceof HTMLButtonElement) element.type = "button";
  return element;
};

/** Shows a message until it is dismissed or something else is done. */
function tell(place: HTMLElement, heading: string, ...content: Node[]) {
  const close = make("button", "quiet", "Dismiss");
  close.onclick = () => place.replaceChildren();
  place.replaceChildren(make("div", "notice", make("b", "", heading), ...content, close));
}

const complain = (place: HTMLElement, heading: string, details: string[] = []) =>
  tell(place, heading, ...details.map((text) => make("p", "", text)));

/** A short line about what was just done, with a button for what can follow. */
function say(text: string, action?: string, act?: () => void, label = action) {
  status.textContent = text;
  if (!action) return;
  const button = make("button", "quiet", action);
  button.ariaLabel = label!;
  button.onclick = act!;
  status.append(" ", button);
  return button;
}

/** What the last action said no longer matters. */
function clearMessages() {
  for (const place of [importProblems, saveProblems, fileProblems, next, status]) place.replaceChildren();
}

const fileText = ({ name, songs }: Playlist) => JSON.stringify({ name, songs });

/** Reads the playlists, and keeps the ones that did not change. Returns how many are damaged. */
function load() {
  let damaged = 0;
  playlists = Object.keys(localStorage)
    .filter((key) => key.startsWith(PREFIX))
    .sort()
    .flatMap((key) => {
      const text = localStorage.getItem(key)!;
      const same = playlists.find((p) => p.key === key);
      if (same && fileText(same) === text) return same;
      try {
        const { name, songs } = JSON.parse(text);
        if (typeof name === "string" && Array.isArray(songs)) return { name, songs, key };
      } catch {}
      damaged++;
      return [];
    });
  for (const p of playlists) for (const song of p.songs) shown.add(sourceKey(p, song));
  return damaged;
}

// shortcut: localStorage holds about 5 MB, some 1,500 songs. Move to IndexedDB if people fill it.
/** Returns whether it worked. */
function save(playlist: Playlist) {
  try {
    localStorage.setItem(playlist.key, fileText(playlist));
    return true;
  } catch {
    complain(saveProblems, "This change is not saved", [
      "Your browser's storage is full or turned off. Export the playlist to keep it.",
    ]);
    return false;
  }
}

/** The app replaces a library with another of the same name, so no two playlists share one. */
function freeName(name: string, self?: Playlist) {
  let free = name;
  for (let n = 2; playlists.some((p) => p !== self && p.name === free); n++) free = `${name} ${n}`;
  return free;
}

function create(name: string, songs: Song[] = []) {
  current = { key: `${PREFIX}${Date.now()}-${crypto.randomUUID()}`, name: freeName(name), songs };
  playlists.push(current);
  save(current);
  return current;
}

/** Deletes a playlist, and offers to bring it back. */
function discard(playlist: Playlist, done: string) {
  localStorage.removeItem(playlist.key);
  playlists.splice(playlists.indexOf(playlist), 1);
  if (current === playlist) current = playlists[0];
  show();
  say(done, "Undo", () => {
    clearMessages();
    playlist.name = freeName(playlist.name);
    playlists.push(playlist);
    playlists.sort((a, b) => (a.key < b.key ? -1 : 1));
    current = playlist;
    save(playlist);
    show();
    // Not the name field, which would open the keyboard of a phone.
    $("#heading").focus();
  }, `Undo deleting ${playlist.name}`)!.focus();
}

/** What to know about a song before opening it. */
const briefOf = ({ tuning, skipped, lines }: Song) =>
  [
    // Only the low tines have a dot below.
    lines.some((l) => l.notes && l.text.includes("\u0323")) && "Needs 21 keys",
    tuning.length && `Retune ${tineCount(tuning.length)}`,
    skipped && `${skipped} note${skipped === 1 ? "" : "s"} missing`,
  ].filter(Boolean).join(", ");

type Heard = { mark: HTMLElement; tine: string | null; ms: number };
let sound: ReturnType<typeof kalimbaSound> | undefined;
let stopPlaying = () => {};

// Playing scrolls to the note, until the visitor scrolls away from it.
let follow = false;
let followed = 0;
const stopFollowing = () => { follow = false; };
addEventListener("wheel", stopFollowing, { passive: true });
addEventListener("touchmove", stopFollowing, { passive: true });
addEventListener("keydown", (e) => {
  if (/^(Arrow|Page|Home|End|Tab)/.test(e.key)) stopFollowing();
});
// A press on the page itself is one on its scroll bar.
addEventListener("pointerdown", (e) => {
  if (e.target === document.documentElement) stopFollowing();
});

function keepInView(mark: HTMLElement) {
  if (!follow || !mark.closest("details")!.open) return;
  const { top, bottom } = mark.getBoundingClientRect();
  // Once for each row of notes, or fast notes would keep restarting the scroll.
  if (mark.offsetTop === followed || (top > 180 && bottom < innerHeight - 40)) return;
  followed = mark.offsetTop;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  mark.scrollIntoView({ block: "center", behavior: calm ? "instant" : "smooth" });
}

function play(song: Song, notes: Heard[], button: HTMLElement) {
  stopPlaying();
  sound ??= kalimbaSound();
  sound.audio.resume();
  const { ring } = sound;
  const tuned = new Map(parseTuning(song.tuning).map((t) => [t.label, t.semitones]));
  let timer: ReturnType<typeof setTimeout>;
  let i = 0;
  follow = true;
  followed = 0;
  let at = performance.now() + 100;
  const unmark = () => notes[i - 1]?.mark.classList.remove("on");
  stopPlaying = () => {
    clearTimeout(timer);
    unmark();
    button.ariaPressed = "false";
    stopPlaying = () => {};
  };
  const step = () => {
    unmark();
    if (i === notes.length) return stopPlaying();
    const { mark, tine, ms } = notes[i++];
    mark.classList.add("on");
    keepInView(mark);
    const place = tine ? (KALIMBA_TINES as readonly string[]).indexOf(tine) : -1;
    if (tine) ring(semitone(tine) + (tuned.get(tine) ?? 0), 0.8, place < 0 ? 0 : (place - 8) / 14);
    // From the planned time, so small delays do not add up.
    at += ms;
    timer = setTimeout(step, at - performance.now());
  };
  timer = setTimeout(step, 100);
  button.ariaPressed = "true";
}

function songItem(playlist: Playlist, song: Song) {
  const item = $<HTMLTemplateElement>("#song").content.firstElementChild!.cloneNode(true) as HTMLElement;
  songOf.set(item, song);
  const details = $<HTMLDetailsElement>("details", item);
  const title = $<HTMLInputElement>(".title", item);
  const part = $<HTMLSelectElement>(".part", item);
  const summary = $("summary", item);
  const listen = $<HTMLButtonElement>(".play", item);
  let notes: Heard[] = [];

  const showRow = () => {
    $(".song-title", item).textContent = song.title;
    listen.ariaLabel = `Listen to ${song.title}`;
    $(".remove", item).ariaLabel = `Remove ${song.title}`;
    $(".brief", item).textContent = briefOf(song);
  };
  const showSong = () => {
    if (listen.ariaPressed === "true") stopPlaying();
    $(".facts", item).textContent = [
      song.tuning.length ? `Tune ${song.tuning.join(", ")}.` : "No retuning needed.",
      song.skipped ? `${song.skipped} ${song.skipped === 1 ? "note is" : "notes are"} not on a 17-key kalimba, shown as ×.` : "",
      song.timing ? "" : "The app cannot play along with this song, because its beat changes.",
      song.timing?.bpmUnsure ? "The file has no speed, so we guessed one." : "",
    ].filter(Boolean).join(" ");
    notes = [];
    const tick = song.timing && 60_000 / song.timing.bpm / TICKS_PER_BEAT;
    $(".preview", item).replaceChildren(
      ...song.lines.map((line) => {
        if (!line.notes) return make("p", "", line.text);
        let i = 0;
        return make("p", "n", ...tokenizeNoteLine(line.text).map(({ type, value }) => {
          if (type !== "note" && type !== "skip") return value;
          const mark = make("span", "", value);
          // Without a rhythm, every note is as long.
          notes.push({ mark, tine: type === "note" ? value : null, ms: tick ? line.ticks![i++] * tick : 450 });
          return mark;
        }));
      }),
    );
  };
  showRow();
  // A playlist can hold hundreds of songs, so their notes are drawn when first opened or played.
  details.ontoggle = () => {
    if (!details.open) item.scrollIntoView({ block: "nearest" });
    else {
      if (!notes.length) showSong();
      showParts();
    }
  };
  listen.onclick = () => {
    if (listen.ariaPressed === "true") return stopPlaying();
    if (!notes.length) showSong();
    play(song, notes, listen);
  };

  title.value = song.title;
  title.onchange = () => {
    song.title = title.value = title.value.trim() || song.title;
    showRow();
    save(playlist);
  };

  const showParts = async () => {
    const source = await sourceOf(playlist, song);
    if (!source) return;
    $(".edit", item).hidden = false;
    if (part.options.length) return;
    const midi = readMidi(source.bytes);
    if (midi.parts.length < 2) return;
    const converted = midi.parts.map((p) => toSong(midi, p));
    part.append(
      ...midi.parts.map((p, i) => {
        const option = new Option(`${p.name} (${p.notes.length} notes${converted[i] ? "" : ", does not fit 21 keys"})`, String(i));
        option.disabled = !converted[i];
        return option;
      }),
    );
    part.value = String(source.part);
    part.parentElement!.hidden = false;
    part.onchange = () => {
      source.part = Number(part.value);
      delete song.timing;
      Object.assign(song, converted[source.part]);
      showRow();
      showSong();
      save(playlist);
      keepSource(playlist, song, source);
    };
  };

  const move = (button: HTMLElement, by: -1 | 1) => {
    // Its Undo knows the place by number.
    $(".gone", songList)?.remove();
    const at = playlist.songs.indexOf(song);
    const other = by < 0 ? item.previousElementSibling : item.nextElementSibling;
    if (!other) return;
    playlist.songs.splice(at, 1);
    playlist.songs.splice(at + by, 0, song);
    save(playlist);
    if (by < 0) other.before(item);
    else other.after(item);
    // At either end, the button that was pressed is hidden.
    (button.checkVisibility() ? button : $(by < 0 ? ".down" : ".up", item)).focus();
    say(`"${song.title}" is now song ${at + by + 1} of ${playlist.songs.length}.`);
  };
  const up = $(".up", item);
  const down = $(".down", item);
  up.onclick = () => move(up, -1);
  down.onclick = () => move(down, 1);

  $(".remove", item).onclick = () => {
    clearMessages();
    if (listen.ariaPressed === "true") stopPlaying();
    const at = playlist.songs.indexOf(song);
    playlist.songs.splice(at, 1);
    save(playlist);
    const undo = make("button", "quiet", "Undo");
    undo.ariaLabel = `Undo removing ${song.title}`;
    const gone = make("li", "gone", make("span", "", `Removed "${song.title}"`), undo);
    undo.onclick = () => {
      playlist.songs.splice(at, 0, song);
      save(playlist);
      gone.replaceWith(item);
      showCounts();
      summary.focus();
    };
    // One undo at a time, so a song always goes back to its place.
    $(".gone", songList)?.remove();
    item.replaceWith(gone);
    showCounts();
    undo.focus();
  };
  return item;
}

const countOf = (count: number) => [String(count), make("span", "sr-only", count === 1 ? " song" : " songs")];

/** What depends on how many songs there are. The rows stay, so open songs stay open. */
function showCounts() {
  const count = current?.songs.length ?? 0;
  const mine = list.querySelector("[aria-current] .count");
  mine?.replaceChildren(...countOf(count));
  copy.disabled = exportButton.disabled = count === 0;
  $("#sample").hidden = count > 0;
  $("#share").hidden = count === 0;
  $(".drop").classList.toggle("slim", count > 0);
  $(".filter").hidden = count === 0;
  const fitting = songList.querySelectorAll("li:not([hidden], .gone)").length;
  $("#fitting").textContent = filter.value ? `${fitting} of ${songCount(count)}` : "";
}

function applyFilter() {
  const keys = Number(filter.value) as Keys | 0;
  // A chromatic kalimba never needs it.
  $(".no-retuning").hidden = keys !== 17 && keys !== 21;
  const untuned = noRetuning.checked && keys < 34;
  for (const item of songList.children) {
    const song = songOf.get(item);
    (item as HTMLElement).hidden = keys !== 0 && song !== undefined && (!fits(song, keys) || (untuned && song.tuning.length > 0));
  }
  // Moving a song past hidden ones would look like nothing happened.
  songList.classList.toggle("filtered", keys !== 0);
  showCounts();
}
filter.onchange = noRetuning.onchange = () => {
  stopPlaying();
  $(".gone", songList)?.remove();
  applyFilter();
};

function showList() {
  const wasFocused = list.contains(document.activeElement);
  list.hidden = playlists.length === 0;
  list.replaceChildren(
    ...playlists.map((p) => {
      const button = make("button", "", make("span", "label", p.name), make("span", "count", ...countOf(p.songs.length)));
      if (p === current) button.setAttribute("aria-current", "true");
      button.onclick = () => {
        clearMessages();
        current = p;
        show();
        // The list stays in view, so this can be far down the songs of another playlist.
        const editor = $(".editor");
        if (editor.getBoundingClientRect().top < 0) editor.scrollIntoView();
      };
      return button;
    }),
  );
  const chosen = list.querySelector<HTMLElement>("[aria-current]");
  if (wasFocused) chosen?.focus();
  // On a phone the playlists are a row that scrolls sideways.
  if (chosen) list.scrollLeft = chosen.offsetLeft - list.offsetLeft - 16;
  // On a wide screen the list is sticky, so offsets count from it.
  if (chosen) list.scrollTop = chosen.offsetTop - 16;
  $(".intro b").hidden = playlists.length > 0;
}

function show() {
  stopPlaying();
  showList();
  $("#heading").hidden = $(".editor-top").hidden = !current;
  if (current) {
    nameInput.value = $("#heading").textContent = current.name;
    try {
      localStorage.setItem(LAST_OPEN, current.key);
    } catch {}
  }
  const playlist = current;
  songList.replaceChildren(...(playlist ? playlist.songs.map((song) => songItem(playlist, song)) : []));
  applyFilter();
}

function take(input: HTMLInputElement) {
  const files = [...input.files!];
  // Lets the same file be picked again.
  input.value = "";
  return files;
}

/** Reads each file, shows how far it is, and says next to the button which ones fail. */
async function readFiles(files: File[], place: HTMLElement, read: (file: File) => Promise<void>) {
  clearMessages();
  const failed: string[] = [];
  const focused = document.activeElement as HTMLElement | null;
  // One batch at a time. Not `disabled`: a file dropped on a disabled input would replace the page.
  for (const place of filePlaces) place.inert = true;
  const start = performance.now();
  for (const [i, file] of files.entries()) {
    // A few files are done before anyone could read this.
    if (performance.now() - start > 300) {
      reading.hidden = false;
      $("span", reading).textContent = `Reading file ${(i + 1).toLocaleString("en")} of ${files.length.toLocaleString("en")}…`;
      $<HTMLProgressElement>("progress", reading).value = i / files.length;
    }
    try {
      // Waiting for the file also lets the browser draw.
      await read(file);
    } catch (e) {
      failed.push(`${file.name}: ${(e as Error).message}`);
    }
  }
  reading.hidden = true;
  for (const place of filePlaces) place.inert = false;
  if (document.activeElement === document.body) focused?.focus({ preventScroll: true });
  if (failed.length) complain(place, `${failed.length} file${failed.length === 1 ? " was" : "s were"} not added`, failed);
  return failed.length;
}

$("#new").onclick = () => {
  clearMessages();
  create("My songs");
  show();
  nameInput.select();
};
nameInput.onchange = () => {
  if (!current) return;
  clearMessages();
  const wanted = nameInput.value.trim() || current.name;
  current.name = nameInput.value = $("#heading").textContent = freeName(wanted, current);
  save(current);
  if (current.name !== wanted) say(`You already have "${wanted}", so this one is called "${current.name}".`);
  // Only the text: new buttons would swallow the click that ended the typing.
  $("[aria-current] .label", list).textContent = current.name;
};
$("#delete").onclick = () => {
  if (!current) return;
  clearMessages();
  discard(current, `Deleted "${current.name}".`);
};

async function addMidi(files: File[]) {
  const key = current?.key;
  const read: { name: string; source: Source; converted: NonNullable<ReturnType<typeof toSong>> }[] = [];
  const failed = await readFiles(files, fileProblems, async (file) => {
    if (/\.json$/i.test(file.name)) throw new Error('This looks like a playlist. Use "Import" at the top of the page.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const midi = readMidi(bytes);
    const part = likelyMelody(midi);
    const converted = toSong(midi, midi.parts[part]);
    if (!converted) {
      const keys = chromaticFor(midi, midi.parts[part]);
      throw new Error(
        keys
          ? `This song needs a chromatic kalimba with ${keys} keys, and Kalimbook has no tabs for those yet.`
          : "This song needs more notes than even a 42-key kalimba has. Try a simpler version of it.",
      );
    }
    read.push({ name: titleOf(file.name), source: { bytes, part }, converted });
  });
  if (!read.length) return;
  // Only now: while the files were read, the playlist could be changed or deleted, here or in another tab.
  if (!current) {
    create("My songs");
    show();
  }
  const playlist = key ? playlists.find((p) => p.key === key) : current;
  if (!playlist) return complain(fileProblems, "Nothing was added", ["The playlist was deleted while the files were read."]);
  const added = read.map(({ name, source, converted }) => {
    let title = name;
    for (let n = 2; playlist.songs.some((s) => s.id === title); n++) title = `${name} ${n}`;
    const song: Song = { id: title, title, ...converted };
    sources.set(song, source);
    playlist.songs.push(song);
    return song;
  });
  save(playlist);
  for (const song of added) keepSource(playlist, song, sources.get(song)!);
  if (playlist !== current) return showList();
  const items = added.map((song) => songItem(playlist, song));
  $(".gone", songList)?.remove();
  for (const item of items) item.classList.add("new");
  songList.append(...items);
  // The new songs must be seen, also the ones that do not fit.
  filter.value = "";
  applyFilter();
  const showFirst = () => {
    items[0].scrollIntoView({ block: "start" });
    $("summary", items[0]).focus({ preventScroll: true });
  };
  say(
    added.length === 1
      ? `Added "${added[0].title}". Listen to check the melody.`
      : `Added ${songCount(added.length)}. Listen to each one to check its melody.`,
    failed ? "Show" : undefined,
    showFirst,
    "Show the added songs",
  );
  if (added.length === 1) $<HTMLDetailsElement>("details", items[0]).open = true;
  // Stay with the problem if there is one.
  if (!failed) items[0].scrollIntoView({ block: "nearest" });
}
midiFiles.onchange = () => addMidi(take(midiFiles));

$("#example").onclick = async () => {
  try {
    const res = await fetch("/example.mid");
    if (!res.ok) throw new Error();
    await addMidi([new File([await res.blob()], "Twinkle, Twinkle, Little Star.mid")]);
  } catch {
    complain(fileProblems, "The example did not load", ["Check your connection and try again."]);
  }
};

const dropBox = $(".drop");
midiFiles.ondragenter = () => dropBox.classList.add("over");
midiFiles.ondragleave = midiFiles.ondrop = () => dropBox.classList.remove("over");
// A file dropped next to the box would replace the page.
for (const type of ["dragover", "drop"] as const) {
  addEventListener(type, (e) => {
    const onInput = e.target instanceof HTMLInputElement && e.target.type === "file";
    if (!onInput && e.dataTransfer?.types.includes("Files")) e.preventDefault();
  });
}

libraryFiles.onchange = async () => {
  const added: { playlist: Playlist; wanted: string }[] = [];
  await readFiles(take(libraryFiles), importProblems, async (file) => {
    if (/\.(midi?|kar)$/i.test(file.name)) throw new Error('This is a MIDI file. Use "Add MIDI files" for it.');
    let library: LibraryFile;
    try {
      library = parseLibrary(await file.text());
    } catch (e) {
      const why = (e as Error).message;
      // The rest say which song is wrong.
      throw new Error(
        why.startsWith("Song ")
          ? `This playlist has a mistake, so ask the person who made it for a new file. ${why}`
          : "This is not a Kalimbook playlist.",
      );
    }
    added.push({ playlist: create(library.name, library.songs), wanted: library.name });
  });
  if (!added.length) return;
  show();
  if (added.length > 1) return say(`Imported ${added.length} playlists.`);
  const [{ playlist, wanted }] = added;
  const songs = songCount(playlist.songs.length);
  if (playlist.name === wanted) return say(`Imported "${wanted}" with ${songs}.`);
  say(`You already have "${wanted}", so this one is called "${playlist.name}".`, "Replace the old one", () => {
    const old = playlists.find((p) => p.name === wanted);
    clearMessages();
    if (!old || !playlists.includes(playlist)) return;
    const { name } = playlist;
    playlist.name = wanted;
    // The old one goes only when the new one is safe.
    if (!save(playlist)) {
      playlist.name = name;
      return;
    }
    old.name = name;
    current = playlist;
    discard(old, `Replaced the old "${wanted}".`);
  }, `Replace the old ${wanted}`);
};

const guide = '<a href="/docs/publish/">how to publish a playlist</a>';
/** Text of this page only: it is not escaped. */
const html = (code: string) => document.createRange().createContextualFragment(code);

copy.onclick = async () => {
  if (!current) return;
  clearMessages();
  try {
    await navigator.clipboard.writeText(fileText(current));
  } catch {
    complain(saveProblems, "Your browser did not allow copying", ["Export the file, and copy the text in it."]);
    saveProblems.scrollIntoView({ block: "nearest" });
    return;
  }
  tell(next, "Copied", html(`<p>This is the playlist as text, not a link. Paste it on a site like GitHub Gist to get a link you can share: see ${guide}.</p>`));
  next.scrollIntoView({ block: "nearest" });
};

exportButton.onclick = () => {
  if (!current) return;
  clearMessages();
  const fileName = `${current.name.replace(/[\\/:*?"<>|]/g, "-")}.json`;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([fileText(current)], { type: "application/json" }));
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  tell(next, `Saved as ${fileName}`, html(`<ol>
    <li class="for-mouse">Send the file to your phone.</li>
    <li>In Kalimbook, open <b>Settings</b>, then <b>Playlists</b>. Version 0.3.1 and older call it <b>Song libraries</b>.</li>
    <li>Tap <b>Import from file</b> and pick the file. <span class="for-touch">It is in your phone's downloads.</span> The app asks before it replaces a playlist with the same name.</li>
  </ol>
  <p>No app yet? <a href="/">Get Kalimbook</a>.</p>`));
  next.scrollIntoView({ block: "nearest" });
};

// Another tab changed the playlists: take its version, or this tab would write over it.
window.addEventListener("storage", ({ key }) => {
  if (key !== null && !key.startsWith(PREFIX)) return;
  load();
  const before = current;
  current = playlists.find((p) => p.key === before?.key) ?? playlists[0];
  if (current === before) showList();
  else show();
});

try {
  const damaged = load();
  if (damaged) {
    complain(importProblems, `${damaged === 1 ? "One playlist is" : `${damaged} playlists are`} damaged and cannot be shown`, [
      "Your other playlists are fine. If you exported it before, import that file.",
    ]);
  }
  openFiles(neededSources);
  current = playlists.find((p) => p.key === localStorage.getItem(LAST_OPEN));
} catch {
  complain(importProblems, "Your playlists cannot be shown", ["Your browser does not let this page read its storage."]);
}
current ??= playlists[0];
show();
