import { Mic } from './mic.js';
import { Piano } from './piano.js';
import { settings } from './settings.js';
import { midiName } from './notation.js';
import { evaluarNota } from './nota-sostenida.js';
import { LEVELS } from './scoring.js';
import { acousticReport, harmonicPeaks } from './acoustics.js';
import { scorePulse } from './pulse.js';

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
    $('harmonics').hidden = true;
    $('harmonics').replaceChildren();
    $('pattern').replaceChildren(...(task?.notes || []).map(n => {
      const cell = document.createElement('span');
      cell.textContent = n.pitch == null ? 'Pausa' : task.rhythm ? 'Ta' : task.freePitch ? 'Canta' : midiName(n.pitch);
      if (task.rhythm && n.pitch != null) cell.dataset.pulseVoice = '';
      return cell;
    }));
  }
  let notify, task, inspectSpectrum;
  function open(pitch, onResult, exercise=null, options={}) {
    task = exercise;
    notify = onResult;
    inspectSpectrum = !!options.spectrum && !task;
    practice.player.pause();
    reset();
    const prev = pitch ?? (Number(target.value) || 60);
    target.replaceChildren();
    for (let n = Math.min(36,prev); n <= Math.max(84,prev); n++) target.add(new Option(midiName(n), n));
    target.value = prev;
    $('title').textContent = task?.title || 'Sostén una nota';
    $('help').textContent = task ? task.help || 'Escucha el ejemplo y repítelo después de la pausa. Usa auriculares. No se guarda audio.' :
      'Usa auriculares. Escucha el piano y canta una vocal cómoda durante dos segundos. No se guarda audio.';
    $('progress').max = task?.notes.at(-1).end ?? 2;
    $('progress').setAttribute('aria-label', task?.rhythm ? 'Avance del ejercicio de pulso' : 'Duración cantada');
    dialog.classList.toggle('rhythm', !!task?.rhythm);
    target.closest('label').hidden = !!task;
    dialog.showModal();
  };
  document.getElementById('btn-note-check').onclick = () => open();
  target.onchange = reset;
  $('close').onclick = () => dialog.close();
  dialog.onclose = stop;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && dialog.open) dialog.close();
  });

  async function tone(turn) {
    await ctx.resume();
    await piano.load();
    if (turn !== generation) return;
    const now=ctx.currentTime;
    if (task) {
      for (const n of task.demo || task.notes) if (n.pitch!=null)
        piano.play(n.pitch, now+n.start,(n.end-n.start)*0.8,{velocity:settings.volPiano/100});
    } else piano.play(Number(target.value), now, 0.8, {velocity:settings.volPiano/100});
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
      const duration = Number($('progress').max);
      const start = ctx.currentTime + (task ? duration+0.85 : 1.6);
      for (const note of task?.accompaniment || []) {
        const velocity = task.rhythm ? note.velocity : 0.4;
        piano.play(note.pitch, start + note.start, note.end - note.start, { velocity: settings.volPiano / 100 * velocity });
      }
      const lag = task ? settings.latencyMs/1000 : 0;
      let index=-1;
      const frames = [];
      let loud = 0;
      const automatic=mic.stream.getAudioTracks()[0]?.getSettings?.().autoGainControl;
      const analyser = inspectSpectrum ? mic.spectrumAnalyser() : null;
      let snapshot;
      mic.onReading = ({ctxTime:t,midi,peak,rms}) => {
        $('level').value = peak;
        const cue = t-start;
        const elapsed = cue-lag;
        if (task && cue>=0 && cue<duration) {
          const i=task.notes.findIndex(n=>cue<n.end);
          if (index!==i) {
            index=i;
            [...$('pattern').children].forEach((el,j)=>{
              el.classList.toggle('current',j===i);
              if (task.blind) el.textContent='•';
            });
            const pitch=task.notes[i].pitch;
            $('state').textContent = pitch==null ? 'Silencio' : task.rhythm ? 'Ta' : task.freePitch ? 'Improvisa' : task.blind ? 'Canta de memoria' : 'Canta '+midiName(pitch);
          }
        }
        if (elapsed < (task?.rhythm ? -0.32 : 0) || elapsed > duration) return;
        frames.push({t:elapsed,midi,rms});
        if (elapsed < 0) return;
        if (analyser && !snapshot && elapsed >= 1.2 && elapsed <= 1.65 && Number.isFinite(midi) && peak < 0.995) {
          const values = new Float32Array(analyser.frequencyBinCount);
          analyser.getFloatFrequencyData(values);
          snapshot = harmonicPeaks(values, ctx.sampleRate / analyser.fftSize, 440 * 2 ** ((midi - 69) / 12));
        }
        if (peak >= 0.995) loud++;
        const expected=task ? task.notes.find(n=>elapsed<n.end)?.pitch : goal;
        pointer(task?.blind || task?.freePitch || task?.rhythm || midi == null || expected == null ? null : (midi-expected)*100);
        $('progress').value = elapsed;
        if (!task) $('state').textContent = 'Canta ' + midiName(goal) + ' ahora';
        $('live').textContent = task?.blind || task?.freePitch || task?.rhythm || expected==null ? '' : midi == null ? 'Sin tono claro' :
          midiName(midi) + ' · ' + Math.round((midi-expected)*100) + ' cents';
      };
      timer = setTimeout(() => {
        if (turn !== generation) return;
        const result = task?.rhythm ? scorePulse(task.notes,frames,settings.scoreLevel)
          : task ? task.score(task.notes,frames,LEVELS[settings.scoreLevel].full)
            : evaluarNota(frames,goal,0,2,settings.scoreLevel);
        const backend = mic.backend === 'wasm' ? 'Rust / WASM' : 'JavaScript';
        stop();
        $('level').value = 0;
        pointer(null);
        $('progress').value = duration;
        $('live').textContent = '';
        $('detail').textContent = backend + (result.cobertura == null ? '' : ' · ' + Math.round(100*result.cobertura) + ' % con tono claro');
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
        notify?.(goal, result);
        if (task?.rhythm) {
          $('state').textContent = Math.round(result.puntos)+'/100 · '+result.hits+' de '+result.count+' entradas a tiempo';
          if (result.rests) $('state').textContent += ' · '+result.quiet+'/'+result.rests+' pausas respetadas';
          const labels = result.feedback.map(({rest,ok,ms}) => rest ? (ok ? 'Pausa respetada' : 'Canto en la pausa')
            : ms === null ? 'Sin entrada clara' : ok ? 'A tiempo' : Math.abs(ms)+' ms '+(ms < 0 ? 'antes' : 'tarde'));
          [...$('pattern').children].forEach((cell,i) => {
            cell.classList.toggle('current',false);
            cell.classList.add(result.feedback[i].ok ? 'pulse-good' : 'pulse-retry');
            cell.textContent = (i+1)+' · '+labels[i];
          });
          $('detail').textContent = 'Margen ±'+result.marginMs+' ms · Latencia configurada '+Math.round(lag*1000)+' ms';
          return;
        }
        if (task) {
          if (task.freePitch) {
            $('state').textContent = result.hits + ' de ' + result.count + ' pulsos con voz';
            $('live').textContent = 'Pausas respetadas ' + result.quiet + ' de ' + result.rests;
            $('detail').textContent = 'La prueba mide voz y silencio dentro de cada pulso.';
            return;
          }
          $('state').textContent = Math.round(result.puntos)+'/100 · '+result.hits+' de '+result.count+' notas';
          if(task.coach){
            const names=task.notes.map((n,i)=>{
              const error=result.errors[i];
              const hint=error==null?'sin tono claro':Math.abs(error)<=LEVELS[settings.scoreLevel].full?'bien':error>0?'baja un poco':'sube un poco';
              return midiName(n.pitch)+' · '+hint;
            });
            if(result.puntos>=80) $('state').textContent='¡Muy bien! '+$('state').textContent;
            $('live').textContent=names.join(' / ');
            return;
          }
          $('live').textContent = result.errors.map(x=>x==null?'Sin tono':Math.round(x)+' ¢').join(' · ') +
            (result.rests ? ' · Pausas '+result.quiet+'/'+result.rests : '');
          return;
        }
        const c = Math.round(result.centro);
        const report=acousticReport(frames);
        if(report?.rangeDb!=null && automatic===false)
          $('detail').textContent+=' · Variación de nivel '+report.rangeDb.toFixed(1)+' dB';
        if(report?.oscillation)
          $('detail').textContent+=' · Oscilación estimada '+report.oscillation.hz.toFixed(1)+' Hz ('+
            Math.round(report.oscillation.width)+' cents de recorrido)';
        if (inspectSpectrum && snapshot?.length && result.dispersion <= 40 && result.cobertura >= 0.6) {
          const panel = $('harmonics');
          const caption = document.createElement('p');
          caption.textContent = 'Armónicos durante la nota · nivel relativo al más fuerte';
          const list = document.createElement('ul');
          for (const {number,hz,relativeDb} of snapshot) {
            const item = document.createElement('li');
            const label = document.createElement('span');
            label.textContent = `H${number} · ${hz} Hz · ${relativeDb} dB`;
            const bar = document.createElement('meter');
            bar.min = -45;
            bar.max = 0;
            bar.value = relativeDb;
            bar.setAttribute('aria-label', label.textContent);
            item.append(label, bar);
            list.append(item);
          }
          panel.append(caption, list);
          panel.hidden = false;
        }
        pointer(c);
        $('state').textContent = Math.round(result.puntos) + '/100 · ' + midiName(goal);
        $('live').textContent = (c === 0 ? 'En el centro' : Math.abs(c) + ' cents por ' +
          (c > 0 ? 'encima' : 'debajo')) + ' · Dispersión ' + Math.round(result.dispersion) + ' cents';
      }, (start+duration+lag+0.25-ctx.currentTime)*1000);
    } catch (e) {
      if (turn !== generation) return;
      stop();
      $('state').textContent = 'No se pudo iniciar la prueba. ' + e.message;
    }
  };
  return open;
}
