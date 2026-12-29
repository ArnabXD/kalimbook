/** Keeps the MIDI files of songs. localStorage holds only text, and too little of it. */
type Kept = { bytes: Uint8Array; part: number };

const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("playlists", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("midi");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
let db: Promise<IDBDatabase> | undefined;

type Files = Omit<IDBObjectStore, "get" | "put"> & {
  get(key: string): IDBRequest<Kept | undefined>;
  put(value: Kept, key: string): IDBRequest<IDBValidKey>;
};

/** Runs one request. Rejects if the browser allows no storage or has no room. */
export async function store<T>(mode: IDBTransactionMode, ask: (files: Files) => IDBRequest<T>): Promise<T> {
  const files = (await (db ??= open())).transaction("midi", mode).objectStore("midi");
  return new Promise((resolve, reject) => {
    const request = ask(files);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
