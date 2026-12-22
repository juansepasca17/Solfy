// Evaluación independiente del puntaje de canción. La altura llega en MIDI
// fraccionario y el reloj en segundos. Los huecos no prolongan la última nota.
import { ScoreSession } from './scoring.js';

function mediana(valores) {
  const a = [...valores].sort((x, y) => x - y);
  const i = Math.floor(a.length / 2);
  return a.length % 2 ? a[i] : (a[i - 1] + a[i]) / 2;
}

export function evaluarNota(lecturas, objetivo, inicio, fin, nivel = 'normal') {
  const duracion = fin - inicio;
  if (![objetivo, inicio, fin].every(Number.isFinite) || duracion <= 0)
    throw new RangeError('Objetivo o intervalo inválido');
  const sesion = new ScoreSession([{ start: inicio, end: fin, pitch: objetivo }], { level: nivel });
  const errores = [];
  let anterior = null;
  let captura = 0;
  let voz = 0;
  for (const { t, midi } of lecturas) {
    if (!Number.isFinite(t) || t < inicio || t > fin || (anterior && t <= anterior.t)) continue;
    if (anterior) {
      const dt = Math.min(t - anterior.t, 0.05);
      captura += dt;
      if (Number.isFinite(anterior.midi)) voz += dt;
    }
    sesion.frame(t, Number.isFinite(midi) ? midi : null);
    if (Number.isFinite(midi)) errores.push((midi - objetivo) * 100);
    anterior = { t, midi };
  }
  const cobertura = voz / duracion;
  if (captura / duracion < 0.8) return { estado: 'captura incompleta', cobertura };
  if (voz < 0.3 || cobertura < 0.5 || errores.length < 8)
    return { estado: 'voz insuficiente', cobertura };
  const centro = mediana(errores);
  return {
    estado: 'medida', cobertura, centro, puntos: sesion.result().score,
    errorAbsoluto: mediana(errores.map(Math.abs)),
    dispersion: mediana(errores.map(e => Math.abs(e - centro))),
  };
}
