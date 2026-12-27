import { fmtTime } from './notation.js';
// Roles por tiempo, independientes del modo de aprendizaje y del MIDI.
export function cleanRoles(data, duration) {
  const spans = (Array.isArray(data?.spans) ? data.spans : [])
    .filter(s=>Number.isFinite(s?.a) && Number.isFinite(s.b) && s.a>=0 && s.b<=duration+0.01 && s.b-s.a>=0.1)
    .map(s=>({a:s.a,b:s.b})).sort((x,y)=>x.a-y.a);
  const merged=[];
  for (const s of spans) {
    const last=merged.at(-1);
    if(last && last.b>=s.a) last.b=Math.max(last.b,s.b);
    else merged.push(s);
  }
  const roles={spans:merged, mode:merged.length && ['lead','chorus'].includes(data?.mode)?data.mode:'all', hear:!!data?.hear};
  if (Array.isArray(data?.excluded) && data.excluded.length)
    roles.excluded=cleanRoles({spans:data.excluded},duration).spans;
  return roles;
}

export function otherVoice(roles,t) {
  if(roles?.excluded?.some(s=>t>=s.a && t<s.b)) return true;
  if(!roles || roles.mode==='all') return false;
  const inChorus=roles.spans.some(s=>t>=s.a && t<s.b);
  return roles.mode==='lead' ? inChorus : !inChorus;
}

export function selectVoice(notes,roles) {
  if(roles?.excluded?.length){
    const {excluded,...voices}=roles;
    return selectVoice(selectVoice(notes,voices),{mode:'lead',spans:excluded});
  }
  if(!roles?.mode || roles.mode==='all') return notes;
  const out=[];
  for(const n of notes){
    const cuts=[n.start];
    for(const span of roles.spans) {
      if(span.a>=n.end) break;
      for(const edge of [span.a,span.b]) if(edge>n.start && edge<n.end) cuts.push(edge);
    }
    cuts.push(n.end);
    for(let i=1;i<cuts.length;i++){
      const start=cuts[i-1],end=cuts[i];
      if(!otherVoice(roles,(start+end)/2) && (cuts.length===2 || end-start>=0.05))
        out.push(cuts.length===2?n:{...n,start,end});
    }
  }
  return out;
}

// Un tramo sin palabras puede contener una vocal sostenida o improvisación.
// Ofrecer solo huecos largos con notas y dejar la decisión al cantante.
export function isolatedIntro(notes) {
  const [first, next] = notes;
  if (!next || first.start>10 || first.end-first.start>0.35 || next.start-first.end<6) return [];
  return [{a:Math.max(0,first.start-0.5), b:first.end+0.5, intro:true}];
}

export function lyricGaps(words,notes,duration) {
  words=words?.filter(w=>!w.pending);
  if(!words?.length) return [];
  const gaps=[];
  let end=0;
  for(const w of [...words].sort((x,y)=>x.start-y.start).concat({start:duration,end:duration})) {
    const a=end===0?0:end+1.5, b=w.start===duration?duration:w.start-.75;
    if(b-a>=6 && notes.some(n=>n.start>=a && n.end<=b)) gaps.push({a,b});
    end=Math.max(end,w.end);
  }
  return gaps;
}

export function bindRoles(p) {
  const $=id=>document.getElementById('role-'+id);
  const key=()=> 'solfy.roles.'+p.id;
  let draft,preview,worker,timer,editing;
  function stop(){
    clearTimeout(timer);
    if(preview){ preview.pause(); preview.removeAttribute('src'); preview.load(); preview=null; }
  }
  $('dialog').onclose=stop;
  function hear(a,b){
    stop();
    const audio=preview=new Audio(p.player.voiceSource);
    audio.volume=p.previewVolume();
    audio.currentTime=a;
    audio.ontimeupdate=()=>{if(preview===audio && audio.currentTime>=b) stop();};
    audio.play().then(()=>{if(audio===preview)timer=setTimeout(stop,(b-a)*1000);})
      .catch(()=>{if(audio===preview)$('error').textContent='No se pudo reproducir la muestra.';});
  }
  $('all').onclick=()=>{ $('mode').value='all'; $('save').click(); };
  $('lead').onclick=()=>{ $('mode').value='lead'; $('hear').checked=true; $('save').click(); };
  let epoch=0,request;
  p.cancelHints=()=>{epoch++;request?.abort();request=null;worker?.terminate();worker=null;stop();};
  p.detectRoles=async()=>{
    p.cancelHints();
    const current=epoch;
    p.hints=[];
    if(!window.solfy.platform?.canProcess || !p.player.hasVoice || p.player.duration>600 || p.roles.spans.length) return;
    const seen=key()+'.prompt2';
    try {
      const cached=localStorage.getItem(seen);
      if(cached!==null){
        p.hints=cleanRoles({spans:JSON.parse(cached)},p.player.duration).spans;
        return;
      }

      request=new AbortController();
      const response=await fetch(window.solfy.mediaUrl(p.id,'vocals.ogg'),{signal:request.signal});
      if(Number(response.headers.get('content-length'))>48000000)return;
      if(!response.ok || current!==epoch) return;
      const bytes=await response.arrayBuffer();
      if(current!==epoch || bytes.byteLength>48000000) return;
      const decoded=await new OfflineAudioContext(1,128,8000).decodeAudioData(bytes);
      if(current!==epoch || decoded.duration>601) return;
      const samples=decoded.getChannelData(0).slice();
      worker=new Worker('./js/chorus-worker.js',{type:'module'});
      worker.onerror=()=>{if(current===epoch) p.cancelHints();};
      worker.onmessage=({data})=>{
        if(current!==epoch) return;
        worker.terminate();worker=null;
        p.hints=cleanRoles({spans:data},p.player.duration).spans.slice(0,60);
        const offer=p.visible && !p.player._counting && !p.player.playing && !p.session && !p.editor.active && !p.editor.dirty &&
          p.mode==='listen' && !document.querySelector('dialog[open]');
        if(p.hints.length>=2 && offer) $('open').click();
        if(offer || !p.hints.length) try{localStorage.setItem(seen,JSON.stringify(p.hints));}catch{}
      };
      worker.postMessage({samples},[samples.buffer]);
    } catch { if(current===epoch) p.cancelHints(); }
  };
  let gaps=[];
  $('gaps').onclick=()=>{
    gaps=[...isolatedIntro(p.allNotes),...lyricGaps(p.words,p.allNotes,p.player.duration)];
    list();
    $('error').textContent=gaps.length?'Escucha antes de excluir. También puede haber una vocal larga o improvisación.':'No encontramos tramos largos sin letra con notas.';
  };
  function list(){
    $('list').replaceChildren();
    for(const {a,b,intro} of gaps) {
      if(draft.excluded?.some(s=>s.a<=a && s.b>=b)) continue;
      const line=document.createElement('div');
      line.textContent=(intro?'Nota aislada al inicio · ':'Sin letra · ')+fmtTime(a)+' – '+fmtTime(b)+' ';
      if(p.player.hasVoice){
        const play=document.createElement('button');
        play.className='btn mini';play.textContent='▶ Oír';
        play.onclick=()=>hear(a,b);
        line.append(play);
      }
      const hide=document.createElement('button');
      hide.className='btn mini';hide.textContent='Excluir';
      hide.onclick=()=>{
        stop();
        draft.excluded=cleanRoles({spans:[...(draft.excluded||[]),{a,b}]},p.player.duration).spans;
        list();
      };
      line.append(hide);
      $('list').append(line);
    }
    draft.excluded?.forEach(({a,b},i)=>{
      const line=document.createElement('div');
      line.textContent='Instrumental · '+fmtTime(a)+' – '+fmtTime(b)+' ';
      const remove=document.createElement('button');
      remove.className='btn mini';
      remove.textContent='Restaurar';
      remove.onclick=()=>{draft.excluded.splice(i,1);list();};
      line.append(remove);
      $('list').append(line);
    });
    draft.spans.forEach(({a,b},i)=>{
      const line=document.createElement('div');
      line.textContent=fmtTime(Math.round(a))+' – '+fmtTime(Math.round(b));
      if(p.player.hasVoice){
        const play=document.createElement('button');
        play.className='btn mini';play.textContent='▶ Oír';
        play.onclick=()=>hear(a,b);
        line.append(play);
      }
      const adjust=document.createElement('button');
      adjust.className='btn mini';adjust.textContent='Ajustar';
      adjust.onclick=()=>{
        $('a').value=a.toFixed(2); $('b').value=b.toFixed(2);
        editing=draft.spans[i];$('a').focus();
        $('error').textContent='Ajusta los segundos y pulsa Añadir coro para sustituir el tramo.';
      };
      line.append(adjust);
      const remove=document.createElement('button');
      remove.className='btn mini';
      remove.textContent='Quitar';
      remove.onclick=()=>{draft.spans.splice(i,1); list();};
      line.append(remove);
      $('list').append(line);
    });
    $('error').textContent='';
  }
  $('open').onclick=()=>{
    if(p.session || p.editor.active || p.editor.dirty) return p.toast('Termina el intento o la edición antes de cambiar de voz.');
    editing=null;
    p.player.pause();
    draft=cleanRoles(p.roles,p.player.duration);
    gaps=isolatedIntro(p.allNotes);
    $('gaps').hidden=!p.words?.length;
    const suggested=!draft.spans.length && p.hints?.length>=2;
    $('choices').hidden=$('hint').hidden=!suggested;
    if(suggested){
      draft.spans=p.hints.map(s=>({...s}));
      $('hint').textContent='¿Quieres cantar también el coro? Hay '+draft.spans.length+' posibles turnos con armonías y sonido repetido. Podría ser un dúo o un instrumento. Escúchalos antes de decidir.';
    }
    const t=p.player.time;
    const f=p.phrases.find(f=>f.end>t) || p.phrases.at(-1);
    $('a').value=(p.player.loop?.a ?? f?.start ?? t).toFixed(2);
    $('b').value=(p.player.loop?.b ?? f?.end ?? p.player.duration).toFixed(2);
    $('mode').value=draft.mode;
    $('hear').checked=draft.hear;
    $('hear').disabled=!p.player.hasVoice;
    list();
    $('dialog').showModal();
  };
  $('add').onclick=()=>{
    const a=$('a').valueAsNumber,b=$('b').valueAsNumber;
    if(!(a>=0 && b-a>=0.1 && b<=p.player.duration+0.01)) {
      $('error').textContent='Revisa los segundos de inicio y fin dentro de la canción.';
      return;
    }
    if(editing) draft.spans=draft.spans.filter(s=>s!==editing);
    editing=null;
    draft.spans.push({a,b});
    draft=cleanRoles(draft,p.player.duration);
    list();
  };
  $('cancel').onclick=()=>$('dialog').close();
  $('exclude').onclick=()=>{
    const a=$('a').valueAsNumber,b=$('b').valueAsNumber;
    if(!(a>=0 && b-a>=0.1 && b<=p.player.duration+0.01)){
      $('error').textContent='Revisa el inicio y el fin dentro de la canción.';
      return;
    }
    editing=null;
    draft.excluded=cleanRoles({spans:[...(draft.excluded||[]),{a,b}]},p.player.duration).spans;
    list();
  };
  $('save').onclick=()=>{
    if(!draft.spans.length && $('mode').value!=='all') {
      $('error').textContent='Añade un tramo de coro o selecciona Ambas voces.';
      return;
    }
    draft.mode=$('mode').value;
    draft.hear=$('hear').checked;
    if(!selectVoice(p.allNotes,draft).length) {
      $('error').textContent='No quedan notas para esta voz. Ajusta los tramos.';
      return;
    }
    try {localStorage.setItem(key(),JSON.stringify(draft));}
    catch {p.toast('No se pudo guardar esta selección en el equipo.');}
    p.cancelHints();
    p.roles=draft;p.hints=[];
    try{localStorage.setItem(key()+'.prompt2','[]');}catch{}
    $('dialog').close();
    document.getElementById('loop-clear').click();
    p._applyNotes();
    p._applyMix();
  };
}
