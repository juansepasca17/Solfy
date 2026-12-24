// Silabeo del español y reparto de la letra en las notas (una sílaba por nota, como en un karaoke).
// Sin dependencias: también corre en Node para las pruebas.

const VOCALES = 'aeiouáéíóúü';
const FUERTES = 'aeoáéíóú'; // í y ú acentuadas rompen el diptongo (hiato): cuentan como fuertes
const GRUPOS = new Set(['bl', 'br', 'cl', 'cr', 'dr', 'fl', 'fr', 'gl', 'gr', 'kl', 'kr', 'pl', 'pr', 'tr', 'tl', 'ch', 'll', 'rr']);

const esVocal = (c) => VOCALES.includes(c);

/**
 * Divide una palabra en sílabas: "corazón" -> ["co","ra","zón"], "pedacito" -> ["pe","da","ci","to"].
 * Reglas: VCV -> V-CV; VCCV -> VC-CV salvo grupos inseparables (bl, tr, ch, ll…);
 * VCCCV -> VCC-CV o VC-CCV según el grupo; hiato entre dos vocales fuertes; diptongo con vocal débil.
 * Conserva mayúsculas y puntuación pegada a la palabra.
 */
export function silabas(palabra) {
  const original = String(palabra);
  const m = /^([^\p{L}]*)([\p{L}]+)([^\p{L}]*)$/u.exec(original);
  if (!m) return [original];
  const [, antes, cuerpo, despues] = m;
  const w = cuerpo.toLowerCase();
  if (![...w].some(esVocal)) return [original];

  // núcleos vocálicos: posiciones donde empieza cada sílaba se deciden entre núcleos
  const cortes = [];
  let i = 0;
  const n = w.length;
  const nucleos = [];
  while (i < n) {
    if (esVocal(w[i])) {
      let j = i + 1;
      // diptongos/triptongos: se unen salvo dos fuertes seguidas (hiato)
      while (j < n && esVocal(w[j]) && !(FUERTES.includes(w[j - 1]) && FUERTES.includes(w[j]))) j++;
      nucleos.push([i, j]);
      i = j;
    } else i++;
  }
  for (let k = 0; k < nucleos.length - 1; k++) {
    const fin = nucleos[k][1];
    const ini = nucleos[k + 1][0];
    const cons = w.slice(fin, ini);
    let corte;
    if (cons.length === 0) corte = fin; // hiato
    else if (cons.length === 1) corte = fin;
    else if (cons.length === 2) corte = GRUPOS.has(cons) ? fin : fin + 1;
    else {
      const ult2 = cons.slice(-2);
      corte = GRUPOS.has(ult2) ? ini - 2 : ini - 1;
    }
    // "qu" y "gu" + e/i: la u es muda, ya queda en el núcleo; nada que hacer
    cortes.push(corte);
  }
  const partes = [];
  let desde = 0;
  for (const c of cortes) {
    partes.push(cuerpo.slice(desde, c));
    desde = c;
  }
  partes.push(cuerpo.slice(desde));
  partes[0] = antes + partes[0];
  partes[partes.length - 1] += despues;
  return partes.filter(Boolean);
}

/** Junta los pedazos ya silabeados ("ca-" + "ra,") en la palabra entera ("cara,") con sus tiempos. */
function unirSilabas(ws) {
  const out = [];
  for (const w of ws) {
    const prev = out[out.length - 1];
    if (prev && /-$/.test(prev.word)) out[out.length - 1] = { ...prev, word: prev.word.slice(0, -1) + w.word, end: Math.max(prev.end, w.end),
      ...(prev.parts ? {parts:prev.parts.concat(w.parts)} : {}) };
    else out.push({ ...w });
  }
  return out;
}

/**
 * Reparte la letra en las notas. Cada palabra ocupa las notas que se solapan con ella (hasta la siguiente
 * palabra); si cubre varias, se divide en sílabas: "Gi-" "ta-" "na". Devuelve un texto por nota
 * ('' si la nota no lleva sílaba, por ejemplo una nota sostenida de un melisma).
 * Con porPalabra = true no se divide: cada palabra entera va en su primera nota.
 */
export function letraPorNota(notes, words, porPalabra = false, owners = null) {
  const out = new Array(notes.length).fill('');
  if (!words || !words.length || !notes.length) return out;
  let ws = [...words].sort((a, b) => a.start - b.start);
  if (owners) ws = ws.map(w=>({...w,parts:[w]}));
  if (porPalabra) ws = unirSilabas(ws);
  let ni = 0;
  for (let k = 0; k < ws.length; k++) {
    const w = ws[k];
    const limite = k + 1 < ws.length ? ws[k + 1].start : Infinity;
    const fin = Math.max(w.end, Math.min(limite, w.start + 0.05));
    while (ni < notes.length && notes[ni].end <= w.start) ni++;
    // notas cuyo inicio cae en la palabra (o la nota que suena cuando empieza)
    const idx = [];
    for (let j = Math.max(0, ni - 1); j < notes.length && notes[j].start < Math.min(fin, limite); j++) {
      const n = notes[j];
      const ov = Math.min(n.end, fin) - Math.max(n.start, w.start);
      if (ov > 0 && (n.start >= w.start - 0.15 || idx.length === 0)) idx.push(j);
    }
    if (!idx.length) {
      // sin solape: la nota más cercana
      let best = -1;
      let bd = 0.5;
      notes.forEach((n, j) => {
        const d = Math.abs(n.start - w.start);
        if (d < bd) { bd = d; best = j; }
      });
      if (best >= 0) {
        out[best] = out[best] ? `${out[best]} ${w.word}` : w.word;
        if (owners) owners[best].push(...w.parts);
      }
      continue;
    }
    const libres = idx.filter((j) => !out[j]);
    // por palabra (como antes): la palabra entera en su primera nota
    const destino = porPalabra ? [libres.length ? libres[0] : idx[0]] : libres.length ? libres : [idx[0]];
    const sil = destino.length > 1 ? silabas(w.word) : [w.word];
    if (owners) for (const j of destino.slice(0,sil.length)) owners[j].push(...w.parts);
    if (sil.length <= destino.length) {
      sil.forEach((s, q) => {
        const j = destino[q];
        const guion = q < sil.length - 1 ? '-' : '';
        out[j] = out[j] ? `${out[j]} ${s}${guion}` : `${s}${guion}`;
      });
    } else {
      // más sílabas que notas: las que sobran van juntas en la última nota
      destino.forEach((j, q) => {
        const parte = q < destino.length - 1 ? `${sil[q]}-` : sil.slice(q).join('');
        out[j] = out[j] ? `${out[j]} ${parte}` : parte;
      });
    }
  }
  return out;
}

// Solo sustituir las palabras afectadas y sus sílabas hermanas.
export function corregirLetra(notes, words, byWord, labels) {
  const owners=notes.map(()=>[]);
  const before=letraPorNota(notes,words,byWord,owners);
  const touched=new Set(), replaced=new Set();
  labels.forEach((label,i)=>{ if(label!==before[i]) touched.add(i); });
  if(!touched.size) return null;
  const siblings=new Map();
  owners.forEach((group,i)=>group.forEach(w=>{
    if(!siblings.has(w)) siblings.set(w,[]);
    siblings.get(w).push(i);
  }));
  for(const i of touched) for(const w of owners[i]) {
    replaced.add(w);
    for(const j of siblings.get(w)) touched.add(j);
  }
  const result=(words||[]).filter(w=>!replaced.has(w));
  const lines=new Set();
  for(const i of [...touched].sort((a,b)=>a-b)) {
    if(!labels[i]) continue;
    const starts=owners[i].filter(w=>w.lineStart && !lines.has(w));
    starts.forEach(w=>lines.add(w));
    result.push({word:labels[i],start:notes[i].start,end:notes[i].end,...(starts.length?{lineStart:true}:{})});
  }
  return result.sort((a,b)=>a.start-b.start);
}
