import Storage from "expo-sqlite/kv-store";
import { startTransition, useCallback, useEffect, useState } from "react";

import type { KeyCount } from "./songs";

const KEYS = {
  favorites: "kalimba:favorites",
  lastSongId: "kalimba:lastSongId",
  noteSizeIdx: "kalimba:noteSizeIdx",
  notesOnly: "kalimba:notesOnly",
  keyCount: "kalimba:keyCount",
} as const;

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

function parseFavorites(raw: string | null): number[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is number => typeof x === "number")
      : [];
  } catch {
    return [];
  }
}

export function getFavorites(): number[] {
  return parseFavorites(readSync(KEYS.favorites));
}

export function setFavorites(ids: number[]): void {
  writeSync(KEYS.favorites, JSON.stringify(ids));
}

export function getLastSongId(): number | null {
  const raw = readSync(KEYS.lastSongId);
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export function setLastSongId(id: number): void {
  // Async: this runs while the song screen is opening, and a disk write would block it.
  Storage.setItem(KEYS.lastSongId, String(id)).catch(() => {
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

type Library = {
  favorites: number[];
  lastSongId: number | null;
  keyCount: KeyCount;
};

// Kept in memory so an update skips the disk reads and unchanged fields keep their identity.
let library: Library | null = null;
const getLibrary = () =>
  (library ??= {
    favorites: getFavorites(),
    lastSongId: getLastSongId(),
    keyCount: readSync(KEYS.keyCount) === "17" ? 17 : 21,
  });

// Simple subscriber registry so HomeScreen and SongScreen stay in sync.
const listeners = new Set<() => void>();
function updateLibrary(patch: Partial<Library>): void {
  library = { ...getLibrary(), ...patch };
  listeners.forEach((fn) => fn());
}

export function toggleFavorite(id: number): boolean {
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

export function recordLastSong(id: number): void {
  setLastSongId(id);
  // Low priority: only the hidden Home screen shows it, and the song is still opening.
  startTransition(() => updateLibrary({ lastSongId: id }));
}

export function useLibraryState() {
  const [{ favorites, lastSongId, keyCount }, setLibrary] = useState(getLibrary);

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
    (id: number) => favorites.includes(id),
    [favorites],
  );

  return { favorites, lastSongId, keyCount, toggleFavorite, isFavorite };
}
