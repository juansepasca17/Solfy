// Preferencias locales de la interfaz (solo en esta PC).

const KEY = 'solfy.settings.v1';
const DEFAULTS = {
  theme: 'system',
  notation: 'latin',
  latencyMs: 100,
  micId: '',
  wasmPitch: false,
  recommendPhrase: true,
  songReport: true,
  warmReminder: true,
  warmSkip: '',
  breathDone: [],
  suggestChorus: true,
  volPiano: 80,
  volInst: 80,
  volVoice: 90,
  mix: 'both',
  showCurve: false,
  showHeat: false,
  zoomFollowVoice: false, // con zoom: la vista va a donde cantas en vez de seguir la melodía
  rollZoom: 0, // 0 = toda la canción; 100 = una octava que sigue la melodía
  showLyrics: true,
  showSubtitles: true,
  lyricsBy: 'word', // 'syllable' (una sílaba por nota) | 'word' (palabra entera, como antes)
  octaveFree: false,
  librarySort: 'recent',
  countIn: 'slow', // cuenta antes de empezar: 'slow' (3, 2, 1 de un segundo), 2 o 4 tiempos al pulso, o 0
  metronome: false,
  scoreLevel: 'normal', // exigencia del puntaje: 'relaxed' | 'normal' | 'strict'
  shiftTrack: true, // al transponer, cambiar también el tono real del instrumental
  scoreView: 'roll', // 'roll' | 'score' | 'both'
  scoreSolfege: true, // nombres Do-Re-Mi bajo las notas de la partitura
  repeatedNotes: false,
  device: 'auto', // procesamiento de canciones: 'auto' | 'cpu' | 'gpu'
  processProfile: 'medium',
  gpuLoad: 'medium',
  processPaused: false,
};

let data = { ...DEFAULTS };
try {
  data = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
} catch {
  /* sin almacenamiento: usar valores por defecto */
}

export const settings = new Proxy(data, {
  set(target, k, v) {
    target[k] = v;
    try {
      localStorage.setItem(KEY, JSON.stringify(target));
    } catch {
      /* ignorar */
    }
    return true;
  },
});
