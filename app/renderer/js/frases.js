// Frases: tramos de la melodía separados por silencios. Sirven para practicar frase por frase
// ("repetir hasta lograrlo"), como en las apps de canto. Sin dependencias (corre en Node para las pruebas).

/**
 * Divide las notas en frases: una pausa de al menos `pausa` segundos (o un salto grande) corta la frase.
 * Frases demasiado cortas se unen con la siguiente. Devuelve [{start, end, first, last}].
 */
export function detectarFrases(notes, { pausa = 0.6, minDur = 2.5, maxDur = 14 } = {}) {
  if (!notes.length) return [];
  const crudas = [];
  let first = 0;
  for (let i = 1; i <= notes.length; i++) {
    const corta = i === notes.length || notes[i].start - notes[i - 1].end >= pausa || notes[i].start - notes[first].start > maxDur;
    if (corta) {
      crudas.push({ start: notes[first].start, end: notes[i - 1].end, first, last: i - 1 });
      first = i;
    }
  }
  // unir frases muy cortas (un "¡eh!" suelto) con la siguiente, sin pasar de maxDur
  const out = [];
  for (const f of crudas) {
    const prev = out[out.length - 1];
    if (prev && prev.end - prev.start < minDur && f.end - prev.start <= maxDur) {
      prev.end = f.end;
      prev.last = f.last;
    } else out.push({ ...f });
  }
  const ultima = out[out.length - 1];
  if (out.length > 1 && ultima.end - ultima.start < minDur && ultima.end - out[out.length - 2].start <= maxDur) {
    const prev = out[out.length - 2];
    prev.end = ultima.end;
    prev.last = ultima.last;
    out.pop();
  }
  return out;
}

/** Índice de la frase que contiene (o sigue a) el instante t. */
export function fraseEn(frases, t) {
  for (let i = 0; i < frases.length; i++) if (t < frases[i].end) return i;
  return frases.length - 1;
}

// Una sugerencia opcional. Evita diagnosticar desafinación si falta señal.
export function recomendarFrase(frases, session) {
  let best = null;
  for (const f of frases) {
    let frames = 0, voiced = 0, high = 0, low = 0;
    const difficult=[];
    for (let idx = f.first; idx <= f.last; idx++) {
      const st = session.stats.get(idx);
      if (!st) continue;
      frames += st.frames;
      voiced += st.voiced;
      high += st.high;
      low += st.low;
      const wrong=st.high+st.low;
      if(st.voiced>=6 && st.voiced>=st.frames*0.6 && wrong/st.voiced>=0.35) {
        const n=session.notes[idx];
        difficult.push({pitch:n.pitch+session.transpose,start:n.start,ratio:wrong/st.voiced,
          direction:st.high>2*st.low?'agudo':st.low>2*st.high?'grave':'variable'});
      }
    }
    if (!difficult.length || voiced < 12 || voiced < frames * 0.6) continue;
    const ratio = (high + low) / voiced;
    if (ratio < 0.35 || (best && ratio <= best.ratio)) continue;
    const direction = high > low * 2 ? 'agudo' : low > high * 2 ? 'grave' : 'variable';
    difficult.sort((a,b)=>b.ratio-a.ratio || a.start-b.start);
    best = { start:f.start, end:f.end, target:difficult[0].pitch, direction, ratio, difficult:difficult.slice(0,3) };
  }
  return best;
}
