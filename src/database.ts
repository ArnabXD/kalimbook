import type { SQLiteDatabase } from "expo-sqlite";

import type { LibraryFile, Song } from "./library";

type Db = Pick<
  SQLiteDatabase,
  "execSync" | "runSync" | "getAllSync" | "getFirstSync" | "withTransactionSync"
>;

/** A library the user added. `count` leaves out hidden songs. */
export type Source = { url: string; name: string; count: number };

/** Two libraries may use the same id, so the app's ids include the library. */
export const appId = (url: string, id: string) => `${url}#${id}`;

export const createTables = (db: Db) =>
  db.execSync(`
    CREATE TABLE IF NOT EXISTS sources (url TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS songs (
      id TEXT PRIMARY KEY NOT NULL,
      source TEXT NOT NULL,
      title TEXT NOT NULL,
      skipped INTEGER NOT NULL,
      data TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS songs_source ON songs (source);
  `);

/** Saves a library, replacing the songs it had before. */
export function saveSource(db: Db, url: string, { name, songs }: LibraryFile): void {
  const rows = JSON.stringify(songs.map((s) => ({ ...s, id: appId(url, s.id) })));
  db.withTransactionSync(() => {
    db.runSync("DELETE FROM songs WHERE source = ?", url);
    db.runSync(
      "INSERT INTO sources (url, name) VALUES (?, ?) ON CONFLICT (url) DO UPDATE SET name = excluded.name",
      url,
      name,
    );
    db.runSync(
      `INSERT INTO songs (id, source, title, skipped, data)
       SELECT value ->> 'id', ?, value ->> 'title', value ->> 'skipped', value FROM json_each(?)`,
      url,
      rows,
    );
  });
}

export const deleteSource = (db: Db, url: string) =>
  db.withTransactionSync(() => {
    db.runSync("DELETE FROM songs WHERE source = ?", url);
    db.runSync("DELETE FROM sources WHERE url = ?", url);
  });

export const readSources = (db: Db) =>
  db.getAllSync<Source>(
    `SELECT url, name, (SELECT count(*) FROM songs WHERE source = url AND skipped = 0) AS count
     FROM sources ORDER BY rowid`,
  );

/** The songs of every library, by title. Songs that drop notes (×) are hidden. */
export function readSongs(db: Db): Song[] {
  // One long string: handing over thousands of rows one by one is slower.
  const row = db.getFirstSync<{ json: string | null }>(
    "SELECT group_concat(data) AS json FROM (SELECT data FROM songs WHERE skipped = 0 ORDER BY title, id)",
  );
  return JSON.parse(`[${row?.json ?? ""}]`);
}
