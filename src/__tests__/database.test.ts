import assert from 'node:assert';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createTables, deleteSource, findPhrase, readLibrary, readSong, readSources, readSummaries, saveSource, songsOf } from '../database';
import { parseLibrary } from '../library';
import { summaryOf } from '../songs';
import starter from '../starter.json';
import { songs } from './fixture';

/** expo-sqlite's calls on Node's SQLite, since the native module can't run here. */
function open(before = '') {
  const sql = new DatabaseSync(':memory:');
  const db: any = {
    execSync: (q: string) => sql.exec(q),
    runSync: (q: string, ...p: any[]) => sql.prepare(q).run(...p),
    getAllSync: (q: string, ...p: any[]) => sql.prepare(q).all(...p).map((r) => ({ ...r })),
    getFirstSync: (q: string, ...p: any[]) => sql.prepare(q).get(...p) ?? null,
    withTransactionSync: (task: () => void) => {
      sql.exec('BEGIN');
      try { task(); sql.exec('COMMIT'); } catch (e) { sql.exec('ROLLBACK'); throw e; }
    },
  };
  sql.exec(before);
  createTables(db);
  createTables(db); // runs on every start
  return db as Parameters<typeof createTables>[0];
}

test('only a new database asks for the starter tunes', () => {
  const db = open();
  assert.equal(createTables(db), false);
  db.execSync('PRAGMA user_version = 0; DROP TABLE songs; DROP TABLE sources');
  assert.equal(createTables(db), true);
});

test('the starter tunes are a valid library with nothing hidden', () => {
  const db = open();
  saveSource(db, A, parseLibrary(JSON.stringify(starter)));
  assert.equal(readSources(db)[0].count, starter.songs.length);
});

const A = 'https://a.example/songs.json';
const B = 'https://b.example/songs.json';

test('songs come back unchanged, by title, with the library in their id', () => {
  const db = open();
  assert.deepEqual([readSources(db), readSummaries(db)], [[], []]);
  saveSource(db, A, { name: 'A', songs });
  const byTitle = [...songs].sort((a, b) => (a.title < b.title ? -1 : 1)).map((s) => ({ ...s, id: `${A}#${s.id}` }));
  assert.deepEqual(readSummaries(db), byTitle.map(summaryOf));
  assert.deepEqual(byTitle.map((s) => readSong(db, s.id)), byTitle);
  assert.equal(readSong(db, 'gone'), null);
});

test('libraries with the same ids stay apart, and songs with notes out of range are listed', () => {
  const db = open();
  saveSource(db, B, { name: 'B', songs: [songs[0], { ...songs[1], skipped: 2 }] });
  saveSource(db, A, { name: 'A', songs });
  assert.deepEqual(readSources(db), [{ url: B, name: 'B', count: 2 }, { url: A, name: 'A', count: songs.length }]);
  deleteSource(db, A);
  assert.deepEqual(readSummaries(db).map((s) => s.id), [`${B}#${songs[1].id}`, `${B}#${songs[0].id}`]);
  assert.deepEqual(readSummaries(db).map((s) => s.skipped), [2, 0]);
});

test('an exported library reads back as it was saved', () => {
  const db = open();
  const file = { name: 'A', songs: [songs[0], { ...songs[1], skipped: 2 }] };
  saveSource(db, A, file);
  assert.deepEqual(parseLibrary(JSON.stringify(readLibrary(db, A))), parseLibrary(JSON.stringify(file)));
});

test('an update replaces the songs, and a failed one keeps the old', () => {
  const db = open();
  saveSource(db, A, { name: 'A', songs });
  saveSource(db, A, { name: 'New', songs: [songs[2]] });
  assert.throws(() => saveSource(db, A, { name: 'Broken', songs: [songs[0], songs[0]] }));
  assert.deepEqual(readSources(db), [{ url: A, name: 'New', count: 1 }]);
  assert.deepEqual(readSummaries(db).map((s) => s.title), [songs[2].title]);
});

test('finds a phrase in lyrics and credits, taken literally', () => {
  const db = open();
  saveSource(db, A, { name: 'A', songs });
  assert.deepEqual([...findPhrase(db, 'star up')], [`${A}#${songs[0].id}`]);
  assert.deepEqual([...findPhrase(db, 'nobody known')], [`${A}#${songs[0].id}`]);
  assert.equal(findPhrase(db, '%').size, 0);
});

test('keeps the songs of the first database version', () => {
  const song = { ...songs[0], id: `${A}#1`, title: "It's" };
  const db = open(`
    CREATE TABLE sources (url TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL);
    CREATE TABLE songs (id TEXT PRIMARY KEY NOT NULL, source TEXT NOT NULL, title TEXT NOT NULL, skipped INTEGER NOT NULL, data TEXT NOT NULL);
    CREATE INDEX songs_source ON songs (source);
    INSERT INTO sources VALUES ('${A}', 'A');
    INSERT INTO songs VALUES ('${song.id}', '${A}', 'It''s', 0, '${JSON.stringify(song).replaceAll("'", "''")}');
  `);
  assert.deepEqual(readSources(db), [{ url: A, name: 'A', count: 1 }]);
  assert.deepEqual([readSummaries(db), readSong(db, song.id)], [[summaryOf(song)], song]);
});

test('a library lists only its own songs, even if another address starts with its own', () => {
  const db = open();
  const longer = `${A}#more`;
  saveSource(db, A, { name: 'A', songs });
  saveSource(db, longer, { name: 'More', songs });
  saveSource(db, B, { name: 'B', songs });
  const own = songsOf(readSummaries(db), readSources(db), A).map((s) => s.id).sort();
  assert.deepEqual(own, songs.map((s) => `${A}#${s.id}`).sort());
});
