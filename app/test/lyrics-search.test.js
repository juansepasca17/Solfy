'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {lyricsSearchUrl} = require('../lib/lyrics-search');

test('búsqueda de letra con título como un único parámetro', () => {
  const title = '¡Qué canción! & otra #2? &x=3';
  const url = new URL(lyricsSearchUrl(title));
  assert.equal(url.origin + url.pathname, 'https://www.google.com/search');
  assert.deepEqual([...url.searchParams], [['q', title + ' letra']]);
  assert.equal(url.hash, '');
});
test('no envía rutas, enlaces ni consultas vacías', () => {
  for (const s of [' ', 'C:\\musica\\toma.mp3', '/home/yo', 'https://example.com', 'a'.repeat(161), null]) {
    assert.throws(() => lyricsSearchUrl(s));
  }
});
