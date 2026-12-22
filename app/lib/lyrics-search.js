'use strict';

// El renderer nunca decide el protocolo, dominio ni ruta del navegador.
function lyricsSearchUrl(title) {
  if (typeof title !== 'string' || title.length > 160) throw new Error('Revisa el título.');
  const query = title.trim();
  if (!query || /[\\/\x00-\x1f]/.test(query)) throw new Error('Escribe solo el título y el artista.');
  const url = new URL('https://www.google.com/search');
  url.searchParams.set('q', query + ' letra');
  return url.href;
}

module.exports = { lyricsSearchUrl };
