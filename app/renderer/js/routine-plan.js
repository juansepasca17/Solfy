// Duraciones de pantalla. Ninguna indica cuánto sostener el aire o una nota.
export const warmup = [
  [30,'Suelta los hombros','Sube y deja caer los hombros suavemente. Haz círculos pequeños y cambia el sentido.'],
  [35,'Moviliza la espalda','Siéntate en una silla estable, pies apoyados. Cruza los brazos sobre el pecho. Con las caderas quietas, gira suavemente el tronco a un lado, vuelve al centro y cambia de lado.'],
  [30,'Libera el cuello','Mira despacio a un lado y al otro. Asiente suavemente y vuelve al centro. Evita los giros completos y los extremos.'],
  [30,'Afloja la mandíbula','Deja la mandíbula suelta. Alterna una mueca, un puchero y una sonrisa pequeña. Descansa entre gestos.'],
  [35,'Despierta la lengua','Recorre los labios con la punta de la lengua. Cambia de dirección y recorre por dentro las mejillas sin empujar.'],
  [25,'Prepara el aire','Deja salir el aire cómodamente. Inspira sin forzar y suelta una «sss» breve. Respira con normalidad.'],
  [45,'Trino de labios','Prueba un «brrr» breve con aire, descansa y añade una nota cómoda. Si no sale, prueba «mmm».'],
  [35,'Tarareo y sirena','Tararea «mmm». Descansa. Desliza la voz un poco hacia arriba y vuelve sin buscar extremos.'],
  [35,'De la vocal a la frase','Abre «mmm» hacia «ma». Di «en el bosque de Pinocho» y luego cántalo en una zona cómoda.'],
];
export const technique = [
  ['Apoyo y estabilidad','Escucha mentalmente una nota cómoda. Prueba «mmm» y después «ma».','Cambia la vocal manteniendo la nota.','Canta «pinocho» y escucha si la última vocal conserva la altura.'],
  ['Legato','Une tres notas vecinas con «u», como una sola línea.','Prueba cinco notas con «ng» o «u» y vuelve al inicio.','Une «en el bosque» sin separar cada sílaba.'],
  ['Resonancia y pasaje','Alterna un trino de labios y una sirena pequeña.','Repite con «mmm» a una altura cómoda.','Canta «todos cuentan» y conecta las dos alturas que elijas.'],
  ['Apertura y dicción','Di «anchoa» con la mandíbula suelta. Escucha cada vocal.','Di «pin uno, pin dos» despacio y luego a pulso.','Canta una frase suave y repítela con un poco más de presencia. Conserva las consonantes.'],
].flatMap(([name,demo,tryIt,phrase])=>[
  [20,name,demo],[30,'Pruébalo',tryIt],[15,'Descansa','Respira con normalidad.'],
  [40,'Aplica a una frase',phrase],[15,'Escucha el resultado','¿Qué cambió? Descansa antes de seguir.'],
]);
export const rhyme = 'En el bosque de Pinocho, todos cuentan hasta ocho.';
export const counting = [
  [15,'Escucha tu ritmo',rhyme+' Di la frase con naturalidad.'],
  [20,'Cuenta en grupos','Pin uno, pin dos, pin tres, pin cuatro. Toma aire cómodamente. Pin cinco, pin seis, pin siete, pin ocho. Haz grupos más cortos si quieres.'],
  [20,'Añade palmas','Marca cada número con una palma. Mantén el pulso y elige dónde respirar.'],
  [20,'Llévalo a una nota','Canta el verso en una nota cómoda. Descansa y repite el conteo.'],
  [15,'Comprueba la dicción','¿El último «pin» sonó tan claro como el primero? Prueba otra vez con menos números por grupo.'],
];
export const cards = {
  A:['Respiración natural','Observa el movimiento del aire. Deja los hombros sueltos.'],
  B:['Respiración suave','Suelta un hilo de aire uniforme y suave, sin retenerlo.'],
  C:['Apoyo con «sss»','Haz una «sss» breve y pareja. Recupera el aire cuando lo necesites.'],
  D:['Respiración crescendo','Pasa de un soplo suave a uno moderado de forma gradual.'],
  E:['Respiración decrescendo','Empieza con aire moderado y reduce poco a poco hasta suave.'],
  F:['Crescendo y decrescendo','En un soplo cómodo, pasa de suave a moderado y vuelve a suave.'],
  G:['Decrescendo y crescendo','Empieza moderado, suaviza el flujo y vuelve al nivel inicial.'],
  H:['Respiración suave para-sopla','Sopla suavemente un segundo y descansa otro. Toma aire cuando quieras.'],
  I:['Respiración suave-fuerte','Alterna suave y firme sin cortar el flujo. Termina antes de quedarte sin aire.'],
  J:['Respiración suave-medio-fuerte','Suave, medio, algo más firme, medio, suave. Mantén el esfuerzo cómodo.'],
  K:['Bombeada suave','Sobre un flujo suave añade dos pequeños acentos, sin empujar.'],
  L:['Frase y respiración',rhyme+' Elige una pausa y di la frase sin apurar el aire.'],
  M:['Respiración profunda','Inhala con calma. Deja que el aire salga enseguida, sin apurar el ritmo.'],
  N:['Respiración vigorosa','Prueba un soplo breve y decidido. Descansa entre intentos.'],
  O:['Respiración poderosa · papel','Sujeta una hoja a unos 15 cm. Haz que se incline con un soplo uniforme y cómodo.'],
  P:['Respiración vigorosa para-sopla','Alterna un soplo breve y firme con una pausa cómoda. Relaja la mandíbula.'],
};
// Cada bloque ocupa un minuto. Los intervalos largos admiten varias respiraciones.
// Las pausas naturales sustituyen las retenciones y el jadeo del método para metales.
const course = [
  'MBCBA','MBNCA','MBNAC','MNABC','MNBCA','MANBC','MOBAN',
  'MCNBA','MOBNA','MONCA','MODEN','MDBEA','MDEFA','MEGFA',
  'MDHPE','MPHFG','MHPDG','MIJFB','OIJGA','OIJFK','OIJKG',
];
const application = ['ABCHL','ADEFL','AIJKL'];
export const days = [
  'Respiración profunda y suave','Añade un soplo firme','Contrasta los soplos',
  'Recupera el aire','Flujo uniforme','Control del soplo',
  'Respiración poderosa con papel','Estabilidad con «sss»','Observa el papel',
  'Cambia la intensidad','Crescendo y decrescendo','Gradúa el flujo',
  'Dibuja un arco','Invierte el arco','Para-sopla',
  'Alterna los soplos','Controla las pausas','Dos y tres intensidades',
  'Combina los niveles','Respiración bombeada','Repaso de dinámicas',
  'Texto hablado','Una sílaba','Una frase breve',
  'Frase ascendente','Frase descendente','Frase en arco',
  'Tu canción','Otra frase','Sin ayuda',
];
const phrases = [
  'Elige dónde respirar en el verso de Pinocho.', 'Di el verso y observa la pausa.', 'Repite el verso de memoria.',
  'Lee en voz alta una frase de tu canción.', 'Sustituye las palabras por «lu».', 'Canta la frase con su letra.',
  'Canta una frase que suba.', 'Canta una frase que baje.', 'Canta una frase que suba y vuelva.',
  'Elige una pausa en tu canción.', 'Aplica la misma idea a una frase nueva.', 'Sin mirar la letra, prueba otra frase. ¿Pudiste elegir la pausa?',
];
function guidedTiming(day,id){
  if(id==='B') return [5,1,[30,35,40,40,45,45][day-1]??45];
  if(id==='M' || id==='A') return [10,2,[10,12,15][(day-1)%3]];
  return [15,3,id==='O'?6:7];
}

export function breathing(day, single, options={}) {
  if (!Number.isInteger(day) || day<1 || day>30) throw RangeError('Día inválido');
  if(single!=null && !Object.hasOwn(cards,single)) throw RangeError('Ejercicio inválido');
  const ids = single || (day<=21 ? course[day-1] : application[Math.floor((day-22)/3)]);
  const windowSec = options.seconds ?? (single ? 15 : [10,12,15][(day-1)%3]);
  const rounds = options.rounds ?? 2;
  if(![6,10,12,15,20,30,35,40,45,60].includes(windowSec) || ![1,2,3,6].includes(rounds)) throw RangeError('Tiempo o rondas inválidos');
  return [...ids].flatMap(id=>{
    const [title, action] = cards[id];
    const cue = id==='L' && !single ? phrases[day-19] : action;
    const guided=!single && day<=21;
    const [intro,repeats,seconds]=guided ? guidedTiming(day,id) : [10,rounds,windowSec];
    const rest=guided ? (60-intro)/repeats-5-seconds : Math.max(5,20-seconds);
    const steps=[[intro,title,cue+' · '+repeats+' × '+seconds+' s de práctica.']];
    for(let i=1;i<=repeats;i++){
      if(id==='A') steps.push([5,'A tu ritmo','Respira con naturalidad.']);
      else steps.push([3,'Suelta el aire','Deja salir el aire sin empujar.'],
                      [2,'Toma aire','Inhala con comodidad. Puedes pausar si necesitas más tiempo.']);
      steps.push([seconds,title+' · '+i+' de '+repeats,cue+' Respira cuando quieras.'],
                 [rest,i===repeats?'Descansa':'Recupera','Vuelve a respirar con normalidad. Puedes pausar antes de continuar.']);
    }
    return steps;
  });
}

export function dayKey(date=new Date()){
  return [date.getFullYear(),date.getMonth()+1,date.getDate()].join('-');
}
export function needsWarmup(prefs, last, now=Date.now()){
  return prefs.warmReminder && prefs.warmSkip!==dayKey(new Date(now)) &&
    (!last || now-last>=45*60*1000 || dayKey(new Date(last))!==dayKey(new Date(now)));
}
