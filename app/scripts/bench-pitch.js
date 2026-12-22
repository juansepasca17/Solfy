'use strict';
// node app/scripts/bench-pitch.js vocals.ogg [revision]
const fs = require('node:fs');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const file = 'app/renderer/js/pitch-worklet.js';
const reference = execFileSync('git', ['show', (process.argv[3] || 'HEAD') + ':' + file], {cwd:root,encoding:'utf8'});
const current = fs.readFileSync(path.join(root,file),'utf8');
const pcm = execFileSync('ffmpeg',['-v','error','-i',path.resolve(process.argv[2]),'-ac','1','-ar','44100','-f','f32le','-'], {maxBuffer:256*1024*1024});
const samples = new Float32Array(pcm.buffer,pcm.byteOffset,pcm.length/4);
function runner(source) {
  let Detector;
  const frames = [];
  const context = {sampleRate:44100,currentTime:0, Math,Float32Array,
    AudioWorkletProcessor:class {port={postMessage:f=>frames.push(f)};},
    registerProcessor:(_,cls)=>{Detector=cls;}};
  vm.runInNewContext(source,context);
  return (size) => {
    const detector = new Detector();
    frames.length = 0;
    const start = performance.now();
    for(let i=0;i<size;i+=128) {
      context.currentTime=i/44100;
      detector.process([[samples.subarray(i,i+128)]]);
    }
    return {ms:Math.round(performance.now()-start), frames};
  };
}
const a=runner(reference), b=runner(current);
for(const fn of [a,b]) fn(Math.min(samples.length,441000));
for(let i=0;i<3;i++){
  const pair = (i%2?[b,a]:[a,b]).map(fn=>fn(samples.length));
  const [before,after]=i%2?pair.reverse():pair;
  assert.equal(before.frames.length,after.frames.length);
  assert.ok(before.frames.length>0);
  for(const [j,f] of before.frames.entries()){
    for(const key of ['f','clarity','rms','t']) assert.equal(after.frames[j][key],f[key]);
  }
  console.log({frames:before.frames.length, beforeMs:before.ms, afterMs:after.ms});
}
