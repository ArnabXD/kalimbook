import assert from 'node:assert';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createTables, deleteSource, readSongs, readSources, saveSource } from '../database';
import { songs } from './fixture';

/** expo-sqlite's calls on Node's SQLite, since the native module can't run here. */
function open() {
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
  createTables(db);
  createTables(db); // runs on every start
  return db as Parameters<typeof createTables>[0];
}
const A = 'https://a.example/songs.json';
const B = 'https://b.example/songs.json';

test('songs come back unchanged, by title, with the library in their id', () => {
  const db = open();
  assert.deepEqual([readSources(db), readSongs(db)], [[], []]);
  saveSource(db, A, { name: 'A', songs });
  const byTitle = [...songs].sort((a, b) => (a.title < b.title ? -1 : 1));
  assert.deepEqual(readSongs(db), byTitle.map((s) => ({ ...s, id: `${A}#${s.id}` })));
});

test('libraries with the same ids stay apart, and hidden songs are not counted', () => {
  const db = open();
  saveSource(db, B, { name: 'B', songs: [songs[0], { ...songs[1], skipped: 2 }] });
  saveSource(db, A, { name: 'A', songs });
  assert.deepEqual(readSources(db), [{ url: B, name: 'B', count: 1 }, { url: A, name: 'A', count: songs.length }]);
  deleteSource(db, A);
  assert.deepEqual(readSongs(db).map((s) => s.id), [`${B}#${songs[0].id}`]);
});

test('an update replaces the songs, and a failed one keeps the old', () => {
  const db = open();
  saveSource(db, A, { name: 'A', songs });
  saveSource(db, A, { name: 'New', songs: [songs[2]] });
  assert.throws(() => saveSource(db, A, { name: 'Broken', songs: [songs[0], songs[0]] }));
  assert.deepEqual(readSources(db), [{ url: A, name: 'New', count: 1 }]);
  assert.deepEqual(readSongs(db).map((s) => s.title), [songs[2].title]);
});
