import { lessons, pattern, recommended, scorePattern, pieces, suggestBase,
  impostorRound, chorusExercise, soneroExercise, scoreResponse, arrangePiece } from './lessons.js';
import { rangoDe } from './rango.js';
import { midiName, fmtTime } from './notation.js';
import { settings } from './settings.js';
import { Piano } from './piano.js';
import { GuidedPractice } from './guided-practice.js';
import { PULSE_METRIC, pulseExercise } from './pulse.js';

// Se crea únicamente al abrir Vocalia. Comparte el contexto de audio de Solfy.
import { beforeSinging, routinePanel } from './routines.js';
export function createVocalia(root, practice, openCheck, back) {
  const checkNote = (...args) => beforeSinging(()=>openCheck(...args),()=>guide?.pause(performance.now()));
  const ctx = practice.ctx;
  const piano = new Piano(ctx, ctx.destination);
  let turn = 0, focus, selected = null, section = 'route';
  let quizRound = 0;
  let game = 'impostor';
  let guide, guideTimer, pulseTempo = 64;
  const key = 'vocalia.intentos.v1';
  let log = [];
  try {
    const old = JSON.parse(localStorage.getItem(key) || '[]');
    if (Array.isArray(old)) log = old.filter(x => Number.isFinite(x?.points) && Number.isInteger(x.goal));
  } catch {}
  let preview, previewTimer, clearCue;
  const stop = () => {
    turn++; piano.stopAll();clearTimeout(previewTimer);
    clearCue?.();
    clearCue = null;
    if(preview){preview.pause();preview.removeAttribute('src');preview.load();preview=null;}
  };
  function el(tag, text, cls) {
    const n = document.createElement(tag);
    if (text) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  }
  function button(text, fn, primary=false) {
    const b = el('button',text,'btn' + (primary ? ' primary' : ''));
    b.onclick = fn;
    return b;
  }
  async function play(notes, status, onStart) {
    stop();
    const id = turn;
    try {
      await ctx.resume();
      await piano.load();
      if (turn !== id) return false;
      const t = ctx.currentTime + 0.06;
      for (const n of notes) piano.play(n.pitch,t+n.start,n.end-n.start,{velocity:settings.volPiano/100*(n.velocity ?? 1)});
      onStart?.(t);
      return true;
    } catch {
      status.textContent = 'No se pudo preparar el piano.';
      return false;
    }
  }

  let pieceDialog, pieceScore;
  async function showPieceScore(piece, sequence, status) {
    stop();
    try {
      if (!pieceDialog) {
        const { ScoreView } = await import('./score-view.js');
        if (!pieceDialog) {
          pieceDialog = el('dialog', null, 'dialog voc-piece-dialog');
          pieceDialog.id = 'vocalia-score';
          const heading = el('h2');
          heading.id = 'vocalia-score-title';
          const sheet = el('div',null,'voc-piece-sheet');
          pieceDialog.append(heading, sheet, button('Cerrar', () => pieceDialog.close()));
          pieceDialog.setAttribute('aria-labelledby', heading.id);
          document.body.append(pieceDialog);
          pieceScore = new ScoreView(sheet, () => {});
        }
      }
      if (!root.isConnected || !root.childElementCount || pieceDialog.open) return;
      pieceDialog.firstChild.textContent = piece.title;
      pieceDialog.showModal();
      const css = getComputedStyle(document.documentElement);
      await pieceScore.render({
        notes: sequence.filter(note => note.pitch !== null),
        duration: sequence.at(-1).end, tempo: 60 / piece.beat, transpose: 0,
        title: piece.title, version: piece.title, solfege: true, notation: settings.notation,
        colors: { text: css.getPropertyValue('--text').trim(), cursor: css.getPropertyValue('--accent').trim() },
      });
    } catch {
      pieceDialog?.close();
      status.textContent = 'No se pudo abrir la partitura.';
    }
  }

  function renderGuide(parent) {
    const panel = el('section', null, 'voc-card voc-guide');
    panel.append(el('h2', 'Sesión guiada'));
    if (!guide) {
      const options = el('div', null, 'voc-actions');
      for (const minutes of [5, 12]) options.append(button(minutes+' minutos', () => {
        guide = new GuidedPractice(minutes);
        guide.resume(performance.now());
        render();
      }));
      panel.append(options);
    } else if (guide.step) {
      const step = guide.step;
      const clock = el('output');
      clock.setAttribute('aria-label', 'Tiempo restante del paso');
      const options = el('div', null, 'voc-actions');
      const toggle = button('', () => {
        if (guide.started === null) guide.resume(performance.now());
        else guide.pause(performance.now());
        update();
      });
      const update = () => {
        const left = Math.ceil(guide.remaining(performance.now()));
        if (!left && guide.started !== null) guide.pause(performance.now());
        clock.textContent = left ? fmtTime(left) : 'Tiempo cumplido';
        toggle.textContent = guide.started === null ? 'Reanudar tiempo' : 'Pausar tiempo';
        toggle.disabled = !left;
      };
      options.append(toggle);
      if (step.view !== section) options.append(button('Abrir '+{
        route:'Mi ruta',free:'Explorar',games:'Juegos',lab:'Laboratorio',
      }[step.view], () => {
        focus = null;
        section = step.view;
        selected = null;
        render();
      }));
      options.append(button(guide.index+1===guide.plan.length ? 'Completar sesión' : 'Siguiente paso', () => {
        guide.next();
        guide.resume(performance.now());
        render();
      }), button('Cerrar sesión guiada', () => { guide = null; render(); }));
      panel.append(el('h3', step.title), el('p', step.instruction), clock, options);
      update();
      guideTimer = setInterval(update, 250);
    } else {
      panel.append(el('p','Sesión terminada. Puedes volver a cualquier ejercicio.'),
        button('Elegir otra duración', () => { guide = null; render(); }));
    }
    parent.append(panel);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) guide?.pause(performance.now());
  });

  function render() {
    stop();
    clearInterval(guideTimer);
    const wrap = el('section',null,'voc-wrap');
    const nav = el('nav',null,'voc-nav');
    for (const [value,label] of [['route','Mi ruta'],['free','Explorar'],['lab','Laboratorio'],['games','Juegos']]) {
      const b = button(label,()=>{section=value;selected=null;if(value==='route')focus=null;render();});
      b.setAttribute('aria-pressed',String(value === section));
      nav.append(b);
    }
    const routines=button('Rutinas',()=>{section='routines';selected=null;focus=null;render();});
    routines.id='voc-routines';
    routines.setAttribute('aria-pressed',String(section==='routines'));
    nav.append(routines);
    wrap.append(el('h1','Vocalia'),nav);
    if (section==='routines') {
      guide?.pause(performance.now());
      wrap.append(routinePanel(stop));
      root.replaceChildren(wrap);
      return;
    }
    if ((section==='route' && !focus) || guide) renderGuide(wrap);
    if (section === 'games') {
      const menu = el('nav', null, 'voc-nav voc-actions');
      menu.setAttribute('aria-label', 'Elige un juego');
      for (const [id, name] of [['impostor','El impostor'], ['chorus','El coro perdido'], ['sonero','Duelo de soneros']]) {
        const item = button(name, () => { game = id; render(); });
        item.setAttribute('aria-pressed', String(game === id));
        item.dataset.vocalGame = id;
        menu.append(item);
      }
      wrap.append(menu);
    }
    const card = el('article',null,'voc-card');
    const status = el('p',null,'muted');
    status.setAttribute('role','status');
    const related = section === 'route' && focus;
    const base = related ? focus.target : (settings.vocalBase ?? 60);
    const picker = el('select');
    picker.setAttribute('aria-label','Nota inicial');
    for (let n=36;n<=84;n++) picker.add(new Option(midiName(n),n));
    picker.value=base;
    picker.onchange=()=>{settings.vocalBase=Number(picker.value);render();};
    const msg = (goal,r,lesson=null,transfer=false,drill='',rhythm=null) => {
      const song = related ? focus.id : '';
      const start = related ? focus.start : null;
      const level = settings.scoreLevel;
      const prev = log.findLast(x => x.goal===goal && x.song===song && x.start===start && x.level===level &&
        (x.drill||'')===drill && (x.lesson??null)===lesson && !!x.transfer===transfer &&
        x.metric===rhythm?.metric && x.tempo===rhythm?.tempo);
      const points = Math.round(r.puntos);
      log.push({goal,points,song,start,level,lesson,transfer,drill,date:new Date().toISOString(),
        ...(Number.isFinite(r.centro) ? {center:Math.round(r.centro),spread:Math.round(r.dispersion)} : {}),
        ...rhythm});
      log=log.slice(-300);
      try { localStorage.setItem(key,JSON.stringify(log)); } catch {}
      const reference = rhythm ? rhythm.tempo+' ppm' : midiName(goal);
      status.textContent = (points>=80?'¡Muy bien! ':'')+reference+' · '+points+'/100' + (prev ? ' · Cambio frente al intento anterior: '+(points-prev.points)+' puntos.' : ' · Primer intento con estos ajustes.');
    };
    const exercise = button('Cantar dos segundos',()=>{stop();checkNote(base,msg,null,{spectrum:section==='lab'});},true);
    const actions = el('div',null,'voc-actions');
    let explanation;
    if (related) {
      card.append(el('small','REPASO OPCIONAL · '+fmtTime(focus.start)+' – '+fmtTime(focus.end)),
        el('h2','Vuelve a '+midiName(base)),
        el('p','En esta frase, el '+Math.round(100*focus.ratio)+' % de las lecturas con voz quedó fuera del margen. '+
          ({grave:'Predominaron las notas graves respecto a la guía.',agudo:'Predominaron las notas agudas respecto a la guía.',variable:'Hubo desvíos en ambas direcciones.'})[focus.direction]),
        el('p','Escucha el original y practica hasta tres notas difíciles, a ritmo lento y en orden de aparición. Puedes volver a la canción en cualquier momento.'));
      const notes = practice.notes.filter(n=>n.start>=focus.start && n.start<focus.end)
        .map(n=>({pitch:n.pitch+focus.transpose,start:n.start-focus.start,end:n.end-focus.start}));
      const hard=focus.difficult.slice().sort((a,b)=>a.start-b.start);
      const seq=pattern(hard.map(n=>n.pitch),0,1);
      const line=el('div',null,'voc-motif');
      const advice={agudo:'baja un poco',grave:'sube un poco',variable:'busca el centro'};
      for(const n of hard) line.append(el('span',fmtTime(n.start)+' · '+midiName(n.pitch)+' · '+advice[n.direction]));
      card.append(line);
      const drill=hard.map(n=>n.pitch+'@'+n.start.toFixed(2)).join(',');
      const history=el('div',null,'muted small');
      function updateHistory(){
        const prior=log.filter(x=>x.song===focus.id && x.drill===drill && x.level===settings.scoreLevel);
        history.textContent=prior.length?'Repasos de '+hard.map(n=>midiName(n.pitch)).join(' → ')+' · '+prior.length+' intentos · Últimos puntos: '+prior.slice(-5).map(x=>x.points).join(' → '):'';
      }
      updateHistory();card.append(history);
      const progress=el('progress'); progress.max=focus.end-focus.start;
      progress.value=0; progress.setAttribute('aria-label','Tiempo de la frase');
      if(practice.player.hasVoice){
        card.append(progress);
        actions.append(button('▶ Cantante original',async()=>{
          stop();
          const audio=preview=new Audio(practice.player.voiceSource);
          audio.currentTime=focus.start;
          audio.volume=settings.volVoice/100;
          audio.ontimeupdate=()=>{
            if(audio!==preview) return;
            progress.value=Math.max(0,audio.currentTime-focus.start);
            if(audio.currentTime>=focus.end) stop();
          };
          try{
            await audio.play();
            if(audio===preview)previewTimer=setTimeout(stop,progress.max*1000);
          }catch{if(audio===preview) status.textContent='No se pudo reproducir el original.';}
        }));
        if(focus.transpose) card.append(el('p','El cantante se oye en la tonalidad original. El piano sigue tu transposición.','muted small'));
      }
      actions.append(button('▶ Frase en piano',()=>play(notes,status)),button('Detener',stop),
        button('Repetir notas',()=>{
          stop();
          checkNote(seq[0].pitch,(goal,r)=>{
            msg(goal,r,null,false,drill);
            updateHistory();
          },{title:'Repasa las notas de la frase',notes:seq,score:scorePattern,coach:true});
        },true),exercise,button('Volver al fragmento',()=>{
        stop();
        practice._setPhraseLoop(false);
        practice.player.seek(Math.max(0,focus.start-0.6));
        back();
      }));
    } else if (section === 'games' && game === 'impostor') {
      const example = impostorRound(quizRound, base);
      const choices = el('div', null, 'voc-actions');
      const correction = button('Cantar la nota correcta', () => {
        stop();
        const goal = example.reference[example.changed].pitch;
        checkNote(goal, (pitch, result) => msg(pitch, result, null, false, 'impostor'));
      });
      correction.hidden = true;
      const options = ['Primera', 'Segunda', 'Tercera'].map((name, index) => {
        const option = button(name, () => {
          for (const choice of options) choice.disabled = true;
          const note = example.reference[example.changed].pitch;
          const text = `Cambió la ${['primera', 'segunda', 'tercera'][example.changed]} nota. La correcta es ${midiName(note)}.`;
          status.textContent = index === example.changed ? '¡Bien! ' + text : text;
          correction.hidden = false;
        });
        option.disabled = true;
        choices.append(option);
        return option;
      });
      choices.setAttribute('aria-label', 'Qué nota cambió');
      choices.dataset.impostorChoices = '';
      card.append(el('h2', 'El impostor'),
        el('p', 'Escucha dos melodías de tres notas. ¿Cuál cambió en la segunda?'),
        el('label', 'Nota inicial '));
      card.lastChild.append(picker);
      const listen = button('▶ Escuchar las dos melodías', async () => {
        const offset = example.reference.at(-1).end + 0.65;
        const second = example.variant.map(note => ({ ...note, start: offset + note.start, end: offset + note.end }));
        if (await play([...example.reference, ...second], status) && correction.hidden) {
          for (const option of options) option.disabled = false;
          status.textContent = 'Elige la nota que cambió.';
        }
      }, true);
      listen.dataset.impostorPlay = '';
      card.append(listen, choices);
      actions.append(correction, button('Otra ronda', () => { quizRound++; render(); }));
    } else if (section === 'games') {
      const chorus = game === 'chorus';
      const title = chorus ? 'El coro perdido' : 'Duelo de soneros';
      const exercise = chorus ? chorusExercise(base) : soneroExercise(base);
      const description = chorus
        ? 'Escucha tu melodía y la segunda voz por separado. Luego canta tu parte mientras suena la otra.'
        : 'Después de la llamada, inventa una respuesta en los pulsos marcados. Deja que suene solo el piano durante la pausa.';
      card.append(el('h2', title), el('p', description), el('label', 'Nota inicial '));
      card.lastChild.append(picker);
      if (chorus) {
        actions.append(
          button('▶ Mi parte', () => play(exercise.notes, status)),
          button('▶ Segunda voz', () => play(exercise.accompaniment, status)),
          button('▶ Ambas', () => play([...exercise.notes, ...exercise.accompaniment], status)),
        );
      } else {
        actions.append(button('▶ Oír la llamada', () => play(exercise.demo.filter(n => n.pitch !== null), status)));
      }
      actions.append(button(chorus ? 'Cantar mi parte' : 'Improvisar mi respuesta', () => {
        stop();
        const help = chorus
          ? 'Usa auriculares. Escucha tu parte y canta encima de la segunda voz después de la pausa.'
          : 'Usa auriculares. Escucha la llamada y canta cualquier nota en los pulsos marcados.';
        checkNote(base, (goal, result) => msg(goal, result, null, false, game),
          { ...exercise, title, help, freePitch: !chorus, score: chorus ? scorePattern : scoreResponse });
      }, true));
    } else if (section==='lab') {
      card.append(el('small','LABORATORIO · ALTURA'),el('h2','Centro y estabilidad'),
        el('p','Prueba dos vocales a la misma altura. Compara el centro y la dispersión después de cada intento.'),
        el('label','Nota inicial '));
      card.lastChild.append(picker);
      actions.append(button('▶ Oír nota',()=>play([{pitch:base,start:0,end:0.8}],status)),exercise);
      const profile=el('details');
      profile.append(el('summary','Rango personal opcional'));
      const observed=rangoDe(practice.rangoHist);
      profile.append(el('p',observed?'En Solfy se observó '+midiName(observed.bajo)+' – '+midiName(observed.alto)+'. Esto no determina tu rango cómodo.':'Elige un tramo que ya te resulte cómodo. No hace falta buscar tus extremos.'));
      const range=el('div',null,'voc-actions');
      const fields=['low','high'].map((k,i)=>{
        const field=el('select');
        const label=el('label',i?'Aguda ':'Grave ');
        for(let n=36;n<=84;n++) field.add(new Option(midiName(n),n));
        field.value=settings.vocalRange?.[k]??(i?67:55);
        label.append(field); range.append(label);
        return field;
      });
      const note=el('p','', 'muted');
      range.append(button('Guardar rango',()=>{
        const [low,high]=fields.map(f=>Number(f.value));
        if(low>=high) {note.textContent='La segunda nota debe ser más alta.';return;}
        settings.vocalRange={low,high};
        note.textContent='La ruta te sugerirá una nota inicial. Tú decides si usarla.';
      }),button('Desactivar rango',()=>{settings.vocalRange=null;note.textContent='Sugerencias de rango desactivadas.';}));
      profile.append(range,note);
      card.append(profile);
      const prev=log.findLast(x=>!x.lesson && x.goal===base && !x.song && x.level===settings.scoreLevel);
      if (prev) status.textContent='Último intento · '+prev.points+'/100 · Centro '+prev.center+' cents · Dispersión '+prev.spread+' cents';
    } else {
      const upcoming=recommended(log,settings.scoreLevel);
      const idx=selected ?? (section==='route' ? Math.max(0,upcoming) : 0);
      const lesson=lessons[idx];
      if(section==='free') {
        const grid=el('div',null,'voc-grid');
        lessons.forEach((l,i)=>{
          const choose=button(l.id+'. '+l.title,()=>{selected=i;render();});
          choose.setAttribute('aria-pressed',String(i===idx));
          grid.append(choose);
        });
        wrap.append(grid);
      }
      card.append(el('small',lesson.unit.toUpperCase()+' · '+lesson.id+' / '+lessons.length),
        el('h2',lesson.title),el('p',lesson.action),el('p',lesson.theory,'muted'),el('label','Nota inicial '));
      card.lastChild.append(picker);
      const rhythm = lesson.rhythm ? { metric: PULSE_METRIC, tempo: pulseTempo } : null;
      const demo = rhythm ? pulseExercise(lesson.demo,base,pulseTempo) : null;
      const seq = demo?.notes ?? pattern(lesson.demo,base);
      if (rhythm) {
        const tempo = el('select');
        tempo.id = 'voc-tempo';
        for (const bpm of [64,80]) tempo.add(new Option(bpm+' ppm', bpm));
        tempo.value = pulseTempo;
        tempo.onchange = () => { pulseTempo = Number(tempo.value); selected = idx; render(); };
        const label = el('label','Tempo ');
        label.append(tempo);
        const pitch = card.lastChild;
        const choices = el('div',null,'voc-actions voc-rhythm-settings');
        choices.append(pitch,label);
        card.append(choices);
        explanation = [
          'Cada pulso tiene un inicio. El sonido grave te marca ese instante, incluso cuando tu voz descansa. Reduce el tempo para dejar más espacio entre entradas.',
          'La prueba mide el comienzo de la voz con tono claro, no la consonante. Usa la latencia de Ajustes. En la variante cambia el patrón de pausas y puedes mantener el mismo tempo.',
        ];
      }
      if(settings.vocalRange){
        const suggestion=suggestBase(settings.vocalRange,[...lesson.demo,...lesson.transfer]);
        if(suggestion==null) card.append(el('p','Este ejercicio abarca más que el rango guardado. Puedes elegir otro o conservar el reto.','muted'));
        else if(suggestion!==base) card.append(button('Usar '+midiName(suggestion)+' según mi rango',()=>{
          settings.vocalBase=suggestion;render();
        }));
      }
      const sing=transfer=>{
        stop();
        const steps=transfer ? lesson.transfer : lesson.demo;
        if (rhythm) {
          const pulse = pulseExercise(steps,base,pulseTempo);
          checkNote(base,(goal,r)=>msg(goal,r,lesson.id,transfer,'',rhythm),{
            ...pulse, title:lesson.title+(transfer?' · Variante':''),
            help:'Usa auriculares. Escucha el ejemplo y después canta un «ta» corto en los pulsos indicados. Puedes usar cualquier altura.',
            rhythm:true,
          });
          return;
        }
        const notes=pattern(steps,base);
        const callback=(goal,r)=>msg(goal,r,lesson.id,transfer);
        if (steps.length===1) checkNote(notes[0].pitch,callback);
        else checkNote(base,callback,{title:lesson.title,notes,score:scorePattern,blind:lesson.blind});
      };
      const line=el('div',null,'voc-motif');
      const cues=seq.map((n,i)=>el('span',n.pitch==null?'Pausa':rhythm?'Ta '+(i+1):midiName(n.pitch)));
      line.append(...cues);
      card.append(line);
      const listen = button('▶ Escuchar',()=>play(demo?.demo ?? seq.filter(n=>n.pitch!=null),status,demo ? start => {
        let frame;
        const update = () => {
          const time = ctx.currentTime - start;
          cues.forEach((cue,i)=>cue.classList.toggle('current',time>=seq[i].start && time<seq[i].end));
          if (time < seq.at(-1).end) frame = requestAnimationFrame(update);
        };
        clearCue = () => {
          cancelAnimationFrame(frame);
          cues.forEach(cue=>cue.classList.remove('current'));
        };
        update();
      } : null));
      actions.append(listen,button('Practicar',()=>sing(false),true),button('Probar variante',()=>sing(true)));
      if (section==='route') {
        card.append(el('p',upcoming===-1?'Has completado todas las variantes. Puedes repasar cualquier lección.':
          'La ruta sugiere la primera variante pendiente de alcanzar 80 puntos. Puedes avanzar cuando quieras.','muted small'));
        actions.append(button('Siguiente →',()=>{selected=(idx+1)%lessons.length;render();}));
      }
      const recent=log.findLast(x=>x.lesson===lesson.id && x.level===settings.scoreLevel &&
        x.metric===rhythm?.metric && x.tempo===rhythm?.tempo && (!rhythm || x.goal===base));
      if (recent) status.textContent='Última '+(recent.transfer?'variante':'práctica')+' · '+recent.points+'/100';
    }
    const science=el('details');
    science.append(el('summary','Profundiza · ¿Qué mide la prueba?'));
    if (section==='games' && game==='sonero') explanation = [
      'El juego comprueba si hay voz clara durante los pulsos de respuesta y si dejas espacio en la pausa. Puedes improvisar la altura.',
    ];
    explanation ??= [
      'Un semitono se divide en 100 cents. El centro es la mediana de las diferencias con el objetivo. La dispersión es la mediana de las distancias a ese centro. Una nota puede ser estable y quedar alta o baja.',
      'Canta una segunda vez con otra vocal. Si el centro cambia, escucha la referencia antes de corregir. El ejercicio descarta las capturas incompletas.',
    ];
    science.append(...explanation.map(text=>el('p',text)));
    card.append(actions,status,science);
    wrap.append(card);
    if(section==='free'){
      const songs=el('section',null,'voc-card');
      songs.append(el('small','MÚSICA ORIGINAL'),el('h2','Canta una miniatura'));
      pieces.forEach((piece,i)=>{
        const section = el('section');
        const line=el('div',null,'voc-actions');
        const { notes, accompaniment }=arrangePiece(piece,base);
        const response=el('span',null,'muted');
        response.setAttribute('role','status');
        section.append(el('h3',piece.title), el('p',piece.skill,'muted'));
        line.append(button('▶ Escuchar',()=>play([...notes.filter(n=>n.pitch!=null),...accompaniment],response)),
          button('Partitura',()=>showPieceScore(piece,notes,response)),
          button('Cantar',()=>{
            stop();
            checkNote(base,(goal,r)=>{
              msg(goal,r,101+i);
              response.textContent=Math.round(r.puntos)+'/100';
            },{title:piece.title,notes,accompaniment,score:scorePattern,
              help:'Escucha la melodía. Después de la pausa, canta con el acompañamiento. Usa auriculares.'});
          }),response);
        section.append(line);
        songs.append(section);
      });
      wrap.append(songs);
    }
    if(section==='lab'){
      const attempts=log.filter(r=>r.drill && typeof r.drill==='string').slice(-10).reverse();
      if(attempts.length){
        const list=el('details');
        list.append(el('summary','Últimos repasos de canciones'));
        for(const a of attempts){
          const pitches=a.drill.split(',').map(x=>Number(x.split('@')[0])).filter(Number.isFinite);
          list.append(el('p',new Date(a.date).toLocaleDateString()+' · '+fmtTime(a.start)+' · '+pitches.map(p=>midiName(p)).join(' → ')+' · '+a.points+'/100'));
        }
        wrap.append(list);
      }
    }
    wrap.append(el('p','Los últimos 300 resultados de esta práctica quedan en este dispositivo, sin audio.','muted small'));
    const clear = button('Borrar resultados de Vocalia',()=>{
      if(confirm('¿Borrar el historial de ejercicios de Vocalia de este dispositivo?')) {
        localStorage.removeItem(key);log=[];render();
      }
    });
    wrap.append(clear);
    root.replaceChildren(wrap);
  }
  return {stop,leave(){stop();pieceDialog?.close();clearInterval(guideTimer);guide?.pause(performance.now());root.replaceChildren();focus=null;},
    show(next){focus=next;selected=null;section='route';render();}};
}
