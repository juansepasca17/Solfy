// Mapa de calor de notas falladas: por canción, cuántas veces acertaste o fallaste cada nota.
// Las notas se identifican por altura + inicio redondeado, así el mapa sobrevive a ediciones que no tocan esa nota.

export function claveNota(n) {
  return `${n.pitch}@${Math.round(n.start * 10) / 10}`;
}

/** Suma un intento. `detalle` = [{ idx, estado: 'hit' | 'half' | 'miss' }]. Devuelve el mapa (mutado). */
export function sumarIntento(mapa, notas, detalle) {
  for (const { idx, estado } of detalle || []) {
    const n = notas[idx];
    if (!n) continue;
    const k = claveNota(n);
    const e = mapa[k] || { ok: 0, mal: 0 };
    if (estado === 'hit') e.ok++;
    else e.mal += estado === 'half' ? 0.5 : 1;
    mapa[k] = e;
  }
  return mapa;
}

/** 0 (siempre bien) .. 1 (siempre mal), o null si nunca se cantó. */
export function fallo(mapa, n) {
  const e = mapa && mapa[claveNota(n)];
  if (!e) return null;
  const tot = e.ok + e.mal;
  return tot > 0 ? e.mal / tot : null;
}

/** Las notas más falladas (al menos 2 intentos), de peor a mejor. */
export function peores(mapa, notas, cuantas = 5) {
  return notas
    .map((n, idx) => ({ idx, f: fallo(mapa, n), e: mapa[claveNota(n)] }))
    .filter((x) => x.f != null && x.e.ok + x.e.mal >= 2 && x.f > 0.4)
    .sort((a, b) => b.f - a.f || a.idx - b.idx)
    .slice(0, cuantas);
}
