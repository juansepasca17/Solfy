// Uso: node app/scripts/medir-letra.mjs paquete.solfy [texto.txt]
// Solo imprime conteos. Sin TXT mide la letra ya guardada.
import fs from 'node:fs';
import {unzipSync, strFromU8} from 'fflate';
import {alinearLetra} from '../renderer/js/letra.js';
import {letraPorNota} from '../renderer/js/silabas.js';
const [, ,file,txt]=process.argv;
if(!file) throw Error('Indica el paquete .solfy y, opcionalmente, un TXT.');
const allowed=new Set(['lyrics.json','meta.json','notes.json','notes_learning.json']);
const z=unzipSync(fs.readFileSync(file),{filter:f=>allowed.has(f.name)&&f.originalSize<=16*1024*1024});
const read=key=>JSON.parse(strFromU8(z[key+'.json']));
const rec=read('lyrics'), normal=read('notes');
if(!rec?.length) throw Error('Falta una referencia de voz.');
const words=txt ? alinearLetra(fs.readFileSync(txt,'utf8'),rec,read('meta').duration,[],normal) : rec;
const pending=words.filter(w=>w.pending).length;
console.log('Total',words.length,'pendientes',pending);
for(const [name,notes] of [['normal',normal],['aprendizaje',read('notes_learning')]]){
  for(const byWord of [true,false]){
    const owners=notes.map(()=>[]);
    const labels=letraPorNota(notes,words,byWord,owners);
    const count=labels.filter(l=>l.trim().split(/\s+/).length>=4).length;
    const assigned=new Set(owners.flat()).size;
    console.log(name,byWord?'palabras':'sílabas','4+',count,'barra',assigned,'solo reloj',words.length-assigned-pending);
    if(count || !words.length) process.exitCode=1;
  }
}
