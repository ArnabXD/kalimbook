import type { SQLiteDatabase } from "expo-sqlite";

import type { LibraryFile, Song } from "./library";
import { type SongSummary, searchTextOf, summaryOf } from "./songs";

type Db = Pick<
  SQLiteDatabase,
  "execSync" | "runSync" | "getAllSync" | "getFirstSync" | "withTransactionSync"
>;

/** A library the user added. `count` leaves out hidden songs. */
export type Source = { url: string; name: string; count: number };

/** Two libraries may use the same id, so the app's ids include the library. */
export const appId = (url: string, id: string) => `${url}#${id}`;

/** A library's songs. Another library's address may be this one's followed by "#" and more. */
export function songsOf(songs: SongSummary[], sources: Source[], url: string): SongSummary[] {
  const prefix = appId(url, "");
  const others = sources.filter((s) => s.url.startsWith(prefix)).map((s) => appId(s.url, ""));
  return songs.filter((s) => s.id.startsWith(prefix) && !others.some((o) => s.id.startsWith(o)));
}

/** Raise this when the tables, `summaryOf` or `searchTextOf` change: saved songs are then stored again. */
const VERSION = 1;

/** Returns true when the database is new. */
export function createTables(db: Db): boolean {
  const now = db.getFirstSync<{ user_version: number }>("PRAGMA user_version");
  if (now?.user_version === VERSION) return false;
  db.withTransactionSync(() => {
    db.execSync(`
      CREATE TABLE IF NOT EXISTS sources (url TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS songs (source, data);
    `);
    const old = db.getAllSync<{ source: string; data: string }>("SELECT source, data FROM songs");
    db.execSync(`
      DROP TABLE songs;
      CREATE TABLE songs (
        id TEXT PRIMARY KEY NOT NULL,
        source TEXT NOT NULL,
        title TEXT NOT NULL,
        skipped INTEGER NOT NULL,
        summary TEXT NOT NULL,
        search TEXT NOT NULL,
        data TEXT NOT NULL
      );
      CREATE INDEX songs_source ON songs (source);
      -- Holds all readSummaries needs, in order, so starting the app skips the large rows.
      CREATE INDEX songs_list ON songs (title, id, summary) WHERE skipped = 0;
    `);
    for (const source of new Set(old.map((row) => row.source))) {
      const songs = old.filter((row) => row.source === source).map((row) => JSON.parse(row.data));
      insertSongs(db, source, songs);
    }
    db.execSync(`PRAGMA user_version = ${VERSION}`);
  });
  return !now?.user_version;
}

/** The songs must already have the app's ids. */
function insertSongs(db: Db, source: string, songs: Song[]): void {
  const rows = songs.map((s) => ({
    id: s.id,
    title: s.title,
    skipped: s.skipped,
    summary: summaryOf(s),
    search: searchTextOf(s),
    data: s,
  }));
  db.runSync(
    `INSERT INTO songs (id, source, title, skipped, summary, search, data)
     SELECT value ->> 'id', ?, value ->> 'title', value ->> 'skipped', value ->> 'summary',
       value ->> 'search', value ->> 'data'
     FROM json_each(?)`,
    source,
    JSON.stringify(rows),
  );
}

/** Saves a library, replacing the songs it had before. */
export function saveSource(db: Db, url: string, { name, songs }: LibraryFile): void {
  db.withTransactionSync(() => {
    db.runSync("DELETE FROM songs WHERE source = ?", url);
    db.runSync(
      "INSERT INTO sources (url, name) VALUES (?, ?) ON CONFLICT (url) DO UPDATE SET name = excluded.name",
      url,
      name,
    );
    insertSongs(
      db,
      url,
      songs.map((s) => ({ ...s, id: appId(url, s.id) })),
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

/** A whole library as its file had it, hidden songs too, for export. */
export function readLibrary(db: Db, url: string): LibraryFile {
  const { name } = db.getFirstSync<{ name: string }>("SELECT name FROM sources WHERE url = ?", url)!;
  const songs = db
    .getAllSync<{ data: string }>("SELECT data FROM songs WHERE source = ? ORDER BY rowid", url)
    .map(({ data }): Song => {
      const song = JSON.parse(data);
      return { ...song, id: song.id.slice(appId(url, "").length) };
    });
  return { name, songs };
}

/** What the song list needs from every library, by title. Songs that drop notes (×) are hidden. */
export function readSummaries(db: Db): SongSummary[] {
  // One long string: handing over thousands of rows one by one is slower.
  const row = db.getFirstSync<{ json: string | null }>(
    "SELECT group_concat(summary) AS json FROM (SELECT summary FROM songs WHERE skipped = 0 ORDER BY title, id)",
  );
  return JSON.parse(`[${row?.json ?? ""}]`);
}

export function readSong(db: Db, id: string): Song | null {
  const row = db.getFirstSync<{ data: string }>("SELECT data FROM songs WHERE id = ?", id);
  return row && JSON.parse(row.data);
}

/** Ids of the songs with this lowercase phrase in their title, credits or lyrics. */
export const findPhrase = (db: Db, phrase: string) =>
  new Set(
    db
      .getAllSync<{ id: string }>("SELECT id FROM songs WHERE instr(search, ?) > 0", phrase)
      .map((row) => row.id),
  );
