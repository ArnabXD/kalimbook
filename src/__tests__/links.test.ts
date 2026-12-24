import assert from 'node:assert';
import { test } from 'node:test';
import { fileUrl, shareLink } from '../links';

test('finds the raw file of a repo or file page', () => {
  const raw = 'https://raw.githubusercontent.com/me/my.songs/main/songs.json';
  for (const page of ['', '/', '.git', '?tab=readme', '/blob/main/songs.json']) {
    assert.equal(fileUrl(` https://github.com/me/my.songs${page} `), raw);
  }
  assert.equal(fileUrl('https://github.com/me/blob'), 'https://raw.githubusercontent.com/me/blob/main/songs.json');
  assert.equal(fileUrl('https://github.com/me/r/blob/dev/a/b.json#L1'), 'https://raw.githubusercontent.com/me/r/dev/a/b.json');
  assert.equal(fileUrl('https://tangled.org/me.dev/r'), 'https://tangled.org/me.dev/r/raw/main/songs.json');
});

test('leaves other addresses alone, so saved libraries keep theirs', () => {
  for (const url of [
    'https://raw.githubusercontent.com/me/r/main/songs.json',
    'https://tangled.org/me.dev/r/raw/main/songs.json',
    'https://github.com/me/r/raw/main/songs.json',
    'https://example.com/songs.json?v=1',
  ]) assert.equal(fileUrl(url), url);
});

test('a share link keeps the whole address', () => {
  const url = 'https://example.com/a b.json?x=1&y=2#z';
  assert.equal(new URL(shareLink(url)).searchParams.get('url'), url);
});
