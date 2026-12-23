// ADB forwards this loopback port to the debug WebView of the local emulator.
import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import path from 'node:path';

const port = Number(process.argv[2]);
const action = process.argv[3];
const output = process.argv[4];
assert.ok(Number.isInteger(port) && port > 1024 && port <= 65535);
assert.ok(['picker', 'verify', 'persisted'].includes(action));
if (action === 'verify') {
  assert.ok(output, 'Indica la carpeta de capturas');
  await mkdir(output, {recursive:true});
}
const tabs = await fetch(`http://127.0.0.1:${port}/json/list`).then(response => response.json());
const target = tabs.find(tab => tab.url === 'https://appassets.androidplatform.net/assets/www/index.html');
assert.ok(target, 'No apareció Solfy en el WebView de prueba');
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, {once:true});
  socket.addEventListener('error', reject, {once:true});
});

let nextId=0;
const pending = new Map();
socket.addEventListener('message', ({data}) => {
  const message=JSON.parse(data);
  pending.get(message.id)?.(message);
});
const call = (method, params={}) => new Promise((resolve,reject) => {
  const id=++nextId;
  const timeout=setTimeout(() => {pending.delete(id);reject(Error(method+' agotó su tiempo '+(params.expression||'').slice(0,90)));}, 30000);
  pending.set(id, message => {
    clearTimeout(timeout);
    pending.delete(id);
    if (message.error) reject(Error(message.error.message));
    else resolve(message.result);
  });
  socket.send(JSON.stringify({id,method,params}));
});
async function js(expression) {
  const result=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});
  if (result.exceptionDetails) throw Error(result.result?.description || result.exceptionDetails.text);
  return result.result.value;
}
const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));
async function until(expression, timeout=12000) {
  const deadline=Date.now()+timeout;
  while (Date.now()<deadline) {
    const result=await js(expression);
    if (result) return result;
    await sleep(150);
  }
  throw Error('No llegó a cumplirse '+expression);
}
const click = selector => js(`document.querySelector(${JSON.stringify(selector)}).click(); true`);
async function capture(name) {
  if (!output) return;
  const {data}=await call('Page.captureScreenshot',{format:'png'});
  await writeFile(path.join(output,name+'.png'),Buffer.from(data,'base64'));
}

try {
  await until("window.solfy?.platform?.canTrain && !document.querySelector('#home-vocalia').hidden");
  assert.equal(await js('window.solfy.platform.canProcess'),false);
  if (action === 'picker') {
    assert.equal(await js('typeof window.__solfyStatus'), 'function');
    await click('#btn-import');
    await sleep(500);
    console.log('Solicitud de apertura al selector de archivos');
  } else if (action === 'persisted') {
    assert.ok(await js("window.solfy.library.list().then(songs=>songs.length===1)"));
    assert.ok(await js("window.solfy.scores.list().then(rows=>rows.some(row=>typeof row.report?.voicedPct==='number'))"));
    console.log('OK canción e informe preservados después de reinstalar el APK');
  } else {
    await call('Page.reload');
    await sleep(450);
    await until("typeof window.__solfyStatus==='function'");
    await until("window.solfy.library.list().then(songs=>songs.length)");
    await until("!!document.querySelector('.song [data-act=open]')");
    await click('.song [data-act=open]');
    await until("document.querySelector('#view-practice').classList.contains('active') && window.__solfyStatus().hasVoice");
    await click('#btn-play');
    await until('window.__solfyStatus().time > 0.25');
    await until(`(() => {
      const canvas = document.querySelector('#roll');
      if (canvas.width < 200 || canvas.height < 200) return false;
      const {width, height} = canvas;
      const pixels = canvas.getContext('2d').getImageData(
        Math.round(width / 2) - 4, Math.round(height / 2) - 16, 8, 32
      ).data;
      const colors = new Set();
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 3] === 255) colors.add(pixels[i] | pixels[i + 1] << 8 | pixels[i + 2] << 16);
      }
      return colors.size >= 2;
    })()`);
    await capture('practica-android');
    await click('#btn-opciones');
    await until("document.querySelector('#btn-opciones').getAttribute('aria-expanded') === 'true' && !window.__solfyStatus().playing");
    await capture('controles-android');
    assert.ok(await js("window.__solfyBack() && document.querySelector('#view-practice').classList.contains('active')"));
    await until("window.__solfyStatus().playing && document.querySelector('#btn-opciones').getAttribute('aria-expanded') === 'false'");
    await click('#btn-opciones');
    await click('#btn-stop');
    assert.ok(await js('window.__solfyBack()'));
    assert.equal(await js('window.__solfyStatus().playing'), false);
    assert.equal(await js("document.querySelector('#btn-opciones').getAttribute('aria-expanded')"), 'false');
    await click('#home-vocalia');
    await until("!!document.querySelector('.voc-guide')");
    await js("Array.from(document.querySelectorAll('.voc-guide button')).find(b=>b.textContent==='5 minutos').click(); true");
    await capture('ruta-android');
    await click('#voc-routines');
    await sleep(500);
    await capture('rutinas-android');
    await click('#breath-start');
    await click('#routine .primary');
    await sleep(500);
    await capture('aire-android');
    await js("document.querySelector('#routine').close()");
    await click('.voc-nav button:nth-child(4)');
    await click('[data-impostor-play]');
    await until("!document.querySelector('[data-impostor-choices] button').disabled");
    await click('[data-impostor-choices] button:nth-child(2)');
    assert.match(await js("document.querySelector('.voc-card [role=status]').textContent"),/¡Bien!/);
    await capture('juegos-android');
    await sleep(2000);

    // Replace capture only for this test. An oscillator feeds Web Audio without using the host mic.
    await js(`(async()=>{
      const context=new AudioContext();
      await context.resume();
      const sink=context.createMediaStreamDestination();
      const oscillator=context.createOscillator(), gain=context.createGain();
      oscillator.frequency.value=440; gain.gain.value=0.25;
      oscillator.connect(gain).connect(sink);
      oscillator.start();
      window.__solfyTestSource={context,sink,gain};
      Object.defineProperty(navigator.mediaDevices,'getUserMedia',{
        value:async()=>sink.stream.clone(),configurable:true
      });
      return true;
    })()`);
    await click('.voc-nav button:nth-child(3)');
    await js("const picker = document.querySelector('.voc-card select'); picker.value='69'; picker.dispatchEvent(new Event('change')); true");
    await js("Array.from(document.querySelectorAll('.voc-card button')).find(b=>b.textContent==='Cantar dos segundos').click(); true");
    await js("document.querySelector('#warm-ready')?.click()");
    await until("document.querySelector('#note-check').open && !document.querySelector('#warm-question')");
    await sleep(500);
    await click('#note-start');
    await until("!document.querySelector('#note-harmonics').hidden");
    const score=await js("document.querySelector('#note-state').textContent");
    assert.match(score,/^(98|99|100)\/100/);
    assert.match(await js("document.querySelector('#note-harmonics').textContent"),/H1 · 4[34]\d Hz/);
    await capture('laboratorio-android');
    await click('#note-close');
    await click('.voc-nav button:nth-child(2)');
    await click('.voc-grid button:nth-child(7)');
    await js(`const source=window.__solfyTestSource;
      source.gain.gain.value=0;
      let last;
      source.pulseObserver=new MutationObserver(()=>{
        const cue=document.querySelector('#note-pattern .current[data-pulse-voice]');
        if(!cue || cue===last) return;
        last=cue;
        const time=source.context.currentTime+0.015;
        source.gain.gain.setValueAtTime(0.25,time);
        source.gain.gain.setValueAtTime(0,time+0.3);
      });
      source.pulseObserver.observe(document.querySelector('#note-pattern'),{attributes:true,subtree:true});
      Array.from(document.querySelectorAll('.voc-card button')).find(b=>b.textContent==='Probar variante').click();
      true`);
    await js("document.querySelector('#warm-ready')?.click()");
    await click('#note-start');
    await until("document.querySelector('#note-state').textContent.includes('entradas a tiempo')");
    const rhythm=await js("document.querySelector('#note-state').textContent");
    assert.match(rhythm,/100\/100 · 3 de 3 entradas a tiempo · 1\/1 pausas respetadas/);
    await capture('pulso-android');
    await js(`const tone=window.__solfyTestSource;
      tone.pulseObserver.disconnect();
      tone.gain.gain.cancelScheduledValues(tone.context.currentTime);
      tone.gain.gain.setValueAtTime(0.25,tone.context.currentTime);
      true`);
    await click('#note-close');
    assert.ok(await js("window.__solfyBack() && document.querySelector('#view-practice').classList.contains('active')"));
    await click('#btn-opciones');
    await js(`(async()=>{
      const [song]=await window.solfy.library.list();
      const seek=document.querySelector('#seek');
      seek.value=String(Math.round(30/song.duration*1000));
      seek.dispatchEvent(new Event('input'));
      seek.dispatchEvent(new Event('change'));
      return true;
    })()`);
    await click('[data-play=sing]');
    await until("document.querySelector('#hud-label').textContent === 'Tu turno'");
    await click('#btn-opciones');
    await click('#btn-play');
    await until('window.__solfyStatus().playing && window.__solfyStatus().time > 34');
    await click('#btn-opciones');
    await click('#btn-stop');
    await until("document.querySelector('#result-dialog').open && document.querySelector('#res-report').open");
    assert.match(await js("document.querySelector('#res-report-values').textContent"),/Error absoluto mediano/);
    assert.ok(await js("window.solfy.scores.list().then(rows=>rows.some(row=>typeof row.report?.voicedPct==='number'))"));
    await capture('informe-android');
    await click('#res-take-compare');
    await until("!!document.querySelector('#compare-take fieldset:not([disabled])') && /Comprueba|Poco canto/.test(document.querySelector('#ab-state').textContent)");
    await until(`(() => {
      const c=document.querySelector('#compare-take canvas');
      const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      let red=0,green=0;
      for(let i=0;i<pixels.length;i+=4){
        if(pixels[i]>220 && pixels[i+1]<175) red++;
        if(pixels[i]<115 && pixels[i+1]>190) green++;
      }
      return red>20 && green>20;
    })()`);
    await until("document.querySelector('#compare-take .curvas-vocales')?.naturalWidth===960");
    await sleep(900);
    await capture('comparacion-android');
    assert.ok(await js("window.__solfyBack() && document.querySelector('#result-dialog').open"));
    await until("!document.querySelector('#compare-take')");
    await click('#res-close');
    console.log('OK Android reproducción, ruta, juego, nota, pulso, informe y comparación',score,rhythm);
  }
} finally {
  if (action === 'verify') await js(`window.__solfyPause?.(); delete navigator.mediaDevices.getUserMedia;
    window.__solfyTestSource?.pulseObserver?.disconnect();
    window.__solfyTestSource?.context.close(); true`).catch(() => {});
  socket.close();
}
