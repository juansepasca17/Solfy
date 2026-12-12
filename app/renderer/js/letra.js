// "Pegar letra": la letra real pegada por el usuario + los tiempos que reconoció Whisper.
// El texto correcto lo pone el usuario; los tiempos, la voz. Sin dependencias (corre en Node para las pruebas).

import { silabas } from './silabas.js';

/** Minúsculas, sin tildes ni puntuación: para comparar palabras. */
export function normalizar(palabra) {
  return String(palabra)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}]/gu, '');
}

/** Palabras de un texto pegado (respeta tildes y signos para mostrarlas tal cual). */
export function palabrasDe(texto) {
  return String(texto || '')
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ') // [Coro], (x2)…
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => normalizar(w));
}

/** Parecido entre dos palabras normalizadas: 1 = iguales, 0 = nada que ver (Levenshtein relativo). */
function parecido(a, b) {
  if (a === b) return 1;
  if (!a || !b) return 0;
  const m = a.length;
  const n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return 1 - prev[n] / Math.max(m, n);
}

/**
 * Alinea la letra pegada con las palabras reconocidas (programación dinámica, como un diff).
 * Las palabras que coinciden (o se parecen ≥ 0.6) toman los tiempos reconocidos; las demás se
 * reparten entre las vecinas. Devuelve [{word, start, end}] con el texto del usuario.
 */
export function alinearLetra(texto, reconocidas, duracion = 0) {
  const ref = palabrasDe(texto);
  const rec = (reconocidas || []).filter((w) => normalizar(w.word)).sort((a, b) => a.start - b.start);
  if (!ref.length) return [];
  if (!rec.length) return [];
  const R = ref.map(normalizar);
  const H = rec.map((w) => normalizar(w.word));
  const m = R.length;
  const n = H.length;
  // costo: emparejar (1 - parecido), saltar una palabra de cualquiera de las dos = 0.7
  const SALTO = 0.7;
  const cost = Array.from({ length: m + 1 }, () => new Float64Array(n + 1));
  const back = Array.from({ length: m + 1 }, () => new Uint8Array(n + 1));
  for (let i = 1; i <= m; i++) { cost[i][0] = i * SALTO; back[i][0] = 1; }
  for (let j = 1; j <= n; j++) { cost[0][j] = j * SALTO; back[0][j] = 2; }
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const p = parecido(R[i - 1], H[j - 1]);
      const diag = cost[i - 1][j - 1] + (p >= 0.6 ? 1 - p : 1.2);
      const up = cost[i - 1][j] + SALTO;
      const left = cost[i][j - 1] + SALTO;
      if (diag <= up && diag <= left) { cost[i][j] = diag; back[i][j] = 0; }
      else if (up <= left) { cost[i][j] = up; back[i][j] = 1; }
      else { cost[i][j] = left; back[i][j] = 2; }
    }
  }
  const match = new Array(m).fill(-1);
  for (let i = m, j = n; i > 0 || j > 0; ) {
    const b = back[i][j];
    if (i > 0 && j > 0 && b === 0) {
      // también se usa un emparejamiento "malo" como ancla de tiempo si las vecinas también son malas
      match[i - 1] = j - 1;
      i--; j--;
    } else if (i > 0 && (j === 0 || b === 1)) i--;
    else j--;
  }

  const out = ref.map((word, i) => ({ word, start: NaN, end: NaN }));
  match.forEach((j, i) => {
    if (j >= 0) { out[i].start = rec[j].start; out[i].end = rec[j].end; }
  });
  // las que quedaron sin tiempo: repartidas entre la anterior y la siguiente con tiempo
  const fin = duracion || rec[rec.length - 1].end + 1;
  let i = 0;
  while (i < m) {
    if (Number.isFinite(out[i].start)) { i++; continue; }
    let k = i;
    while (k < m && !Number.isFinite(out[k].start)) k++;
    const desde = i > 0 ? out[i - 1].end : Math.max(0, (k < m ? out[k].start : rec[0].start) - 0.4 * (k - i));
    const hasta = k < m ? out[k].start : Math.min(fin, desde + 0.4 * (k - i));
    const paso = Math.max(0.05, (hasta - desde) / (k - i));
    for (let q = i; q < k; q++) {
      out[q].start = desde + paso * (q - i);
      out[q].end = out[q].start + paso;
    }
    i = k;
  }
  // tiempos siempre crecientes y válidos
  for (let q = 1; q < m; q++) if (out[q].start < out[q - 1].start) out[q].start = out[q - 1].start;
  for (const w of out) if (!(w.end > w.start)) w.end = w.start + 0.1;
  return out;
}

/**
 * Sin palabras reconocidas: reparte las sílabas de la letra sobre las notas en orden (una por nota).
 * Útil para canciones sin transcripción o MIDI sin letra.
 */
export function letraSobreNotas(texto, notes) {
  const ref = palabrasDe(texto);
  const out = [];
  let ni = 0;
  for (const word of ref) {
    if (ni >= notes.length) break;
    const sil = silabas(word);
    const desde = notes[ni];
    const hasta = notes[Math.min(notes.length - 1, ni + sil.length - 1)];
    out.push({ word, start: desde.start, end: hasta.end });
    ni += sil.length;
  }
  return out;
}

/** Cuántas palabras de la letra pegada coincidieron con lo reconocido (para avisar al usuario). */
export function coincidencias(texto, reconocidas) {
  const R = new Set(palabrasDe(texto).map(normalizar));
  return (reconocidas || []).filter((w) => R.has(normalizar(w.word))).length;
}
