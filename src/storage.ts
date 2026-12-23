import Storage from "expo-sqlite/kv-store";
import { startTransition, useCallback, useEffect, useState } from "react";

import { type LibraryFile, type Song, parseLibrary } from "./library";
import type { KeyCount } from "./songs";

const KEYS = {
  favorites: "kalimba:favorites",
  lastSongId: "kalimba:lastSongId",
  noteSizeIdx: "kalimba:noteSizeIdx",
  notesOnly: "kalimba:notesOnly",
  keyCount: "kalimba:keyCount",
  sources: "kalimba:sources",
} as const;

/** A library the user added. Its songs are stored apart, under `songsKey`. */
export type Source = { url: string; name: string; count: number };
const songsKey = (url: string) => `kalimba:songs:${url}`;
/** Two libraries may use the same id, so the app's ids include the library. */
const appId = (url: string, id: string) => `${url}#${id}`;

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

/** The songs of every source, by title. Songs that drop notes (×) are hidden. */
const loadSongs = (sources: Source[]): Song[] =>
  sources
    .flatMap(({ url }) =>
      readList<Song>(songsKey(url)).map((s) => ({ ...s, id: appId(url, s.id) })),
    )
    .filter((s) => !s.skipped)
    // Plain comparison: localeCompare is slow on thousands of titles.
    .sort((a, b) => (a.title < b.title ? -1 : a.title > b.title ? 1 : 0));

type Library = {
  favorites: string[];
  lastSongId: string | null;
  keyCount: KeyCount;
  sources: Source[];
  songs: Song[];
};

// Kept in memory so an update skips the disk reads and unchanged fields keep their identity.
let library: Library | null = null;
const getLibrary = (): Library => {
  if (!library) {
    const sources = readList<Source>(KEYS.sources);
    library = {
      favorites: getFavorites(),
      lastSongId: getLastSongId(),
      keyCount: readSync(KEYS.keyCount) === "17" ? 17 : 21,
      sources,
      songs: loadSongs(sources),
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
  const url = address.trim();
  if (!/^https?:\/\/\S+$/i.test(url)) {
    throw new Error("Enter an address that starts with https://");
  }
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store" });
  } catch {
    throw new Error("Could not reach this address. Check it and your connection.");
  }
  if (!res.ok) throw new Error(`This address answered with error ${res.status}.`);
  const file: LibraryFile = parseLibrary(await res.text());

  // The songs go first: a source is only listed once its songs are saved.
  await Storage.setItem(songsKey(url), JSON.stringify(file.songs));
  const source = { url, name: file.name, count: file.songs.filter((s) => !s.skipped).length };
  const current = getLibrary();
  const sources = current.sources.some((s) => s.url === url)
    ? current.sources.map((s) => (s.url === url ? source : s))
    : [...current.sources, source];
  await Storage.setItem(KEYS.sources, JSON.stringify(sources));

  // Songs saved when they came with the app have a bare id.
  const ids = new Set(file.songs.map((s) => s.id));
  const adopt = (id: string) => (ids.has(id) ? appId(url, id) : id);
  const favorites = getLibrary().favorites.map(adopt);
  setFavorites(favorites);
  const last = getLibrary().lastSongId;
  const lastSongId = last === null ? null : adopt(last);
  if (lastSongId !== null) setLastSongId(lastSongId);
  updateLibrary({ sources, songs: loadSongs(sources), favorites, lastSongId });
}

/** Saved songs stay saved, and show again if the library is added back. */
export async function removeLibrary(url: string): Promise<void> {
  const sources = getLibrary().sources.filter((s) => s.url !== url);
  await Storage.setItem(KEYS.sources, JSON.stringify(sources));
  await Storage.removeItem(songsKey(url));
  updateLibrary({ sources, songs: loadSongs(sources) });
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

export function useLibraryState() {
  const [{ favorites, lastSongId, keyCount, sources, songs }, setLibrary] = useState(getLibrary);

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

  return { favorites, lastSongId, keyCount, sources, songs, toggleFavorite, isFavorite };
}
