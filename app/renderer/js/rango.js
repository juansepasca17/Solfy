// Rango vocal del usuario y tono sugerido. Sin dependencias (corre en Node para las pruebas).
//
// Se acumula un histograma de las notas que cantas en "Tu turno" (una lectura cada ~10 ms).
// Tu rango cómodo = del percentil 5 al 95, ignorando notas sueltas.

const MIN_LECTURAS = 300; // ~3 s de canto antes de dar un rango

/** Histograma { "60": cuántas lecturas, ... } → { bajo, alto, lecturas } o null si hay pocos datos. */
export function rangoDe(hist) {
  const pares = Object.entries(hist || {})
    .map(([k, v]) => [Number(k), Number(v)])
    .filter(([k, v]) => Number.isFinite(k) && v > 0)
    .sort((a, b) => a[0] - b[0]);
  const total = pares.reduce((s, [, v]) => s + v, 0);
  if (total < MIN_LECTURAS) return null;
  const percentil = (p) => {
    let acc = 0;
    for (const [k, v] of pares) {
      acc += v;
      if (acc >= total * p) return k;
    }
    return pares[pares.length - 1][0];
  };
  return { bajo: percentil(0.05), alto: percentil(0.95), lecturas: total };
}

/** Suma una lectura del micrófono (MIDI con decimales) al histograma. */
export function sumarLectura(hist, midi) {
  if (midi == null || !Number.isFinite(midi) || midi < 28 || midi > 96) return hist;
  const k = String(Math.round(midi));
  hist[k] = (hist[k] || 0) + 1;
  return hist;
}

/**
 * Transposición (−12..12) que deja más tiempo de la melodía dentro de tu rango.
 * Empate: la más cercana a 0. Devuelve { tono, dentro } (dentro = % del tiempo dentro del rango).
 */
export function tonoSugerido(notas, rango) {
  if (!rango || !notas || !notas.length) return null;
  let mejor = null;
  const total = notas.reduce((s, n) => s + Math.max(0, n.end - n.start), 0) || 1;
  for (let t = -12; t <= 12; t++) {
    let fuera = 0;
    for (const n of notas) {
      const p = n.pitch + t;
      const d = p < rango.bajo ? rango.bajo - p : p > rango.alto ? p - rango.alto : 0;
      fuera += d * Math.max(0, n.end - n.start); // cuánto te pasas, ponderado por duración
    }
    const dentro = notas.reduce((s, n) => s + (n.pitch + t >= rango.bajo && n.pitch + t <= rango.alto ? n.end - n.start : 0), 0) / total;
    if (!mejor || fuera < mejor.fuera - 1e-9 || (Math.abs(fuera - mejor.fuera) < 1e-9 && Math.abs(t) < Math.abs(mejor.tono))) {
      mejor = { tono: t, fuera, dentro: Math.round(dentro * 100) };
    }
  }
  return { tono: mejor.tono, dentro: mejor.dentro };
}
