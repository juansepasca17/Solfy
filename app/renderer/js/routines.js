import { settings } from './settings.js';
import { warmup, technique, counting, breathing, days, cards, needsWarmup, dayKey } from './routine-plan.js';

let lastWarm = 0;
function element(tag,text,cls){
  const node=document.createElement(tag);
  if (cls) node.className=cls;
  if (text) node.textContent=text;
  return node;
}
function button(label,fn,primary=false){
  const b=element('button',label,'btn'+(primary?' primary':''));
  b.onclick=fn;
  return b;
}
function modal(name){
  const dialog=element('dialog',null,'dialog routine-dialog');
  dialog.id=name;
  dialog.setAttribute('aria-labelledby',name+'-title');
  document.body.append(dialog);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  return dialog;
}
export function beforeSinging(start, pause){
  if (!needsWarmup(settings,lastWarm)){
    lastWarm=Date.now();
    return start();
  }
  if (document.querySelector('#warm-question[open],#routine[open]')) return;
  pause?.();
  const d=modal('warm-question');
  const h=element('h2','¿Ya preparaste tu voz?');
  h.id='warm-question-title';
  const row=element('div',null,'voc-actions');
  const proceed=()=>{lastWarm=Date.now();d.close();start();};
  const ready=button('Ya calenté',proceed);
  ready.id='warm-ready';
  row.append(button('Calentar · 5 min',()=>{d.close();run('Calentamiento',warmup);},true),ready,
    button('Saltar por hoy',()=>{settings.warmSkip=dayKey();proceed();}),
    button('Cancelar',()=>d.close()));
  d.append(h,element('p','Suelta la espalda, prepara el aire y despierta la voz. Sin micrófono. Al volver, pulsa de nuevo para cantar.'),row);
  d.showModal();
}

function run(label,steps,day,onDone){
  const d=modal('routine');
  const head=element('div',label,'routine-label');
  const track=element('progress');
  track.max=steps.reduce((a,x)=>a+x[0],0);
  track.setAttribute('aria-label','Progreso de la rutina');
  const clock=element('output',null,'routine-clock');
  const title=element('h2');
  title.id='routine-title';
  const cue=element('p',null,'routine-cue');
  const instructions=element('div');
  instructions.setAttribute('aria-live','polite');
  instructions.append(title,cue);
  const actions=element('div',null,'voc-actions');
  const previous=button('Anterior',()=>move(-1));
  const toggle=button('Pausar',()=>paused ? resume() : pause(),true);
  const next=button('Siguiente',()=>move(1));
  const close=button('Salir',()=>d.close());
  actions.append(previous,toggle,next,close);
  d.append(head,track,clock,instructions,actions,element('p','El tiempo incluye descansos. Respira cuando lo necesites. Si notas mareo o molestias, detente.','muted small'));
  let index=0, left=steps[0][0], stamp=performance.now(), paused=false, timer;
  function tick(){
    if(!d.open || paused) return;
    const now=performance.now();
    left-=(now-stamp)/1000;
    stamp=now;
    if(left<=0) return move(1);
    paint();
  }
  function paint(){
    track.value=track.max-steps.slice(index+1).reduce((a,x)=>a+x[0],0)-left;
    clock.textContent=Math.ceil(left)+' s';
  }
  function pause(){
    if(index>=steps.length) return;
    paused=true;
    clearInterval(timer);
    toggle.textContent='Reanudar';
  }
  function resume(){
    paused=false;
    toggle.textContent='Pausar';
    stamp=performance.now();
    clearInterval(timer);
    timer=setInterval(tick,150);
  }
  function move(delta){
    index=Math.max(0,index+delta);
    if(index===steps.length){
      clearInterval(timer);
      track.value=track.max;
      clock.textContent='';
      title.textContent='Fin de la guía';
      cue.textContent=day?'¿Quieres marcar este día como realizado? Puedes repetirlo cuando quieras.':'Descansa un momento. Cuando quieras, vuelve a tu práctica.';
      actions.replaceChildren();
      if(day) actions.append(button('Marcar día '+day,()=>{
        settings.breathDone=[...new Set([...(settings.breathDone||[]),day])];
        onDone?.(); d.close();
      },true));
      if(steps===warmup) actions.append(button('Ya calenté',()=>{lastWarm=Date.now();d.close();},true));
      actions.append(button('Volver',()=>d.close()));
      return;
    }
    [left,title.textContent,cue.textContent]=steps[index];
    stamp=performance.now();
    head.textContent=label+' · '+(index+1)+' de '+steps.length;
    previous.disabled=index===0;
    next.textContent=index===steps.length-1?'Terminar':'Siguiente';
    paint();
  }
  const visibility=()=>{if(document.hidden) pause();};
  document.addEventListener('visibilitychange',visibility);
  d.addEventListener('close',()=>{
    clearInterval(timer);
    document.removeEventListener('visibilitychange',visibility);
  },{once:true});
  d.showModal(); move(0); resume();
}

const classes=[
  'Respiración y apoyo','Pecho, cabeza y pasaje','Apertura vocal','Vocalización',
  'Cantar sin forzar','Notas agudas','Laringe y emisión',
];
export function routinePanel(stop){
  const panel=element('section',null,'voc-card routine-panel');
  const row=element('div',null,'voc-actions');
  const launch=(...args)=>{stop();run(...args);};
  row.append(button('Calentar · 5 min',()=>launch('Calentamiento',warmup),true),
    button('Técnica · 8 min',()=>launch('Técnica vocal',technique)),
    button('Pinocho · 90 s',()=>launch('El bosque de Pinocho',counting)));
  panel.append(element('h2','Prepara tu voz'),element('p','Guías sin micrófono ni puntuación. Puedes pausar o saltar pasos.','muted'),row);
  const group=element('section',null,'routine-group');
  const picker=element('select');
  picker.setAttribute('aria-label','Día de respiración');
  const count=element('span',null,'muted small');
  function refresh(){
    const done=new Set(settings.breathDone||[]);
    count.textContent=done.size+' de 30 días';
    picker.replaceChildren(...days.map((text,i)=>new Option((done.has(i+1)?'✓ ':'')+'Día '+(i+1)+' · '+text,i+1)));
    picker.value=String(days.findIndex((_,i)=>!done.has(i+1))+1 || 30);
  }
  refresh();
  const daily=button('Empezar · 5 min',()=>{
    const day=Number(picker.value);
    launch('Respiración · Día '+day,breathing(day),day,()=>{refresh();showDay();});
  },true);
  daily.id='breath-start';
  const card=element('select');
  card.setAttribute('aria-label','Ejercicio libre');
  for(const [id,[name]] of Object.entries(cards))card.add(new Option(name,id));
  const line=element('div',null,'voc-actions');
  line.append(picker,daily);
  const free=element('div',null,'voc-actions');
  const interval=element('select'), rounds=element('select');
  interval.setAttribute('aria-label','Segundos por ronda');
  rounds.setAttribute('aria-label','Número de rondas');
  for(const n of [6,10,12,15,20,30,35,40,45,60]) interval.add(new Option(n+' s',n));
  for(const n of [1,2,3,6]) rounds.add(new Option(n+(n===1?' ronda':' rondas'),n));
  interval.value='15';
  rounds.value='2';
  const build=()=>breathing(1,card.value,{seconds:Number(interval.value),rounds:Number(rounds.value)});
  const go=button('',()=>launch('Respiración libre',build()));
  const preview=element('p','','muted small');
  function updateFree(){
    const steps=build();
    const total=steps.reduce((s,[seconds])=>s+seconds,0);
    go.textContent='Practicar · '+Math.floor(total/60)+':'+String(total%60).padStart(2,'0');
    preview.textContent=steps[0][2]+' Cada ronda admite varias respiraciones.';
  }
  for(const select of [card,interval,rounds]) select.onchange=updateFree;
  updateFree();
  free.append(card,interval,rounds,go);
  group.append(element('h2','Respiración'),count,element('p','21 días de control del aire y 9 de aplicación al canto. Adaptación para voz.','muted'),line,element('h3','Ejercicio libre'),free,preview);
  const agenda=element('p','','muted small');
  const showDay=()=>{
    const steps=breathing(Number(picker.value));
    agenda.textContent=steps.filter(step=>Object.values(cards).some(([title])=>step[1]===title)).map(step=>step[1]).join(' → ');
  };
  picker.addEventListener('change',showDay);
  line.after(agenda);
  showDay();
  const refs=element('details');
  refs.append(element('summary','Curso de Natalia Bliss · 7 clases'));
  refs.append(element('p','Opcional. Cada clase abre YouTube en línea. La guía funciona sin conexión.','muted'));
  classes.forEach((name,i)=>refs.append(button((i+1)+' · '+name+' ↗',async()=>{
    try{await window.solfy.lessonVideo(i+1);}
    catch{refs.querySelector('p').textContent='No se pudo abrir YouTube. Comprueba el navegador.';}
  })));
  panel.append(group,refs);
  return panel;
}
