import { type LibraryFile, parseLibrary, type Song, TICKS_PER_BEAT } from "../skills/kalimba-library/scripts/library";
import { KALIMBA_TINES, parseTuning, semitone, songCount, tineCount, tokenizeNoteLine } from "../src/songs";
import { likelyMelody, type Midi, readMidi, titleOf, toSong } from "./midi";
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
const next = $("#next");
const status = $("#status");
const importProblems = $("#import-problems");
const saveProblems = $("#save-problems");
const fileProblems = $("#file-problems");

const PREFIX = "playlist:";
let playlists: Playlist[] = [];
let current: Playlist | undefined;
// Only until the page closes, to pick another part. The storage keeps the finished song.
const sources = new WeakMap<Song, { midi: Midi; part: number }>();

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, ...content: (string | Node)[]) => {
  const element = document.createElement(tag);
  element.className = className;
  element.append(...content);
  if (element instanceof HTMLButtonElement) element.type = "button";
  return element;
};

/** Shows a problem next to what caused it, until it is dismissed or something else is done. */
function complain(place: HTMLElement, heading: string, details: string[] = []) {
  const close = make("button", "quiet", "Dismiss");
  close.onclick = () => place.replaceChildren();
  place.replaceChildren(
    make("div", "notice", make("b", "", heading), ...details.map((text) => make("p", "", text)), close),
  );
}

/** What the last action said no longer matters. */
function clearMessages() {
  for (const place of [importProblems, saveProblems, fileProblems, next, status]) place.replaceChildren();
}

function load() {
  playlists = Object.keys(localStorage)
    .filter((key) => key.startsWith(PREFIX))
    .sort()
    .map((key) => ({ ...JSON.parse(localStorage.getItem(key)!), key }));
}

// shortcut: localStorage holds about 5 MB, some 1,500 songs. Move to IndexedDB if people fill it.
function save({ key, name, songs }: Playlist) {
  try {
    localStorage.setItem(key, JSON.stringify({ name, songs }));
  } catch {
    complain(saveProblems, "This change is not saved", [
      "Your browser's storage is full or turned off. Export the playlist to keep it.",
    ]);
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
}

/** What to know about a song before opening it. */
const briefOf = ({ tuning, skipped }: Song) =>
  [
    tuning.length && `Retune ${tineCount(tuning.length)}`,
    skipped && `${skipped} note${skipped === 1 ? "" : "s"} missing`,
  ].filter(Boolean).join(", ");

type Heard = { mark: HTMLElement; tine: string | null; ms: number };
let sound: ReturnType<typeof kalimbaSound> | undefined;
let stopPlaying = () => {};

function play(song: Song, notes: Heard[], button: HTMLElement) {
  stopPlaying();
  sound ??= kalimbaSound();
  sound.audio.resume();
  const { ring } = sound;
  const tuned = new Map(parseTuning(song.tuning).map((t) => [t.label, t.semitones]));
  let timer: ReturnType<typeof setTimeout>;
  let i = 0;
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
  const details = $<HTMLDetailsElement>("details", item);
  const title = $<HTMLInputElement>(".title", item);
  const part = $<HTMLSelectElement>(".part", item);
  const summary = $("summary", item);
  const listen = $<HTMLButtonElement>(".play", item);
  let notes: Heard[] = [];

  const showRow = () => {
    $(".song-title", item).textContent = song.title;
    $(".brief", item).textContent = briefOf(song);
  };
  const showSong = () => {
    if (listen.ariaPressed === "true") stopPlaying();
    $(".facts", item).textContent = [
      song.tuning.length ? `Tune ${song.tuning.join(", ")}.` : "No retuning needed.",
      song.skipped ? `Notes that no tine plays, shown as ×: ${song.skipped}.` : "",
      song.timing ? "" : "No Play along: the song has no steady meter.",
      song.timing?.bpmUnsure ? "The source gives no tempo, so it is a guess." : "",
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
  // A playlist can hold hundreds of songs, so their notes are drawn when opened.
  details.ontoggle = () => {
    if (details.open) showSong();
    else if (listen.ariaPressed === "true") stopPlaying();
  };
  listen.onclick = () => {
    if (listen.ariaPressed === "true") stopPlaying();
    else play(song, notes, listen);
  };

  title.value = song.title;
  title.onchange = () => {
    song.title = title.value = title.value.trim() || song.title;
    showRow();
    save(playlist);
  };

  const source = sources.get(song);
  if (source) {
    const { midi } = source;
    part.parentElement!.hidden = false;
    part.append(...midi.parts.map((p, i) => new Option(`${p.name} (${p.notes.length} notes)`, String(i))));
    part.value = String(source.part);
    part.onchange = () => {
      const converted = toSong(midi, midi.parts[Number(part.value)]);
      if (!converted) {
        part.value = String(source.part);
        $(".facts", item).textContent = "That part does not fit on 17 keys, so the song keeps the part it had.";
        return;
      }
      source.part = Number(part.value);
      delete song.timing;
      Object.assign(song, converted);
      showRow();
      showSong();
      save(playlist);
    };
  }

  $(".remove", item).onclick = () => {
    clearMessages();
    if (listen.ariaPressed === "true") stopPlaying();
    const at = playlist.songs.indexOf(song);
    playlist.songs.splice(at, 1);
    save(playlist);
    const undo = make("button", "quiet", "Undo");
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

/** What depends on how many songs there are. The rows stay, so open songs stay open. */
function showCounts() {
  const count = current?.songs.length ?? 0;
  const mine = list.querySelector("[aria-current] .count");
  if (mine) mine.textContent = String(count);
  copy.disabled = exportButton.disabled = count === 0;
  $("#sample").hidden = count > 0;
  $(".drop").classList.toggle("slim", count > 0);
  $(".editor-end .note").hidden = count === 0;
}

function show() {
  stopPlaying();
  const wasFocused = list.contains(document.activeElement);
  list.hidden = playlists.length === 0;
  list.replaceChildren(
    ...playlists.map((p) => {
      const button = make("button", "", make("span", "label", p.name), make("span", "count", String(p.songs.length)));
      if (p === current) button.setAttribute("aria-current", "true");
      button.onclick = () => {
        clearMessages();
        current = p;
        show();
      };
      return button;
    }),
  );
  const chosen = list.querySelector<HTMLElement>("[aria-current]");
  if (wasFocused) chosen?.focus();
  // On a phone the playlists are a row that scrolls sideways.
  if (chosen) list.scrollLeft = chosen.offsetLeft - list.offsetLeft - 16;
  $(".editor-top").hidden = $(".editor-end").hidden = !current;
  if (current) nameInput.value = current.name;
  const playlist = current;
  songList.replaceChildren(...(playlist ? playlist.songs.map((song) => songItem(playlist, song)) : []));
  showCounts();
}

/** Reads each picked file, and says next to the button which ones fail. */
async function readFiles(input: HTMLInputElement, place: HTMLElement, read: (file: File) => Promise<void>) {
  clearMessages();
  const files = [...input.files!];
  // Lets the same file be picked again.
  input.value = "";
  const failed: string[] = [];
  for (const file of files) {
    try {
      await read(file);
    } catch (e) {
      failed.push(`${file.name}: ${(e as Error).message}`);
    }
  }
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
  current.name = nameInput.value = freeName(nameInput.value.trim() || current.name, current);
  save(current);
  // Only the text: new buttons would swallow the click that ended the typing.
  $("[aria-current] .label", list).textContent = current.name;
};
$("#delete").onclick = () => {
  if (!current) return;
  const playlist = current;
  clearMessages();
  localStorage.removeItem(playlist.key);
  playlists.splice(playlists.indexOf(playlist), 1);
  current = playlists[0];
  show();
  const undo = make("button", "quiet", "Undo");
  undo.onclick = () => {
    clearMessages();
    playlist.name = freeName(playlist.name);
    playlists.push(playlist);
    playlists.sort((a, b) => (a.key < b.key ? -1 : 1));
    current = playlist;
    save(playlist);
    show();
    $("[aria-current]", list).focus();
  };
  status.replaceChildren(`Deleted "${playlist.name}" `, undo);
  undo.focus();
};

midiFiles.onchange = async () => {
  if (!current) {
    create("My songs");
    show();
  }
  const { key } = current!;
  const read: { name: string; midi: Midi; part: number; converted: NonNullable<ReturnType<typeof toSong>> }[] = [];
  const failed = await readFiles(midiFiles, fileProblems, async (file) => {
    const midi = readMidi(new Uint8Array(await file.arrayBuffer()));
    const part = likelyMelody(midi);
    const converted = toSong(midi, midi.parts[part]);
    if (!converted) throw new Error("This song needs more notes than a 17-key kalimba has. Try a simpler version of it.");
    read.push({ name: titleOf(file.name), midi, part, converted });
  });
  if (!read.length) return;
  // Only now: while the files were read, the playlist could be changed or deleted, here or in another tab.
  const playlist = playlists.find((p) => p.key === key);
  if (!playlist) return complain(fileProblems, "Nothing was added", ["The playlist was deleted while the files were read."]);
  const added = read.map(({ name, midi, part, converted }) => {
    let title = name;
    for (let n = 2; playlist.songs.some((s) => s.id === title); n++) title = `${name} ${n}`;
    const song: Song = { id: title, title, ...converted };
    sources.set(song, { midi, part });
    playlist.songs.push(song);
    return song;
  });
  save(playlist);
  if (playlist !== current) return show();
  const items = added.map((song) => songItem(playlist, song));
  $(".gone", songList)?.remove();
  songList.append(...items);
  showCounts();
  status.textContent =
    added.length === 1
      ? `Added "${added[0].title}". Listen to check the melody.`
      : `Added ${songCount(added.length)}. Open each one and listen to check its melody.`;
  if (added.length === 1) $<HTMLDetailsElement>("details", items[0]).open = true;
  // Stay with the problem if there is one.
  if (!failed) items[0].scrollIntoView({ block: "nearest" });
};

libraryFiles.onchange = async () => {
  const before = current;
  await readFiles(libraryFiles, importProblems, async (file) => {
    let library: LibraryFile;
    try {
      library = parseLibrary(await file.text());
    } catch (e) {
      const why = (e as Error).message;
      // The rest say which song is wrong.
      throw new Error(why.startsWith("Song ") ? why : "This is not a Kalimbook playlist.");
    }
    create(library.name, library.songs);
  });
  if (current !== before) show();
};

const fileText = ({ name, songs }: Playlist) => JSON.stringify({ name, songs });

const guide = '<a href="/docs/publish/">Publish a playlist</a>';

copy.onclick = async () => {
  if (!current) return;
  clearMessages();
  try {
    await navigator.clipboard.writeText(fileText(current));
  } catch {
    complain(saveProblems, "Your browser did not allow copying", ["Export the file, and copy the text in it."]);
    return;
  }
  next.innerHTML = `<div class="notice"><b>Copied</b><p>This is the playlist as text, not a link. Paste it on a site like GitHub Gist to get a link you can share: see ${guide}.</p></div>`;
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
  next.innerHTML = `<div class="notice"><b></b><ol>
    <li>Get the file onto your phone, if it isn't there yet.</li>
    <li>In Kalimbook, open <b>Settings</b>, then <b>Song libraries</b>. That is what the app calls playlists.</li>
    <li>Tap <b>Import from file</b> and pick it. The app asks before it replaces a playlist with the same name.</li>
  </ol></div>`;
  $("b", next).textContent = `Saved as ${fileName}`;
};

// Another tab changed the playlists: take its version, or this tab would write over it.
window.addEventListener("storage", () => {
  load();
  current = playlists.find((p) => p.key === current?.key) ?? playlists[0];
  show();
});

try {
  load();
} catch {
  complain(importProblems, "Your playlists cannot be shown", ["Your browser does not let this page read its storage."]);
}
current = playlists[0];
show();
