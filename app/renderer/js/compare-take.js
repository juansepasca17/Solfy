import { preparePitch, pitchNode } from './mic.js';
import { settings } from './settings.js';
import { freqToMidi, midiName } from './notation.js';

function median(values) {
  const ordered = values.slice().sort((a,b)=>a-b);
  const mid = Math.floor(values.length/2);
  return ordered.length%2 ? ordered[mid] : (ordered[mid-1]+ordered[mid])/2;
}

// Comparación simultánea. Se conserva el eje temporal y solo se retira una
// transposición fija en modo relativo. No se interpolan los silencios.
export function comparePitch(points, relative) {
  const diffs = points.filter(p=>Number.isFinite(p.voice)&&Number.isFinite(p.ref)).map(p=>p.voice-p.ref);
  const enough = diffs.length >= 12;
  const offset = relative && enough ? median(diffs) : 0;
  return {offset,count:diffs.length,error:enough ? median(diffs.map(x=>Math.abs(x-offset)*100)) : null};
}

function draw(canvas,points,offset,length) {
  const c=canvas.getContext('2d');
  const {width:w,height:h}=canvas;
  const values=points.flatMap(p=>[p.ref,Number.isFinite(p.voice)?p.voice-offset:null]).filter(Number.isFinite);
  const lo=Math.floor(Math.min(...values,values.length?Infinity:54))-2;
  const hi=Math.ceil(Math.max(...values,lo+8))+2;
  const y=m=>12+(hi-m)*(h-50)/(hi-lo);
  const x=t=>70+t/length*(w-88);
  c.fillStyle='#14171f'; c.fillRect(0,0,w,h);
  c.font='17px Segoe UI'; c.fillStyle='#cdd4e0'; c.strokeStyle='#353a46'; c.lineWidth=1;
  for(let m=lo;m<=hi;m+=Math.max(1,Math.ceil((hi-lo)/7))) {
    c.fillText(midiName(m),8,y(m)+6);
    c.beginPath();c.moveTo(68,y(m));c.lineTo(w,y(m));c.stroke();
  }
  for(let t=0;t<length;t++) c.fillText('+'+t+'s',x(t),h-8);
  for(const [key,color] of [['ref','#ff8686'],['voice','#50e4be']]) {
    c.lineWidth=3;c.strokeStyle=color;c.lineCap='round';c.beginPath();
    let prev=null;
    for(const p of points) {
      if(!Number.isFinite(p[key])) {prev=null;continue;}
      const pitch=p[key]-(key==='voice'?offset:0);
      if(prev===null || Math.abs(prev-pitch)>5) c.moveTo(x(p.t),y(pitch));
      else c.lineTo(x(p.t),y(pitch));
      prev=pitch;
    }
    c.stroke();
  }
}

async function extract(buffer,offset,duration) {
  const rate=44100;
  const oc=new OfflineAudioContext(1,Math.ceil(rate*duration),rate);
  const node=pitchNode(oc,await preparePitch(oc,settings.wasmPitch));
  const frames=[];
  node.port.onmessage=({data})=>{
    if(!data.backend) frames.push({time:data.t,voice:data.clarity>0.8&&data.f>0?freqToMidi(data.f):null});
  };
  const src=oc.createBufferSource();
  src.buffer=buffer;
  src.connect(node).connect(oc.destination);
  src.start(0,offset,duration);
  await oc.startRendering();
  const expected=Math.floor(Math.ceil(oc.length/128)*128/1024);
  for(let i=0;i<50&&frames.length<expected;i++) await new Promise(r=>setTimeout(r,10));
  node.disconnect();node.port.close();
  if(frames.length!==expected) throw Error('No se pudo leer la toma completa.');
  return frames;
}

export async function compareTake(id,file,{ blob=null, position, originalSource, focusStart }={}) {
  if(document.getElementById('compare-take')) return;
  const dlg=document.createElement('dialog');
  dlg.id='compare-take';dlg.className='dialog';
  dlg.innerHTML=`
    <h2>Tu voz y el cantante</h2>
    <p class="muted small">Elige dónde empieza el mismo fragmento en cada pista. Ajusta los tiempos si hubo pausas, cambios de velocidad o saltos.</p>
    <fieldset disabled>
      <div class="ab-row">
        <label>Canción (s)<input type="number" min="0" step="0.01" id="ab-song"></label>
        <label>Toma (s)<input type="number" min="0" step="0.01" value="0" id="ab-mine"></label>
        <label>Velocidad (%)<input type="number" min="25" max="200" value="100" id="ab-rate"></label>
        <button class="btn primary" id="ab-update">Comparar</button>
      </div>
      <div class="ab-row">
        <button class="btn" id="ab-ref">▶ Cantante</button>
        <button class="btn" id="ab-voice">▶ Mi toma</button>
        <button class="btn" id="ab-stop">Detener</button>
        <label><input type="checkbox" id="ab-relative"> Altura relativa</label>
        <label><input type="checkbox" id="ab-dtw"> Ajustar contorno (DTW)</label>
      </div>
      <canvas width="960" height="320" aria-label="Altura de ambas voces en el tiempo"></canvas>
      <p class="small"><b class="ab-red">━ Cantante</b>　<b class="ab-green">━ Mi toma</b>　Los huecos indican tono incierto.</p>
    </fieldset>
    <p id="ab-state" role="status">Cargando la toma local…</p>
    <div class="dialog-actions"><button class="btn" id="ab-close">Cerrar</button></div>`;
  document.body.append(dlg);
  const $=sel=>dlg.querySelector(sel);
  const state=$('#ab-state');
  const original=new Audio(),mine=new Audio();
  let timer,objectUrl,revision=0;
  function stop(){clearTimeout(timer);original.pause();mine.pause();}
  dlg.onclose=()=>{
    revision++;
    stop();
    for(const audio of [original,mine]){audio.removeAttribute('src');audio.load();}
    if(objectUrl) URL.revokeObjectURL(objectUrl);
    dlg.remove();
  };
  $('#ab-close').onclick=()=>dlg.close();
  dlg.showModal();
  try {
    const data=await window.solfy.library.load(id);
    if(!data.media.vocals||!data.pitchCurve?.midi?.length) throw Error('Esta canción necesita la voz original y su curva de tono para poder comparar.');
    if (!blob) {
      const take=await window.solfy.takes.read(id,file);
      const bytes=Uint8Array.from(atob(take.b64),c=>c.charCodeAt(0));
      blob=new Blob([bytes],{type:take.mime});
      position=take.position;
    }
    if(!dlg.open) return;
    const decoded=await new OfflineAudioContext(1,128,22050).decodeAudioData(await blob.arrayBuffer());
    if(!dlg.open) return;
    objectUrl=URL.createObjectURL(blob);
    mine.src=objectUrl;
    original.src=originalSource || window.solfy.mediaUrl(id,'vocals.ogg');
    const start=position?.start??0;
    const rate=position?.rate??1;
    const offset=(focusStart-start)/rate;
    const useFocus=position && offset>=0 && offset+0.3<decoded.duration;
    $('#ab-song').value=(useFocus?focusStart:start).toFixed(2);
    $('#ab-mine').value=(useFocus?offset:0).toFixed(2);
    $('#ab-rate').value=Math.round(rate*100);
    $('fieldset').disabled=false;
    $('#ab-stop').onclick=stop;
    let points=[],length=0;
    const render=()=>{
      const relative=$('#ab-relative').checked;
      const r=comparePitch(points,relative);
      const align=$('#ab-dtw').checked;
      const display=align?alignContour(points,r.offset):points;
      draw($('canvas'),display,r.offset,length);
      state.textContent=r.error===null?'Poco canto simultáneo. Ajusta los inicios y vuelve a comparar.':
        'Diferencia mediana de altura: '+Math.round(r.error)+' cents.'+
        (relative?' Desplazamiento retirado: '+r.offset.toFixed(2)+' semitonos.':'')+
        ' Comprueba la alineación de oído.';
      if (align) {
        const adjusted=comparePitch(display.map(p=>({...p,voice:Number.isFinite(p.voice)?p.voice-r.offset:null})),false);
        state.textContent+=' Curva del cantante ajustada hasta ±350 ms.'+
          (adjusted.error==null?'':' Diferencia ajustada: '+Math.round(adjusted.error)+' cents.')+
          ' El audio y el puntaje conservan su tiempo original.';
      }
    };
    $('#ab-dtw').onchange=$('#ab-relative').onchange=()=>{if(points.length)render();};
    function read(){
      if(![...dlg.querySelectorAll('input[type=number]')].every(n=>n.value && n.reportValidity())) throw Error('Revisa los valores de inicio y velocidad.');
      const a=Number($('#ab-song').value),b=Number($('#ab-mine').value),rate=Number($('#ab-rate').value)/100;
      const duration=Math.min(8,decoded.duration-b,(data.meta.duration-a)/rate);
      if(!(duration>0.3)) throw Error('Elige un inicio anterior al final de ambas pistas.');
      return {a,b,rate,duration};
    }
    const play=async voice=>{
      stop();
      const audio=voice?mine:original;
      try {
        const {a,b,rate,duration}=read();
        audio.playbackRate=voice?1:rate;
        audio.currentTime=voice?b:a;
        await audio.play();
        timer=setTimeout(stop,duration*1000);
      } catch(e){if(e.name!=='AbortError') state.textContent=e.message;}
    };
    $('#ab-ref').onclick=()=>play(false);
    $('#ab-voice').onclick=()=>play(true);
    const compare=async()=>{
      const turn=++revision;
      stop();
      try {
        const {a,b,rate,duration}=read();
        state.textContent='Midiendo el fragmento…';
        const frames=await extract(decoded,b,duration);
        if(turn!==revision) return;
        const curve=data.pitchCurve;
        length=duration;
        points=frames.map(f=>({t:f.time,voice:f.voice,ref:curve.midi[Math.round((a+f.time*rate)/curve.hop)]}));
        render();
      } catch(e){if(turn===revision) state.textContent=e.message;}
    };
    for(const n of dlg.querySelectorAll('input[type=number]')) n.oninput=()=>{
      revision++; stop();points=[];$('canvas').getContext('2d').clearRect(0,0,960,320);
      state.textContent='Pulsa Comparar para actualizar las curvas.';
    };
    $('#ab-update').onclick=compare;
    await compare();
  } catch(e){state.textContent=e.message;}
}

// DTW con banda temporal. Solo sirve para estudiar la forma de la melodía.
// Alinea la referencia al reloj de la toma sin cambiar el audio ni la puntuación.
export function alignContour(points, offset=0, band=0.35) {
  if(!points.length || points.length>1000) return points;
  const n=points.length;
  const trace=Array.from({length:n},()=>new Uint8Array(n));
  let prev=new Float64Array(n+1).fill(Infinity),cur=new Float64Array(n+1);
  prev[0]=0;
  for(let i=1;i<=n;i++){
    cur.fill(Infinity);
    const {voice,t}=points[i-1];
    for(let j=1;j<=n;j++){
      const ref=points[j-1].ref;
      const dt=Math.abs(t-points[j-1].t);
      if(dt>band)continue;
      const a=Number.isFinite(voice),b=Number.isFinite(ref);
      const cost=a&&b?Math.min(4,Math.abs(voice-offset-ref)):a===b?0:2;
      let best=prev[j-1],dir=0;
      if(prev[j]+0.3<best){best=prev[j]+0.3;dir=1;}
      if(cur[j-1]+0.3<best){best=cur[j-1]+0.3;dir=2;}
      cur[j]=best+cost+dt*0.6;
      trace[i-1][j-1]=dir;
    }
    [prev,cur]=[cur,prev];
  }
  const out=points.slice();
  for(let i=n-1,j=n-1;i>=0&&j>=0;){
    const dir=trace[i][j];
    if(dir!==2){
      out[i]={...points[i],ref:points[j].ref,shift:points[j].t-points[i].t};
      i--;
    }
    if(dir!==1)j--;
  }
  return out;
}
