// Puntaje: por cada lectura del micrófono dentro de una nota objetivo
//   dentro de `full` cents = 1, dentro de `half` cents = 0.5, fuera o en silencio = 0.
// Nota acertada = al menos `hit` de sus lecturas dentro de `full` cents.
// Los primeros `graceS` segundos de cada nota no cuentan (el "ataque": nadie entra clavado al instante).
// Puntaje final = promedio de las notas ponderado por duración (0–100).

/** Niveles de exigencia (Ajustes → Exigencia del puntaje). "strict" es el criterio de Solfy ≤ 0.3. */
export const LEVELS = {
  relaxed: { full: 100, half: 150, hit: 0.5, graceS: 0.15 },
  normal: { full: 75, half: 125, hit: 0.55, graceS: 0.08 },
  strict: { full: 50, half: 100, hit: 0.6, graceS: 0 },
};

// El reloj de la canción avanza a la velocidad de reproducción durante el retardo.
export function tiempoLectura(posicion, velocidad, ahora, instante, latenciaMs) {
  return posicion - (Math.max(0, ahora - instante) + latenciaMs / 1000) * velocidad;
}

export function centsDiff(user, target, octaveFree) {
  let d = (user - target) * 100;
  if (octaveFree) d = ((((d + 600) % 1200) + 1200) % 1200) - 600;
  return d;
}

export function gradeFor(score) {
  if (score >= 90) return 'S';
  if (score >= 75) return 'A';
  if (score >= 60) return 'B';
  if (score >= 40) return 'C';
  return 'D';
}

export class ScoreSession {
  constructor(notes, { transpose = 0, octaveFree = false, tuningCents = 0, level = 'normal' } = {}) {
    this.notes = notes;
    this.transpose = transpose;
    this.octaveFree = octaveFree;
    this.tuning = tuningCents / 100;
    this.level = LEVELS[level] ? level : 'normal';
    this.rule = LEVELS[this.level];
    this.stats = new Map(); // idx -> {frames, sum, good}
  }

  _noteAt(t) {
    const ns = this.notes;
    let lo = 0;
    let hi = ns.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (ns[mid].end <= t) lo = mid + 1;
      else hi = mid;
    }
    return lo < ns.length && ns[lo].start <= t ? lo : -1;
  }

  /** userMidi: MIDI del micrófono (o null). Devuelve {idx, cents} o null si no hay nota objetivo. */
  frame(songTime, userMidi) {
    const idx = this._noteAt(songTime);
    if (idx < 0) return null;
    const n = this.notes[idx];
    let cents = null;
    if (userMidi != null) cents = centsDiff(userMidi - this.tuning, n.pitch + this.transpose, this.octaveFree);
    // el ataque de la nota no cuenta (salvo en notas tan cortas que se quedarían sin lecturas)
    const grace = Math.min(this.rule.graceS, (n.end - n.start) * 0.3);
    if (songTime - n.start < grace) return { idx, cents };
    const st = this.stats.get(idx) || { frames: 0, sum: 0, good: 0, voiced: 0, high: 0, low: 0 };
    st.frames++;
    if (cents != null) {
      st.voiced++;
      if (cents > this.rule.full) st.high++;
      if (cents < -this.rule.full) st.low++;
      const a = Math.abs(cents);
      if (a <= this.rule.full) {
        st.sum += 1;
        st.good++;
      } else if (a <= this.rule.half) st.sum += 0.5;
    }
    this.stats.set(idx, st);
    return { idx, cents };
  }

  /** ¿La lectura está afinada según el nivel? (la bolita verde brilla) */
  inTune(cents) {
    return cents != null && Math.abs(cents) <= this.rule.full;
  }

  noteRatio(idx) {
    const st = this.stats.get(idx);
    return st && st.frames >= 3 ? st.good / st.frames : null;
  }

  isHit(idx) {
    const r = this.noteRatio(idx);
    return r != null && r >= this.rule.hit;
  }

  result() {
    let wsum = 0;
    let wtot = 0;
    let hits = 0;
    const map = [];
    const detalle = [];
    const idxs = [...this.stats.keys()].sort((a, b) => a - b);
    for (const i of idxs) {
      const st = this.stats.get(i);
      if (st.frames < 3) continue;
      const n = this.notes[i];
      const dur = n.end - n.start;
      const s = st.sum / st.frames;
      const hit = st.good / st.frames >= this.rule.hit;
      wsum += s * dur;
      wtot += dur;
      if (hit) hits++;
      const estado = hit ? 'hit' : s >= 0.3 ? 'half' : 'miss';
      map.push(estado);
      detalle.push({ idx: i, estado });
    }
    const count = map.length;
    const score = wtot > 0 ? (wsum / wtot) * 100 : 0;
    return { score, hitPct: count ? (hits / count) * 100 : 0, hits, count, grade: gradeFor(score), map, detalle, coverage: this.notes.length ? count / this.notes.length : 0, level: this.level };
  }
}
