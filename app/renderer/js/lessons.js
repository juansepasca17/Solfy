// Ejercicios y motivos originales de Solfy. Intervalos relativos en semitonos.
// Cada fila define el ejemplo y una segunda prueba para transferir la habilidad.
const rows = [
  ['Oído','Una nota en la memoria','Escucha el piano, imagina la nota durante la pausa y canta «mu».','Unísono: dos sonidos con la misma altura.',[0],[2]],
  ['Oído','¿Sube o baja?','Canta «lu» en cada paso y anticipa la dirección antes de entrar.','Una segunda mayor abarca dos semitonos.',[0,2],[2,0]],
  ['Oído','Vuelve a casa','Canta el dibujo con una vocal. Busca el sonido inicial al volver.','El contorno describe la dirección de la melodía.',[0,3,0],[0,4,0]],
  ['Afinación','El puente','Sostén una vocal cómoda en el centro del indicador. Repite con otra vocal.','La dispersión mide las variaciones alrededor de tu centro tonal.',[0],[1]],
  ['Afinación','Vecinos cercanos','Pronuncia «mi» y mueve solo un semitono. Evita pasar de largo.','El semitono equivale a 100 cents.',[0,1,0],[0,-1,0]],
  ['Afinación','Salto de tercera','Imagina la segunda nota antes del salto. Repite el patrón con «na».','La tercera mayor tiene cuatro semitonos y la menor tres.',[0,4,0],[0,3,0]],
  ['Pulso','Cuatro pulsos','Ataca cada «ta» junto al cambio del indicador. Sin adelantarte.','El pulso es una referencia regular. El ejercicio mide afinación dentro de cada pulso.',[0,2,0,2],[2,0,2,0]],
  ['Pulso','Deja un espacio','Canta «pa», guarda silencio un pulso y responde con dos notas.','Un silencio tiene duración. Conserva la cuenta al dejar de cantar.',[0,null,2,0],[2,null,0,2]],
  ['Pulso','La entrada','Cuenta el primer pulso en silencio. Entra en el segundo y termina con dos pasos.','La preparación silenciosa permite anticipar la entrada.',[null,0,2,4],[null,4,2,0]],
  ['Fraseo','Eco musical','Escucha el arco completo. Repite de memoria sobre «la» y comprueba el regreso.','El intervalo es la distancia entre dos alturas. Mantén esas distancias al transportar.',[0,2,4,2,0],[2,4,5,4,2]],
  ['Fraseo','Una frase, dos vocales','Canta el primer motivo con «a» y el segundo con «o». Compara el centro.','El timbre puede variar aunque la frecuencia fundamental permanezca igual.',[0,3,5,3],[0,4,5,4]],
  ['Fraseo','El director','Escucha una vez y responde sin nombres de nota durante el canto.','Retirar la guía permite probar el recuerdo del contorno.',[0,4,7,4,2,0],[0,3,7,5,3,0]],
];
export const lessons = rows.map(([unit,title,action,theory,demo,transfer],i)=>({
  id:i+1,unit,title,action,theory,demo,transfer,blind:i===11
}));

export function pattern(steps, root, beat=0.85) {
  return steps.map((d,i)=>({pitch:d===null ? null : root+d, start:i*beat,end:(i+1)*beat}));
}

export function recommended(history,level) {
  return lessons.findIndex(l=>!history.some(h=>h.lesson===l.id && h.transfer && h.level===level && h.points>=80));
}

// Los silencios no cuentan como oportunidades de afinar. Una captura rota
// tampoco debe producir una nota baja ni conceder puntos por lo que falta.
export function scorePattern(seq, readings, tolerance) {
  const errors=[];
  let count=0, missing=0, quiet=0, rests=0;
  for(const n of seq) {
    const start=n.start+0.12, end=n.end-0.05;
    const samples=readings.filter(r=>r.t>=start && r.t<end);
    let coverage=0, prev=start;
    for(const r of samples) {
      coverage+=Math.max(0,Math.min(r.t-prev,0.05));
      prev=r.t;
    }
    if (coverage < (end-start)*0.8) return {estado:'captura incompleta'};
    const sung=samples.filter(r=>Number.isFinite(r.midi));
    if (n.pitch===null) {
      rests++;
      if(sung.length<=samples.length*0.2) quiet++;
      continue;
    }
    count++;
    if(sung.length<samples.length*0.5) { missing++;errors.push(null);continue; }
    const cents=sung.map(r=>(r.midi-n.pitch)*100).sort((a,b)=>a-b);
    errors.push(cents[Math.floor(cents.length/2)]);
  }
  const valid=errors.filter(Number.isFinite);
  if (!count || missing>count/2) return {estado:'voz insuficiente'};
  const hits=valid.filter(e=>Math.abs(e)<=tolerance).length;
  return {estado:'medida', puntos:100*(hits+quiet)/(count+rests),hits,count,quiet,rests,errors,
    cobertura:valid.length/count};
}

// Tres miniaturas originales para la aplicación. No requieren importar canciones.
export const pieces = [
  {title:'Luz de patio',steps:[0,2,4,null,4,2,5,4,2,null,2,0]},
  {title:'Brisa en la plaza',steps:[0,3,5,7,null,5,3,5,2,3,2,0]},
  {title:'Ronda del río',steps:[4,2,0,2,null,4,7,5,4,2,null,0]},
];

// Orienta sin alterar el objetivo elegido. Considera también la variante.
export function suggestBase(profile,steps) {
  if (!profile || !Number.isInteger(profile.low) || !Number.isInteger(profile.high)) return null;
  const deltas=steps.filter(Number.isFinite);
  const low=Math.max(36,profile.low-Math.min(...deltas));
  const high=Math.min(84,profile.high-Math.max(...deltas));
  return high<low ? null : Math.round((low+high)/2);
}
