import { Mic } from './mic.js';
import { Piano } from './piano.js';
import { settings } from './settings.js';
import { midiName } from './notation.js';
import { evaluarNota } from './nota-sostenida.js';

// La captura se limita al ejercicio. Solo se conservan mediciones durante el intento.
export function bindNoteCheck(practice) {
  const $ = id => document.getElementById('note-' + id);
  const dialog = $('check'), target = $('target'), ctx = practice.ctx;
  const mic = new Mic(ctx);
  const piano = new Piano(ctx, ctx.destination);
  let generation = 0, timer;
  function pointer(cents) {
    $('pointer').hidden = cents == null;
    if (cents != null) $('pointer').style.left = Math.min(100,Math.max(0,50+cents/2)) + '%';
  }
  function stop() {
    generation++;
    clearTimeout(timer);
    mic.onReading = null;
    mic.stop();
    piano.stopAll();
    $('start').disabled = $('play').disabled = target.disabled = false;
  }
  function reset() {
    stop();
    $('state').textContent = 'Escucha la referencia o empieza cuando quieras.';
    $('progress').value = 0;
    $('level').value = 0;
    pointer(null);
    $('detail').textContent = $('live').textContent = '';
  }
  document.getElementById('btn-note-check').onclick = () => {
    practice.player.pause();
    reset();
    const prev = Number(target.value) || 60;
    target.replaceChildren();
    for (let n = 36; n <= 84; n++) target.add(new Option(midiName(n), n));
    target.value = prev;
    dialog.showModal();
  };
  target.onchange = reset;
  $('close').onclick = () => dialog.close();
  dialog.onclose = stop;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && dialog.open) dialog.close();
  });

  async function tone(turn) {
    await ctx.resume();
    await piano.load();
    if (turn === generation) piano.play(Number(target.value), ctx.currentTime, 0.8, {velocity:settings.volPiano/100});
  }
  $('play').onclick = async () => {
    reset();
    try { await tone(generation); }
    catch { $('state').textContent = 'No se pudo cargar el piano.'; }
  };
  $('start').onclick = async () => {
    reset();
    const turn = generation;
    const goal = Number(target.value);
    $('start').disabled = $('play').disabled = target.disabled = true;
    $('state').textContent = 'Preparando el micrófono…';
    try {
      await ctx.resume();
      if (turn !== generation) return;
      await mic.start(settings.micId, settings.wasmPitch);
      if (turn !== generation) return;
      await tone(turn);
      if (turn !== generation) return;
      $('state').textContent = 'Escucha. Canta cuando aparezca la indicación.';
      const start = ctx.currentTime + 1.6;
      const frames = [];
      let loud = 0;
      mic.onReading = ({ctxTime:t,midi,peak}) => {
        $('level').value = peak;
        const elapsed = t-start;
        if (elapsed < 0 || elapsed > 2) return;
        frames.push({t:elapsed,midi});
        if (peak >= 0.995) loud++;
        pointer(midi == null ? null : (midi-goal)*100);
        $('progress').value = elapsed;
        $('state').textContent = 'Canta ' + midiName(goal) + ' ahora';
        $('live').textContent = midi == null ? 'Sin tono claro' :
          midiName(midi) + ' · ' + Math.round((midi-goal)*100) + ' cents';
      };
      timer = setTimeout(() => {
        if (turn !== generation) return;
        const result = evaluarNota(frames,goal,0,2,settings.scoreLevel);
        const backend = mic.backend === 'wasm' ? 'Rust / WASM' : 'JavaScript';
        stop();
        $('level').value = 0;
        pointer(null);
        $('progress').value = 2;
        $('live').textContent = '';
        $('detail').textContent = backend + ' · ' + Math.round(100*result.cobertura) + ' % con tono claro';
        if (loud > 3) {
          $('state').textContent = 'Posible saturación. Baja la ganancia del micrófono y repite.';
          return;
        }
        if (result.estado !== 'medida') {
          $('state').textContent = result.estado === 'captura incompleta'
            ? 'Se interrumpió la captura. Revisa el dispositivo y repite.'
            : 'Faltó una señal vocal estable. Prueba de nuevo con una vocal cómoda.';
          return;
        }
        const c = Math.round(result.centro);
        pointer(c);
        $('state').textContent = Math.round(result.puntos) + '/100 · ' + midiName(goal);
        $('live').textContent = (c === 0 ? 'En el centro' : Math.abs(c) + ' cents por ' +
          (c > 0 ? 'encima' : 'debajo')) + ' · Dispersión ' + Math.round(result.dispersion) + ' cents';
      }, 3850);
    } catch (e) {
      if (turn !== generation) return;
      stop();
      $('state').textContent = 'No se pudo iniciar la prueba. ' + e.message;
    }
  };
}
