/**
 * Keeps the MIDI files of songs. localStorage holds only text, and too little of it.
 *
 * A removed song leaves its file behind, so Undo needs nothing but the song. The files nobody needs are
 * deleted when the page opens while no other tab has it open: then no Undo can be waiting. The browser's
 * locks tell: each open page shares one, and cleaning up needs it alone.
 */
type Kept = { bytes: Uint8Array; part: number };

const LOCK = "playlist-files";
/** Files are saved only with the lock, so cleaning up never meets one that is in use. */
let locked: Promise<void> = Promise.resolve();

const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("playlists", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("midi");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
let db: Promise<IDBDatabase> | undefined;

async function run<T>(mode: IDBTransactionMode, ask: (files: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const files = (await (db ??= open())).transaction("midi", mode).objectStore("midi");
  return new Promise((resolve, reject) => {
    const request = ask(files);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function forgetUnused(needed: () => Set<string>) {
  const keys = await run("readonly", (files) => files.getAllKeys());
  // Not before now: another tab can add a song and close while this one waits for the lock.
  const used = needed();
  for (const key of keys) {
    if (!used.has(key as string)) await run("readwrite", (files) => files.delete(key));
  }
}

/** Call once, before the visitor can do anything. `needed`: the keys of the files to keep. If it throws, none is deleted. */
export function openFiles(needed: () => Set<string>) {
  // Old browsers have no locks. They keep files that nobody needs.
  if (!navigator.locks) return;
  // Both locks are asked for at once, so no other tab gets in between.
  navigator.locks.request(LOCK, { ifAvailable: true }, (lock) => lock && forgetUnused(needed)).catch(() => {});
  locked = new Promise((resolve) => {
    const untilClosed = new Promise<void>(() => {});
    navigator.locks.request(LOCK, { mode: "shared" }, () => (resolve(), untilClosed)).catch(() => resolve());
  });
}

/** If the browser does not allow it, the part can be changed until the page closes. */
export const keepFile = (key: string, file: Kept) =>
  locked.then(() => run("readwrite", (files) => files.put(file, key))).catch(() => {});

export const keptFile = (key: string): Promise<Kept | undefined> =>
  run("readonly", (files) => files.get(key)).catch(() => undefined);
