import Storage from "expo-sqlite/kv-store";
import { useCallback, useEffect, useState } from "react";

const KEYS = {
  favorites: "kalimba:favorites",
  lastSongId: "kalimba:lastSongId",
  noteSizeIdx: "kalimba:noteSizeIdx",
  notesOnly: "kalimba:notesOnly",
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
  writeSync(KEYS.lastSongId, String(id));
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

// Simple subscriber registry so HomeScreen and SongScreen stay in sync.
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

export function toggleFavorite(id: number): boolean {
  const current = getFavorites();
  const exists = current.includes(id);
  const next = exists ? current.filter((x) => x !== id) : [id, ...current];
  setFavorites(next);
  notify();
  return !exists;
}

export function recordLastSong(id: number): void {
  setLastSongId(id);
  notify();
}

export function useLibraryState() {
  const [favorites, setFavState] = useState<number[]>(() => getFavorites());
  const [lastSongId, setLastState] = useState<number | null>(() =>
    getLastSongId(),
  );

  useEffect(() => {
    const sync = () => {
      setFavState(getFavorites());
      setLastState(getLastSongId());
    };
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);

  const toggle = useCallback((id: number) => toggleFavorite(id), []);
  const isFavorite = useCallback(
    (id: number) => favorites.includes(id),
    [favorites],
  );

  return { favorites, lastSongId, toggleFavorite: toggle, isFavorite };
}
