const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { PassThrough } = require('node:stream');
const test = require('node:test');
const vm = require('node:vm');

function fixture(writeMidis, songs = []) {
  const children = [];
  const statuses = new Map();
  const file = path.join(__dirname, '../lib/engine-runner.js');
  const module = { exports: {} };
  const modules = {
    electron: { app: { isPackaged: false } },
    child_process: {
      spawn(_command, args) {
        const child = new EventEmitter();
        child.args = args;
        child.stdout = new PassThrough();
        child.stderr = new PassThrough();
        child.exitCode = null;
        children.push(child);
        return child;
      },
    },
    fs: { existsSync: () => true, promises: { readFile: async () => '{"duration":30}' } },
  };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), {
    module, __dirname: path.dirname(file), process, console,
    require: name => modules[name] || require(name),
    setTimeout, clearTimeout, setInterval, clearInterval,
  });
  const library = {
    song: id => songs.find(song => song.id === id) || { title: id },
    list: () => songs,
    dir: id => path.join(__dirname, id),
    sourceFile: id => path.join(__dirname, id, 'source.m4a'),
    update: (id, entry) => {
      const song = songs.find(s => s.id === id);
      if (song) Object.assign(song, entry);
      if (entry.status) statuses.set(id, entry.status);
    },
    writeMidis,
  };
  return { runner: new module.exports.EngineRunner(library, () => {}), children, statuses };
}

test('la cola espera al cierre del motor y a la escritura del MIDI', async () => {
  let finishMidi;
  const midi = new Promise(resolve => { finishMidi = resolve; });
  const { runner, children, statuses } = fixture(() => midi);
  runner.enqueue('uno');
  runner.enqueue('dos');
  runner.enqueue('uno');
  assert.equal(statuses.get('uno'), 'processing');
  const first = runner.current.closed;
  children[0].stdout.write('{"type":"done"}\n');
  assert.equal(children.length, 1);
  children[0].emit('close', 0);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(children.length, 1);
  finishMidi();
  await first;
  assert.equal(statuses.get('uno'), 'ready');
  assert.equal(children.length, 2);
  const second = runner.current.closed;
  children[1].stdout.write('{"type":"error","message":"archivo inválido"}\n');
  children[1].emit('close', 1);
  await second;
  assert.equal(statuses.get('dos'), 'error');
});

test('cancelar espera al cierre incluso si el ejecutable no pudo iniciarse', async () => {
  const { runner, children, statuses } = fixture();
  runner.enqueue('uno');
  const cancel = runner.cancelAndWait('uno');
  children[0].emit('error', new Error('ENOENT'));
  children[0].emit('close', -1);
  await cancel;
  assert.equal(statuses.get('uno'), 'error');
  assert.equal(runner.current, null);
});

test('restaura trabajos y aplica prioridad mientras la cola está pausada', async () => {
  const { runner, children, statuses } = fixture(undefined, [
    { id: 'uno', status: 'processing', created: '2026-01-01T00:00:00.000Z' },
    { id: 'dos', status: 'queued', created: '2026-01-01T00:00:01.000Z' },
  ]);
  runner.setPaused(true);
  runner.restore();
  runner.prioritize('dos');
  runner.setQueuedDevice('dos', 'cpu');
  assert.equal(statuses.get('uno'), 'queued');
  assert.equal(children.length, 0);
  runner.setPaused(false);
  assert.equal(runner.current.id, 'dos');
  assert.equal(children[0].args[children[0].args.indexOf('--device') + 1], 'cpu');
  runner.setPaused(true);
  const closed = runner.current.closed;
  children[0].emit('close', 1);
  await closed;
  assert.equal(children.length, 1);
  assert.equal(runner.queue[0], 'uno');
});

test('configura CPU y GPU de forma independiente para el próximo archivo', async () => {
  const { runner, children } = fixture();
  runner.setDevice('gpu');
  runner.setProfile('economy');
  runner.setGpuLoad('full');
  runner.enqueue('uno');
  assert.equal(children[0].args[children[0].args.indexOf('--gpu-load') + 1], 'full');
  assert.equal(Number(children[0].args[children[0].args.indexOf('--threads') + 1]), Math.min(2, require('node:os').availableParallelism()));
  runner.enqueue('dos');
  runner.setProfile('performance');
  runner.setGpuLoad('quiet');
  const first = runner.current.closed;
  children[0].emit('error', new Error('fixture'));
  children[0].emit('close', 1);
  await first;
  assert.equal(children[1].args[children[1].args.indexOf('--gpu-load') + 1], 'quiet');
  assert.equal(Number(children[1].args[children[1].args.indexOf('--threads') + 1]), require('node:os').availableParallelism());
  const second = runner.current.closed;
  children[1].emit('error', new Error('fixture'));
  children[1].emit('close', 1);
  await second;
});

test('la detección de repeticiones solo se activa al pedirla para esa canción',async()=>{
  const {runner,children}=fixture(undefined,[{id:'guia',title:'guia',repeatedNotes:true}]);
  runner.enqueue('guia');
  assert.ok(children[0].args.includes('--repeated-notes'));
  const control=fixture();
  control.runner.enqueue('base');
  assert.ok(!control.children[0].args.includes('--repeated-notes'));
  for(const [job,child] of [[runner.current,children[0]],[control.runner.current,control.children[0]]]){
    child.emit('error', new Error('fixture'));
    child.emit('close',1);
    await job.closed;
  }
});
