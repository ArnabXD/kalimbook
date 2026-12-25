import { openDatabaseSync } from "expo-sqlite";
import { Directory, File, Paths } from "expo-file-system";
import Storage from "expo-sqlite/kv-store";
import { startTransition, useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Platform } from "react-native";

import {
  type Source,
  appId,
  createTables,
  deleteSource,
  findPhrase,
  readLibrary,
  readSong,
  readSources,
  readSummaries,
  saveSource,
} from "./database";
import { OWN_NAME, firstFree, ownLibrary, sourceOf } from "./editing";
import { type LibraryFile, type Song, parseLibrary } from "./library";
import { SITE, fileUrl } from "./links";
import type { KeyCount, SongSummary } from "./songs";
import starter from "./starter.json";

const KEYS = {
  favorites: "kalimba:favorites",
  lastSongId: "kalimba:lastSongId",
  noteSizeIdx: "kalimba:noteSizeIdx",
  notesOnly: "kalimba:notesOnly",
  keyCount: "kalimba:keyCount",
  sources: "kalimba:sources",
} as const;

/** The site publishes src/starter.json here, so Update in Settings gets newer tunes. */
const STARTER_URL = `${SITE}/songs.json`;
/** Where v0.1.0 got the starter tunes. */
const OLD_STARTER_URL =
  "https://tangled.org/arnabxd.bsky.social/kalimba-notes/raw/main/songs.json";

let database: ReturnType<typeof openDatabaseSync> | null = null;
function getDb() {
  if (!database) {
    const db = openDatabaseSync("library.db");
    const isNew = createTables(db);
    moveOldLibraries(db);
    moveOldStarter(db);
    // Only once, so the tunes stay away after the user removes them.
    if (isNew && readSources(db).length === 0) {
      saveSource(db, STARTER_URL, parseLibrary(JSON.stringify(starter)));
    }
    database = db;
  }
  return database;
}

/** Libraries used to be stored as one JSON text each in the key-value store. */
function moveOldLibraries(db: ReturnType<typeof openDatabaseSync>): void {
  const songsKey = (url: string) => `kalimba:songs:${url}`;
  const old = readList<Source>(KEYS.sources);
  if (old.length === 0) return;
  for (const { url, name } of old) {
    saveSource(db, url, { name, songs: readList<Song>(songsKey(url)) });
  }
  Storage.removeItemSync(KEYS.sources);
  for (const { url } of old) Storage.removeItemSync(songsKey(url));
}

/** Gives the starter tunes from v0.1.0 their new address, and keeps their stars. */
function moveOldStarter(db: ReturnType<typeof openDatabaseSync>): void {
  if (!readSources(db).some((s) => s.url === OLD_STARTER_URL)) return;
  const oldPrefix = appId(OLD_STARTER_URL, "");
  const move = (id: string) =>
    id.startsWith(oldPrefix)
      ? appId(STARTER_URL, id.slice(oldPrefix.length))
      : id;
  setFavorites(getFavorites().map(move));
  const last = getLastSongId();
  if (last !== null) writeSync(KEYS.lastSongId, move(last));
  // The old library goes last, so a failure before that is tried again on the next start.
  saveSource(db, STARTER_URL, parseLibrary(JSON.stringify(starter)));
  deleteSource(db, OLD_STARTER_URL);
}

function readSync(key: string): string | null {
  try {
    return Storage.getItemSync(key);
  } catch {
    return null;
  }
}

function writeSync(key: string, value: string): void {
  try {
    Storage.setItemSync(key, value);
  } catch {
    // Ignore storage failures (e.g. restricted web context)
  }
}

function readList<T>(key: string): T[] {
  try {
    const parsed = JSON.parse(readSync(key) ?? "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getFavorites(): string[] {
  // Numbers are ids from when songs came with the app; addLibrary gives them their new ids.
  return readList<string | number>(KEYS.favorites).map(String);
}

export function setFavorites(ids: string[]): void {
  writeSync(KEYS.favorites, JSON.stringify(ids));
}

export function getLastSongId(): string | null {
  return readSync(KEYS.lastSongId);
}

export function setLastSongId(id: string): void {
  // Async: this runs while the song screen is opening, and a disk write would block it.
  Storage.setItem(KEYS.lastSongId, id).catch(() => {
    // Ignore storage failures, as in writeSync.
  });
}

export function getNoteSizeIdx(fallback = 2, max = 5): number {
  const raw = readSync(KEYS.noteSizeIdx);
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > max) return fallback;
  return n;
}

export function setNoteSizeIdx(idx: number): void {
  writeSync(KEYS.noteSizeIdx, String(idx));
}

export function getNotesOnly(): boolean {
  return readSync(KEYS.notesOnly) === "1";
}

export function setNotesOnly(on: boolean): void {
  writeSync(KEYS.notesOnly, on ? "1" : "0");
}

function readLibraries(): { sources: Source[]; songs: SongSummary[] } {
  const db = getDb();
  return { sources: readSources(db), songs: readSummaries(db) };
}

export function getSong(id: string): Song | null {
  try {
    return readSong(getDb(), id);
  } catch {
    return null;
  }
}

export function findSongs(phrase: string): Set<string> {
  try {
    return findPhrase(getDb(), phrase);
  } catch {
    // Search still matches titles.
    return new Set();
  }
}

type Library = {
  favorites: string[];
  lastSongId: string | null;
  keyCount: KeyCount;
  sources: Source[];
  songs: SongSummary[];
};

// Kept in memory so an update skips the disk reads and unchanged fields keep their identity.
let library: Library | null = null;
const getLibrary = (): Library => {
  if (!library) {
    let libraries: ReturnType<typeof readLibraries> = {
      sources: [],
      songs: [],
    };
    try {
      libraries = readLibraries();
    } catch (e) {
      // The tuner still works without songs.
      console.error("Could not read the song libraries", e);
    }
    library = {
      favorites: getFavorites(),
      lastSongId: getLastSongId(),
      keyCount: readSync(KEYS.keyCount) === "17" ? 17 : 21,
      ...libraries,
    };
  }
  return library;
};

// Simple subscriber registry so HomeScreen and SongScreen stay in sync.
const listeners = new Set<() => void>();
function updateLibrary(patch: Partial<Library>): void {
  library = { ...getLibrary(), ...patch };
  listeners.forEach((fn) => fn());
}

/** Downloads a library and keeps it on the phone. Adding one again updates it. Throws an Error to show. */
export async function addLibrary(address: string): Promise<void> {
  const url = fileUrl(address);
  if (!/^https?:\/\/\S+$/i.test(url)) {
    throw new Error("Enter an address that starts with https://");
  }
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store" });
  } catch {
    throw new Error(
      "Could not reach this address. Check it and your connection.",
    );
  }
  if (!res.ok)
    throw new Error(`This address answered with error ${res.status}.`);
  keepLibrary(url, parseLibrary(await res.text()));
}

const FILE_SOURCE = "file:";
/** Imported libraries have no web address to update from. */
export const isImported = (url: string) => url.startsWith(FILE_SOURCE);

/**
 * Adds a library from a file on the phone. If one with its name is here already, `ask` says
 * whether to replace it, keep both (the new one gets a number), or stop (null).
 */
export async function importLibrary(
  ask: (name: string) => Promise<"replace" | "both" | null>,
): Promise<void> {
  // No type filter: phones disagree on what type a .json file is.
  const picked = await File.pickFileAsync();
  if (picked.canceled) return;
  const file = parseLibrary(await picked.result.text());
  const sources = readSources(getDb()).map((s) => s.url);
  const has = (name: string) => sources.includes(FILE_SOURCE + name);
  let { name } = file;
  if (has(name)) {
    // Its songs can be edited here, so it is not replaced without a word.
    const answer = await ask(name);
    if (!answer) return;
    if (answer === "both") name = firstFree(name, has, (n) => `${file.name} (${n})`);
  }
  keepLibrary(FILE_SOURCE + name, { ...file, name });
}

const OWN_SOURCE = FILE_SOURCE + OWN_NAME;
/** The song page's id for a song not saved yet. A real id always has a "#". */
export const NEW_SONG = `${FILE_SOURCE}new`;
/** A song in a library that is only on this phone: edits change it. One from an address is copied first. */
export const isOwnSong = (id: string) => id.startsWith(FILE_SOURCE);

const recordings = () => new Directory(Paths.document, "recordings");

/** The recording a tab was made from, if this phone made it. Kept to play along with. */
export const recordingOf = (id: string) =>
  new File(recordings(), id.slice(id.lastIndexOf("#") + 1));

const shiftKey = (id: string) => `shift:${recordingOf(id).name}`;

/** `shift`: how many semitones the tab is above the singing, to play the notes in the singer's key. */
export function keepRecording(id: string, bytes: ArrayBuffer, shift: number): void {
  recordings().create({ idempotent: true });
  recordingOf(id).write(new Uint8Array(bytes));
  writeSync(shiftKey(id), String(shift));
}

export const recordingShift = (id: string) => Number(readSync(shiftKey(id)) ?? 0);

/** Puts a song into a library on this phone, My songs unless told, replacing one with its id. Returns its app id. */
export function saveOwnSong(song: Song, source = OWN_SOURCE): string {
  const db = getDb();
  const exists = readSources(db).some((s) => s.url === source);
  const { name, songs } = exists
    ? readLibrary(db, source)
    : { name: OWN_NAME, songs: [] };
  keepLibrary(source, ownLibrary(songs, song, name));
  return appId(source, song.id);
}

/**
 * Saves an edited song, which still has the app's id of the one it came from: in its place
 * if its library is on this phone, or as a copy in My songs.
 */
export function saveOwnCopy(song: Song): string {
  const home = sourceOf(song.id, readSources(getDb()).map((s) => s.url));
  const id = home === undefined ? song.id : song.id.slice(appId(home, "").length);
  if (home !== undefined && isImported(home)) return saveOwnSong({ ...song, id }, home);
  const taken = (free: string) => getSong(appId(OWN_SOURCE, free)) !== null;
  return saveOwnSong({ ...song, id: firstFree(id, taken, (n) => `${id}-${n}`) });
}

/** Writes a library into a folder the user picks. Returns the file's name, or null if they cancel. */
export async function exportLibrary(url: string): Promise<string | null> {
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch (e) {
    if (/cancel/i.test(String(e))) return null;
    throw e;
  }
  const library = readLibrary(getDb(), url);
  const base = library.name.replace(/[\\/:*?"<>|]/g, "-");
  let name = `${base}.json`;
  // Android numbers a taken name itself; iOS throws instead.
  if (Platform.OS === "ios") {
    for (let n = 1; new File(folder, name).exists; n++)
      name = `${base} (${n}).json`;
  }
  const file = folder.createFile(name, "application/json");
  await file.write(JSON.stringify(library));
  // Some Android folders give a file an id in its address, not its name.
  return file.name.endsWith(".json") ? file.name : name;
}

function keepLibrary(url: string, file: LibraryFile): void {
  saveSource(getDb(), url, file);

  // Songs saved when they came with the app have a bare id.
  const ids = new Set(file.songs.map((s) => s.id));
  const adopt = (id: string) => (ids.has(id) ? appId(url, id) : id);
  const favorites = getLibrary().favorites.map(adopt);
  setFavorites(favorites);
  const last = getLibrary().lastSongId;
  const lastSongId = last === null ? null : adopt(last);
  if (lastSongId !== null) setLastSongId(lastSongId);
  updateLibrary({ ...readLibraries(), favorites, lastSongId });
}

/** Saved songs stay saved, and show again if the library is added back. */
export async function removeLibrary(url: string): Promise<void> {
  deleteSource(getDb(), url);
  if (url === OWN_SOURCE && recordings().exists) recordings().delete();
  updateLibrary(readLibraries());
}

export function toggleFavorite(id: string): boolean {
  const current = getLibrary().favorites;
  const exists = current.includes(id);
  const next = exists ? current.filter((x) => x !== id) : [id, ...current];
  setFavorites(next);
  updateLibrary({ favorites: next });
  return !exists;
}

export function setKeyCount(keyCount: KeyCount): void {
  writeSync(KEYS.keyCount, String(keyCount));
  updateLibrary({ keyCount });
}

export function recordLastSong(id: string): void {
  setLastSongId(id);
  // Low priority: only the hidden Home screen shows it, and the song is still opening.
  startTransition(() => updateLibrary({ lastSongId: id }));
}

const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};

/** One thing from the library: redraws only when that changes. */
export function useLibrary<T>(select: (library: ReturnType<typeof getLibrary>) => T): T {
  return useSyncExternalStore(subscribe, () => select(getLibrary()));
}

export function useLibraryState() {
  const [{ favorites, lastSongId, keyCount, sources, songs }, setLibrary] =
    useState(getLibrary);

  useEffect(() => {
    const sync = () => setLibrary(getLibrary());
    // Catches a change made between the first render and this effect.
    sync();
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);

  const isFavorite = useCallback(
    (id: string) => favorites.includes(id),
    [favorites],
  );

  return {
    favorites,
    lastSongId,
    keyCount,
    sources,
    songs,
    toggleFavorite,
    isFavorite,
  };
}
