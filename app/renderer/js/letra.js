// "Pegar letra": la letra real pegada por el usuario + los tiempos que reconoció Whisper.
// El texto correcto lo pone el usuario; los tiempos, la voz. Sin dependencias (corre en Node para las pruebas).

import { silabas } from './silabas.js';

// LRC simple: una o varias marcas por verso. El archivo da el inicio de
// cada línea, no la duración de cada palabra. Estas últimas son estimadas.
export function leerLrc(texto, duracion) {
  const marcas = [];
  const offset = Number(texto.match(/^\s*\[offset:([+-]?\d+)\]/im)?.[1] || 0) / 1000;
  for (const linea of texto.split(/\r?\n/)) {
    const patron = /\[(\d{1,3}):([0-5]\d)(?:[.:](\d{1,3}))?\]/g;
    const tiempos = [...linea.matchAll(patron)];
    if (!tiempos.length) continue;
    const verso = linea.replace(patron, '').trim();
    for (const [, min, seg, fraccion] of tiempos) {
      const start = Math.max(0, Number(min)*60 + Number(seg) + Number('0.'+(fraccion || '0')) + offset);
      if (start < duracion) marcas.push({ start, verso });
    }
  }
  marcas.sort((a,b) => a.start - b.start);
  const out = [];
  for (let i=0; i<marcas.length; i++) {
    const { start, verso } = marcas[i];
    const palabras = palabrasDe(verso);
    const fin = Math.min(marcas[i+1]?.start ?? duracion, start + Math.max(1, palabras.length * 0.65));
    if (!palabras.length || fin <= start) continue;
    if (out.length + palabras.length > 20000) throw new Error('Demasiadas palabras en el LRC.');
    const paso = (fin - start) / palabras.length;
    palabras.forEach((word,j) => out.push({word, start:start + j*paso, end:start + (j+1)*paso,
      ...(out.length && j === 0 ? {lineStart:true} : {})}));
  }
  return out;
}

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
    .replace(/\[[^\]]*\]|\(\s*(?:x\s*\d+|\d+\s*x|coro|estribillo|verse|chorus|intro|instrumental)\s*\)/gi, ' ')
    .replace(/[()\\]/g, ' ') // conservar las respuestas cantadas entre paréntesis
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => normalizar(w));
}

/** Parecido entre dos palabras normalizadas: 1 = iguales, 0 = nada que ver (Levenshtein relativo). */
function parecido(a, b, fila) {
  if (a === b) return 1;
  if (!a || !b) return 0;
  const m = a.length;
  const n = b.length;
  // Ninguna alineación puede salvar una diferencia de longitud mayor al 40 %.
  if (Math.abs(m - n) > 0.4 * Math.max(m, n)) return 0;
  for (let j = 0; j <= n; j++) fila[j] = j;
  for (let i = 1; i <= m; i++) {
    let diagonal = fila[0];
    fila[0] = i;
    for (let j = 1; j <= n; j++) {
      const arriba = fila[j];
      fila[j] = Math.min(arriba + 1, fila[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = arriba;
    }
  }
  return 1 - fila[n] / Math.max(m, n);
}

/**
 * Alinea la letra pegada con las palabras reconocidas (programación dinámica, como un diff).
 * Las palabras que coinciden (o se parecen ≥ 0.6) toman los tiempos reconocidos; las demás se
 * reparten entre las vecinas. Devuelve [{word, start, end}] con el texto del usuario.
 */
export function alinearLetra(texto, reconocidas, duracion = 0, informe = null, notas = []) {
  const ref = palabrasDe(texto);
  const rec = (reconocidas || []).filter((w) => normalizar(w.word)).sort((a, b) => a.start - b.start);
  if (!ref.length) return [];
  if (!rec.length) return [];
  // Las copias completas de un estribillo pueden faltar en directo.
  // Permitir un salto de bloque evita casar palabras sueltas de dos copias.
  const blocks = new Map();
  const rows = texto.split(/\r?\n/).map(l=>palabrasDe(l).map(normalizar)).filter(l=>l.length);
  let endRow=0, nextRow=0;
  for(let r=0;r<rows.length;r++){
    endRow+=rows[r].length;
    if(r<nextRow) continue;
    for(let size=1;size<=12 && r+1>=size && r+size<rows.length;size++){
      if(r+1-size<nextRow) break;
      const a=rows.slice(r+1-size,r+1).flat();
      if(a.length<8 || a.join(' ')!==rows.slice(r+1,r+1+size).flat().join(' ')) continue;
      blocks.set(endRow,a.length);
      nextRow=r+1;
      let end=endRow;
      while(nextRow+size<=rows.length && rows.slice(nextRow,nextRow+size).flat().join(' ')===a.join(' ')){
        end+=a.length;
        blocks.set(end,a.length);
        nextRow+=size;
      }
      break;
    }
  }
  const R = ref.map(normalizar);
  const H = rec.map((w) => normalizar(w.word));
  const m = R.length;
  const n = H.length;
  if (m*n > 8000000 || R.some(w => w.length > 100) || H.some(w => w.length > 100))
    throw new Error('La letra es demasiado extensa. Revisa el texto antes de sincronizar.');
  // costo: emparejar (1 - parecido), saltar una palabra de cualquiera de las dos = 0.7
  const SALTO = 0.7;
  // Solo se necesita la fila anterior para calcular el coste. Para reconstruir
  // el camino se guarda una dirección por celda.
  let prev = new Float64Array(n + 1);
  let cur = new Float64Array(n + 1);
  const fila = new Uint32Array(H.reduce((max, w) => Math.max(max, w.length), 0) + 1);
  const checkpoints=new Map();
  const starts=new Set([...blocks].map(([end,len])=>end-len));
  const back = Array.from({ length: m + 1 }, () => new Uint8Array(n + 1));
  for (let j = 1; j <= n; j++) { prev[j] = j * SALTO; back[0][j] = 2; }
  for (let i = 1; i <= m; i++) {
    if(starts.has(i-1)) checkpoints.set(i-1,prev.slice());
    cur[0] = i * SALTO;
    back[i][0] = 1;
    for (let j = 1; j <= n; j++) {
      const p = parecido(R[i - 1], H[j - 1], fila);
      const diag = prev[j - 1] + (p >= 0.6 ? 1 - p : 1.2);
      const up = prev[j] + SALTO;
      const left = cur[j - 1] + SALTO;
      if (diag <= up && diag <= left) cur[j] = diag;
      else if (up <= left) { cur[j] = up; back[i][j] = 1; }
      else { cur[j] = left; back[i][j] = 2; }
    }
    const len=blocks.get(i);
    if(len){
      const prior=checkpoints.get(i-len);
      for(let j=0;j<=n;j++){
        const skip=prior[j]+len*0.18;
        if(skip<cur[j]) { cur[j]=skip; back[i][j]=3; }
      }
      checkpoints.delete(i-len);
    }
    [prev, cur] = [cur, prev];
  }
  const skipped=new Set();
  const match = new Array(m).fill(-1);
  for (let i = m, j = n; i > 0 || j > 0; ) {
    const b = back[i][j];
    if(b===3){
      const len=blocks.get(i);
      for(let k=i-len;k<i;k++) skipped.add(k);
      i-=len;
      continue;
    }
    if (i > 0 && j > 0 && b === 0) {
      if (parecido(R[i-1],H[j-1],fila)>=0.6 && rec[j-1].end>rec[j-1].start)
        match[i - 1] = j - 1;
      i--; j--;
    } else if (i > 0 && (j === 0 || b === 1)) i--;
    else j--;
  }

  const out = ref.map((word, i) => ({ word, start: NaN, end: NaN }));
  for(const k of skipped) out[k].pending=true;
  const filas = texto.split(/\r?\n/);
  let offset = 0;
  filas.forEach((line, index) => {
    const len = palabrasDe(line).length;
    if (!len) return;
    if (offset && out[offset]) out[offset].lineStart = true;
    if (len >= 3 && !match.slice(offset,offset+len).some(j=>j>=0)) {
      for (let k=offset;k<offset+len;k++) out[k].pending=true;
    }
    if (informe) {
      const anchors = match.slice(offset,offset+len).filter((j,k) =>
        j >= 0 && rec[j].end > rec[j].start && parecido(R[offset+k], H[j], fila) >= 0.6);
      informe.push({line:index+1, anchors:anchors.length, words:len});
    }
    offset += len;
  });
  match.forEach((j, i) => {
    if (j >= 0) { out[i].start = rec[j].start; out[i].end = rec[j].end; }
  });
  // las que quedaron sin tiempo: repartidas entre la anterior y la siguiente con tiempo
  const fin = duracion || rec[rec.length - 1].end + 1;
  let i = 0;
  while (i < m) {
    if (skipped.has(i)) {
      // Posición provisional solo para revisión. No consume tiempo cantado.
      const t=i ? out[i-1].end : 0;
      out[i].start=out[i].end=t;
      i++;
      continue;
    }
    if (Number.isFinite(out[i].start)) { i++; continue; }
    let k = i;
    while (k < m && !skipped.has(k) && !Number.isFinite(out[k].start)) k++;
    let next=k;
    while(next<m && !Number.isFinite(out[next].start)) next++;
    let desde = i > 0 ? out[i - 1].end : Math.max(0, (next < m ? out[next].start : rec[0].start) - 0.4 * (k - i));
    let hasta = next < m ? out[next].start : Math.min(fin, desde + 0.4 * (k - i));
    // Si el reconocedor juntó palabras, compartir el intervalo contiguo.
    if (hasta-desde < .05*(k-i) && k-i < 3 && k===next && !skipped.has(i-1)) {
      if (i>0 && hasta>out[i-1].start) {
        desde=out[i-1].end=out[i-1].start+(hasta-out[i-1].start)/(k-i+1);
      } else if(k<m && out[k].end>desde) {
        hasta=out[k].start=out[k].end-(out[k].end-desde)/(k-i+1);
      }
    }
    // Usar los ataques dentro del hueco para no extender el texto sobre un silencio.
    const ataques = notas.filter(n=>n.start>=desde && n.start<hasta && n.end>n.start);
    if (ataques.length >= k-i && hasta-desde > 0.8) {
      const pesos = ref.slice(i,k).map(w=>Math.max(1,silabas(w).length));
      let extra = ataques.length-pesos.length, total = pesos.reduce((a,b)=>a+b,0), pos=0;
      for (let q=i; q<k; q++) {
        const peso=pesos[q-i], mas=Math.round(extra*peso/total);
        out[q].start=ataques[pos].start;
        pos+=1+mas;
        out[q].end=Math.min(hasta,ataques[pos-1].end);
        extra-=mas;
        total-=peso;
      }
      i=k;
      continue;
    }
    const paso = (hasta - desde) / (k - i);
    for (let q = i; q < k; q++) {
      if (paso < 0.1 || (k-i >= 3 && !ataques.length && notas.length)) out[q].pending=true;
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

// Solo proponer una reducción si varias líneas idénticas se repiten seguidas.
// Contar frases distintivas en la voz, descontando las copias en otras estrofas.
export function revisarRepeticiones(texto, rec) {
  const lines=texto.split(/\r?\n/);
  const rows=lines.map((s,i)=>({i,key:palabrasDe(s).map(normalizar).join(' ')})).filter(r=>r.key);
  if(rows.length<4 || rows.length>4000) return null;
  function triples(ws) {
    const counts=new Map();
    for(let i=2;i<ws.length;i++) {
      const key=ws.slice(i-2,i+1).join(' ');
      counts.set(key,(counts.get(key)||0)+1);
    }
    return counts;
  }
  const actual=triples(rec.map(w=>normalizar(w.word)).filter(Boolean));
  const expected=triples(rows.flatMap(r=>r.key.split(' ')));
  for(let i=0;i<rows.length;i++) for(let size=2;size<=12 && i+size*2<=rows.length;size++) {
    if(rows[i].key!==rows[i+size].key) continue;
    const block=rows.slice(i,i+size);
    let copies=1;
    while(block.every((r,j)=>r.key===rows[i+copies*size+j]?.key)) copies++;
    if(copies<2) continue;
    const words=block.flatMap(r=>r.key.split(' '));
    if(words.length<8) continue;
    const votes=[];
    for(const [key,count] of triples(words)) {
      if(count!==1) continue;
      const matches=(actual.get(key)||0)-(expected.get(key)-copies);
      if(matches>0) votes.push(matches);
    }
    if(votes.length<2) continue;
    const keep=Math.max(...votes);
    if(keep>=copies) continue;
    const first=rows[i+keep*size].i, last=rows[i+copies*size-1].i;
    return {first:first+1,last:last+1,copies,keep,
      text:lines.slice(0,first).concat(lines.slice(last+1)).join('\n')};
  }
  return null;
}

/**
 * Sin palabras reconocidas: reparte las sílabas de la letra sobre las notas en orden (una por nota).
 * Útil para canciones sin transcripción o MIDI sin letra.
 */
export function letraSobreNotas(texto, notes) {
  const ref = texto.split(/\r?\n/).flatMap(line => palabrasDe(line).map((word,i) => ({word, first:i===0})));
  const out = [];
  let ni = 0;
  for (const {word,first} of ref) {
    if (ni >= notes.length) break;
    const sil = silabas(word);
    const desde = notes[ni];
    const hasta = notes[Math.min(notes.length - 1, ni + sil.length - 1)];
    out.push({ word, start: desde.start, end: hasta.end, ...(out.length && first ? {lineStart:true} : {}) });
    ni += sil.length;
  }
  return out;
}

/** Cuántas palabras de la letra pegada coincidieron con lo reconocido (para avisar al usuario). */
export function coincidencias(texto, reconocidas) {
  const R = new Set(palabrasDe(texto).map(normalizar));
  return (reconocidas || []).filter((w) => R.has(normalizar(w.word))).length;
}

// Se revisan las notas originales, incluso cuando se practica la versión fácil.
export function revisarEntradas(words, notes) {
  const avisos = [];
  const orden = words.map((w,i) => i).sort((a,b) => words[a].start - words[b].start);
  const ns = [...notes].sort((a,b) => a.start-b.start);
  let j = 0;
  for (const i of orden) {
    const w = words[i];
    while (j < ns.length && ns[j].end < w.start - 0.15) j++;
    const n = ns[j];
    if (!w.pending && n && n.start <= Math.min(w.end + 0.15, w.start + 0.6)) continue;
    const min = Math.max(0, words[i-1]?.end ?? 0);
    const max = Math.min(w.end, words[i+1]?.start ?? Infinity) - 0.03;
    // No proponer una nota de otra palabra ni modificar intervalos ya solapados.
    const sugerencia = n && n.start >= min && n.start <= max ? n.start : null;
    avisos.push({i, min, max, sugerencia});
  }
  return avisos;
}
