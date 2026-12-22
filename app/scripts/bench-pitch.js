'use strict';
// node app/scripts/bench-pitch.js vocals.ogg [revision|archivo.wasm] [Hz] [informe.json]
const fs = require('node:fs');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const file = 'app/renderer/js/pitch-worklet.js';
const current = fs.readFileSync(path.join(root,file),'utf8');
const wasm = process.argv[3]?.endsWith('.wasm') ? new WebAssembly.Module(fs.readFileSync(process.argv[3])) : null;
let reference = wasm ? current : execFileSync('git', ['show', (process.argv[3] || 'HEAD') + ':' + file], {cwd:root,encoding:'utf8'});
// Control adicional: dar a JS el mismo orden de acumulación que a Rust.
const js4 = process.argv.includes('--js4');
if (js4) {
  assert.ok(wasm);
  reference = current.replace(/let s = 0;\s+for \(let j = 0; j < W; j\+\+\) \{[^}]+\}/, `
    let s0=0, s1=0, s2=0, s3=0;
    for (let j=0; j<W; j+=4) {
      const v0=x[j]-x[j+tau], v1=x[j+1]-x[j+1+tau];
      const v2=x[j+2]-x[j+2+tau], v3=x[j+3]-x[j+3+tau];
      s0+=v0*v0; s1+=v1*v1; s2+=v2*v2; s3+=v3*v3;
    }
    const s=(s0+s1)+(s2+s3);`);
  assert.notEqual(reference,current);
}
const rate = Number(process.argv[4] || 44100);
assert.ok([44100,48000].includes(rate));
const pcm = execFileSync('ffmpeg',['-v','error','-i',path.resolve(process.argv[2]),'-ac','1','-ar',String(rate),'-f','f32le','-'], {maxBuffer:256*1024*1024});
const samples = new Float32Array(pcm.buffer,pcm.byteOffset,pcm.length/4);
function runner(source, module) {
  let Detector;
  const frames = [];
  const context = {sampleRate:rate,currentTime:0, Math,Float32Array,
    AudioWorkletProcessor:class {port={postMessage:f=>frames.push(f)};},
    registerProcessor:(_,cls)=>{Detector=cls;}};
  vm.runInNewContext(source,context);
  return (size) => {
    frames.length = 0;
    const detector = new Detector({processorOptions:{yin:module}});
    if (module) assert.equal(frames[0]?.backend,'wasm');
    frames.length = 0;
    const start = performance.now();
    for(let i=0;i<size;i+=128) {
      context.currentTime=i/rate;
      detector.process([[samples.subarray(i,i+128)]]);
    }
    return {ms:Math.round(performance.now()-start), frames};
  };
}
const a=runner(reference), b=runner(current,wasm);
for(const fn of [a,b]) fn(Math.min(samples.length,rate*10));
const times=[[],[]];
let readings = 0;
for(let i=0;i<(wasm?6:3);i++){
  const pair = (i%2?[b,a]:[a,b]).map(fn=>fn(samples.length));
  const [before,after]=i%2?pair.reverse():pair;
  assert.equal(before.frames.length,after.frames.length);
  assert.ok(before.frames.length>0);
  readings = before.frames.length;
  for(const [j,f] of before.frames.entries()){
    for(const key of ['f','clarity','rms','t']) assert.equal(after.frames[j][key],f[key]);
  }
  console.log({frames:before.frames.length, beforeMs:before.ms, afterMs:after.ms});
  times[0].push(before.ms);
  times[1].push(after.ms);
}
const medians = times.map(values=>{
  const t = values.slice();
  t.sort((a,b)=>a-b);
  return (t[Math.floor(t.length/2)]+t[Math.floor((t.length-1)/2)])/2;
});
console.log('Medianas (ms)',medians);
if (process.argv[5]) {
  const reduction = 100*(1-medians[1]/medians[0]);
  const result = {rate, readings, wasm:!!wasm, js4, times, medians, reduction,
    qualifies:!!wasm && medians[0]>0 && medians[1]<=0.85*medians[0]};
  fs.writeFileSync(process.argv[5], JSON.stringify(result,null,2));
}
