import { openDatabaseSync } from "expo-sqlite";
import { Directory, File } from "expo-file-system";
import Storage from "expo-sqlite/kv-store";
import { startTransition, useCallback, useEffect, useState } from "react";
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
import { type LibraryFile, type Song, parseLibrary } from "./library";
import { SITE, fileUrl, siteName } from "./links";
import { type Kalimba, LONGEST, type SongSummary, TINE_ONES, songCount, standardLongest } from "./songs";
import starter from "./starter.json";

const KEYS = {
  favorites: "kalimba:favorites",
  lastSongId: "kalimba:lastSongId",
  noteSizeIdx: "kalimba:noteSizeIdx",
  notesOnly: "kalimba:notesOnly",
  keyCount: "kalimba:keyCount",
  longest: "kalimba:longest",
  tineOne: "kalimba:tineOne",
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
    id.startsWith(oldPrefix) ? appId(STARTER_URL, id.slice(oldPrefix.length)) : id;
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
  kalimba: Kalimba;
  sources: Source[];
  songs: SongSummary[];
};

function readKalimba(): Kalimba {
  const stored = Number(readSync(KEYS.keyCount));
  const keyCount = stored === 17 || stored === 34 || stored === 42 ? stored : 21;
  const longest = readSync(KEYS.longest) ?? "";
  const tineOne = Number(readSync(KEYS.tineOne));
  return {
    keyCount,
    longest: LONGEST.includes(longest) ? longest : standardLongest(keyCount),
    tineOne: TINE_ONES.includes(tineOne) ? tineOne : 0,
  };
}

// Kept in memory so an update skips the disk reads and unchanged fields keep their identity.
let library: Library | null = null;
const getLibrary = (): Library => {
  if (!library) {
    let libraries: ReturnType<typeof readLibraries> = { sources: [], songs: [] };
    try {
      libraries = readLibraries();
    } catch (e) {
      // The tuner still works without songs.
      console.error("Could not read the song libraries", e);
    }
    library = {
      favorites: getFavorites(),
      lastSongId: getLastSongId(),
      kalimba: readKalimba(),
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

/** For the connection and the whole download. */
const TIMEOUT_MS = 20_000;

/** The format's own messages are also for authors: they say "library file" and "invalid JSON". */
function readFile(text: string): LibraryFile {
  try {
    return parseLibrary(text);
  } catch (e) {
    throw new Error((e as Error).message.replace(" (invalid JSON)", "").replace("library file", "playlist"));
  }
}

/** Downloads a library and keeps it on the phone. Adding one again updates it. Throws an Error to show. */
export async function addLibrary(address: string): Promise<Source> {
  const url = fileUrl(address);
  if (!/^https?:\/\/\S+$/i.test(url)) {
    throw new Error("Enter a link that starts with https://");
  }
  // Not AbortSignal.timeout: it would still fire, and cancel a request that had finished.
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
  let res: Response;
  let text = "";
  try {
    res = await fetch(url, { cache: "no-store", signal: stop.signal });
    if (res.ok) text = await res.text();
  } catch {
    throw new Error(
      stop.signal.aborted
        ? "This took too long. Try again."
        : "Could not open this link. Check it and your connection.",
    );
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    throw new Error(
      res.status === 404
        ? "There is no playlist at this link."
        : "This site isn't answering properly. Try again later.",
    );
  }
  return keepLibrary(url, readFile(text));
}

const FILE_SOURCE = "file:";
/** Imported libraries have no web address to update from. */
export const isImported = (url: string) => url.startsWith(FILE_SOURCE);
export const describeSource = ({ url, count }: Source) =>
  `${songCount(count)} · ${isImported(url) ? "Imported from a file" : siteName(url)}`;

/**
 * Adds a library from a file on the phone. One with the same name as an earlier import replaces
 * it, if `confirmReplace` agrees. Returns null if the user cancels.
 */
export async function importLibrary(
  confirmReplace: (name: string) => Promise<boolean>,
): Promise<Source | null> {
  // No type filter: phones disagree on what type a .json file is.
  const picked = await File.pickFileAsync();
  if (picked.canceled) return null;
  const file = readFile(await picked.result.text());
  const url = FILE_SOURCE + file.name;
  const replaces = getLibrary().sources.some((s) => s.url === url);
  if (replaces && !(await confirmReplace(file.name))) return null;
  return keepLibrary(url, file);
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
    for (let n = 1; new File(folder, name).exists; n++) name = `${base} (${n}).json`;
  }
  const file = folder.createFile(name, "application/json");
  await file.write(JSON.stringify(library));
  // Some Android folders give a file an id in its address, not its name.
  return file.name.endsWith(".json") ? file.name : name;
}

function keepLibrary(url: string, file: LibraryFile): Source {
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
  return getLibrary().sources.find((s) => s.url === url)!;
}

/** Saved songs stay saved, and show again if the library is added back. */
export async function removeLibrary(url: string): Promise<void> {
  deleteSource(getDb(), url);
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

export function setKalimba(kalimba: Kalimba): void {
  const now = getLibrary().kalimba;
  const changed = (["keyCount", "longest", "tineOne"] as const).filter((k) => kalimba[k] !== now[k]);
  // A new object would redraw the lists on Home.
  if (changed.length === 0) return;
  for (const k of changed) writeSync(KEYS[k], String(kalimba[k]));
  updateLibrary({ kalimba });
}

export function recordLastSong(id: string): void {
  setLastSongId(id);
  // Low priority: only the hidden Home screen shows it, and the song is still opening.
  startTransition(() => updateLibrary({ lastSongId: id }));
}

export function useLibraryState() {
  const [{ favorites, lastSongId, kalimba, sources, songs }, setLibrary] = useState(getLibrary);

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

  return { favorites, lastSongId, kalimba, sources, songs, toggleFavorite, isFavorite };
}
