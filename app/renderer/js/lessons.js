import { PULSE_METRIC } from './pulse.js';

// Ejercicios y motivos originales de Solfy. Intervalos relativos en semitonos.
// Cada fila define el ejemplo y una segunda prueba para transferir la habilidad.
const rows = [
  ['Oído','Una nota en la memoria','Escucha el piano, imagina la nota durante la pausa y canta «mu».','Unísono: dos sonidos con la misma altura.',[0],[2]],
  ['Oído','¿Sube o baja?','Canta «lu» en cada paso y anticipa la dirección antes de entrar.','Una segunda mayor abarca dos semitonos.',[0,2],[2,0]],
  ['Oído','Vuelve a casa','Canta el dibujo con una vocal. Busca el sonido inicial al volver.','El contorno describe la dirección de la melodía.',[0,3,0],[0,4,0]],
  ['Afinación','El puente','Sostén una vocal cómoda en el centro del indicador. Repite con otra vocal.','La dispersión mide las variaciones alrededor de tu centro tonal.',[0],[1]],
  ['Afinación','Vecinos cercanos','Pronuncia «mi» y mueve solo un semitono. Evita pasar de largo.','El semitono equivale a 100 cents.',[0,1,0],[0,-1,0]],
  ['Afinación','Salto de tercera','Imagina la segunda nota antes del salto. Repite el patrón con «na».','La tercera mayor tiene cuatro semitonos y la menor tres.',[0,4,0],[0,3,0]],
  ['Pulso','Cuatro pulsos','Canta un «ta» corto en cada pulso y deja espacio antes del siguiente.','El pulso es la referencia regular. Tu entrada puede coincidir con él, adelantarse o retrasarse.',[0,0,0,0],[0,0,null,0]],
  ['Pulso','Deja un espacio','Canta un «ta», deja pasar un pulso en silencio y responde con dos «ta» cortos.','La cuenta sigue durante el silencio. En la variante cambia el lugar de la pausa.',[0,null,0,0],[0,0,0,null]],
  ['Pulso','La entrada','Cuenta en silencio hasta que llegue tu turno. Entra con un «ta» corto.','La preparación silenciosa permite anticipar la entrada. En la variante esperas un pulso más.',[null,0,0,0],[null,null,0,0]],
  ['Fraseo','Eco musical','Escucha el arco completo. Repite de memoria sobre «la» y comprueba el regreso.','El intervalo es la distancia entre dos alturas. Mantén esas distancias al transportar.',[0,2,4,2,0],[2,4,5,4,2]],
  ['Fraseo','Una frase, dos vocales','Canta el primer motivo con «a» y el segundo con «o». Compara el centro.','El timbre puede variar aunque la frecuencia fundamental permanezca igual.',[0,3,5,3],[0,4,5,4]],
  ['Fraseo','El director','Escucha una vez y responde sin nombres de nota durante el canto.','Retirar la guía permite probar el recuerdo del contorno.',[0,4,7,4,2,0],[0,3,7,5,3,0]],
  ['Intervalos','Cambia la distancia','Escucha la nota de partida y canta primero una cuarta y luego una quinta en la variante.','La cuarta justa abarca cinco semitonos y la quinta justa, siete.',[0,5,0],[0,7,0]],
  ['Dicción','Una vocal después de la consonante','Canta «ma» en cada nota. Repite con «na» y escucha si la vocal mantiene la misma altura.','La consonante marca el comienzo y la vocal sostiene la altura. El resultado mide afinación.',[0,2,4,2],[0,3,5,3]],
  ['Registro','Un paso en tu zona cómoda','Elige la nota inicial y canta «nu» al subir y volver. Si sientes esfuerzo, haz una pausa y elige otro inicio.','Puedes estudiar una zona del registro con intervalos pequeños. La nota de inicio queda a tu elección.',[0,2,4,2,0],[0,2,5,2,0]],
  ['Dinámica y color','Misma afinación, otro nivel','Canta suave y repite con un volumen cómodo algo mayor. Escucha si conservas el centro de las notas.','Cambiar el nivel puede afectar la afinación. Aquí se compara altura, y el nivel se puede explorar en Laboratorio.',[0,0,2,0],[0,0,-2,0]],
  ['Adornos','Dos notas hacia el destino','Canta las dos primeras notas por separado y termina en la tercera. Repite el patrón en la variante.','Un adorno puede conducir hacia una nota principal. Practicar sus alturas por separado ayuda a reconocerlas.',[-2,-1,0],[-3,-2,0]],
  ['Armonía','Oye la tercera','Recuerda la primera nota mientras cantas la tercera y vuelves. Repite con la otra tercera.','El cambio de un semitono distingue una tercera mayor de una menor.',[0,4,0],[0,3,0]],
];
export const lessons = rows.map(([unit,title,action,theory,demo,transfer],i)=>({
  id:i+1,unit,title,action,theory,demo,transfer,blind:i===11,rhythm:unit==='Pulso'
}));

export function pattern(steps, root, beat=0.85) {
  return steps.map((d,i)=>({pitch:d===null ? null : root+d, start:i*beat,end:(i+1)*beat}));
}

const impostorPhrases = [
  { steps: [0, 2, 4], changed: 1, offset: 1 },
  { steps: [0, 5, 2], changed: 2, offset: -1 },
  { steps: [3, 2, 0], changed: 0, offset: 1 },
  { steps: [0, -2, 0], changed: 1, offset: -1 },
];

export function impostorRound(index, root) {
  const { steps, changed, offset } = impostorPhrases[index % impostorPhrases.length];
  const variant = steps.map((step, i) => i === changed ? step + offset : step);
  return { reference: pattern(steps, root, 0.65), variant: pattern(variant, root, 0.65), changed };
}

export function chorusExercise(root) {
  return {
    notes: pattern([4, 5, 7, 5, 4], root),
    accompaniment: pattern([0, 2, 4, 2, 0], root),
  };
}

export function soneroExercise(root) {
  return {
    demo: pattern([0, 4, null, 2], root),
    notes: pattern([0, null, 0, 0], root),
    accompaniment: pattern([-12, -12, -12, -12], root).map(note => ({ ...note, end: note.start + 0.10 })),
  };
}

export function scoreResponse(seq, readings) {
  // Reuse capture and pause checks. Any voiced pitch can fill a response pulse.
  const target = seq.map(note => ({ ...note, pitch: note.pitch === null ? null : 60 }));
  const voice = readings.map(frame => ({ t: frame.t, midi: Number.isFinite(frame.midi) ? 60 : null }));
  return scorePattern(target, voice, 50);
}

export function recommended(history,level) {
  return lessons.findIndex(l=>!history.some(h=>h.lesson===l.id && h.transfer && h.level===level && h.points>=80 &&
    (!l.rhythm || h.metric===PULSE_METRIC)));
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
  {title:'Luz de patio', skill:'Respuesta después de la pausa', beat:0.6, bass:[0,5,0], steps:[0,2,4,null,4,2,5,4,2,null,2,0]},
  {title:'Brisa en la plaza', skill:'Frase en modo menor', beat:0.82, bass:[0,5,0], steps:[0,3,5,7,null,5,3,5,2,3,2,0]},
  {title:'Ronda del río', skill:'Anticipar el salto y volver', beat:0.68, bass:[0,5,0], steps:[4,2,0,2,null,4,7,5,4,2,null,0]},
];

export function arrangePiece(piece, root) {
  const notes = pattern(piece.steps, root, piece.beat);
  const accompaniment = piece.bass.flatMap((pitch, bar) => [0, 2].map(beat => {
    const start = (bar * 4 + beat) * piece.beat;
    return { pitch: root + pitch - 12, start, end: start + piece.beat * 0.85, velocity: 0.45 };
  }));
  return { notes, accompaniment };
}

// Orienta sin alterar el objetivo elegido. Considera también la variante.
export function suggestBase(profile,steps) {
  if (!profile || !Number.isInteger(profile.low) || !Number.isInteger(profile.high)) return null;
  const deltas=steps.filter(Number.isFinite);
  const low=Math.max(36,profile.low-Math.min(...deltas));
  const high=Math.min(84,profile.high-Math.max(...deltas));
  return high<low ? null : Math.round((low+high)/2);
}
