'use strict';
// Lanza el motor de Python (sin shell), lee su progreso JSON y procesa una canción a la vez.

const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const WATCHDOG_MS = 10 * 60 * 1000; // sin eventos durante 10 min = colgado
const EXIT_GRACE_MS = 15000; // tras "done", tiempo para que el proceso cierre solo
const { app } = require('electron');

function engineCommand() {
  if (app.isPackaged) {
    const dir = path.join(process.resourcesPath, 'engine');
    return { cmd: path.join(dir, 'solfy-engine.exe'), pre: [], cwd: dir, models: path.join(dir, 'models') };
  }
  const repo = path.resolve(__dirname, '..', '..');
  const engineDir = path.join(repo, 'engine');
  const py = path.join(engineDir, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  return { cmd: py, pre: ['-m', 'solfy_engine'], cwd: engineDir, models: path.join(repo, 'models') };
}

// Solo las variables necesarias: nada del entorno del usuario se pasa al motor.
function engineEnv(models) {
  const keep = ['SystemRoot', 'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP', 'NUMBER_OF_PROCESSORS', 'PROCESSOR_ARCHITECTURE', 'PATH', 'Path'];
  const env = {};
  for (const k of keep) if (process.env[k]) env[k] = process.env[k];
  Object.assign(env, { SOLFY_MODELS: models, PYTHONIOENCODING: 'utf-8', PYTHONUNBUFFERED: '1', HF_HUB_OFFLINE: '1' });
  return env;
}

function killTree(child) {
  if (!child?.pid || child.exitCode !== null || child.signalCode) return;
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
  } else {
    child.kill('SIGKILL');
  }
}

class EngineRunner {
  constructor(library, notify) {
    this.library = library;
    this.notify = notify; // (event) => void
    this.queue = [];
    this.current = null;
    this.device = 'auto'; // 'auto' | 'cpu' | 'gpu' (Ajustes → Procesamiento de canciones)
    this.profile = 'medium';
    this.gpuLoad = 'medium';
    this.paused = false;
    this.stopping = false;
    this.queueClock = 0;
    this.hardwareGpu = null; // true/false cuando main.js consulta a Electron
  }

  setDevice(device) {
    if (!['auto', 'cpu', 'gpu'].includes(device)) throw new Error('Dispositivo inválido');
    this.device = device;
  }

  setProfile(profile) {
    if (!['economy', 'medium', 'balanced', 'performance'].includes(profile)) throw new Error('Perfil de CPU inválido');
    this.profile = profile;
  }

  setGpuLoad(load) {
    if (!['quiet', 'medium', 'full'].includes(load)) throw new Error('Intensidad de GPU inválida');
    this.gpuLoad = load;
  }

  setPaused(paused) {
    this.paused = !!paused;
    this._next();
  }

  restore() {
    this.queue = this.library.list().filter(song => song.status === 'queued' || song.status === 'processing')
      .sort((a, b) => String(a.queuedAt || a.created).localeCompare(String(b.queuedAt || b.created)))
      .map(song => song.id);
    for (const id of this.queue) this.library.update(id, { status: 'queued', progress: 0, error: null });
    const last = this.queue.length ? this.library.song(this.queue.at(-1)) : null;
    this.queueClock = Date.parse(last?.queuedAt || last?.created) || 0;
  }

  prioritize(id) {
    const index = this.queue.indexOf(id);
    if (index <= 0) return;
    const first = this.library.song(this.queue[0]);
    const timestamp = Date.parse(first?.queuedAt || first?.created) || Date.now();
    this.library.update(id, { queuedAt: new Date(timestamp - 1).toISOString() });
    this.queue.splice(index, 1);
    this.queue.unshift(id);
  }

  setQueuedDevice(id, device) {
    if (!['default', 'cpu', 'gpu'].includes(device)) throw new Error('Dispositivo inválido');
    if (!this.queue.includes(id)) throw new Error('El trabajo ya salió de la cola');
    this.library.update(id, { queuedDevice: device });
  }

  /** ¿Hay GPU DirectML y modelos ONNX? Pregunta al motor una sola vez. */
  devices() {
    if (!this._devices) {
      this._devices = new Promise((resolve) => {
        const { cmd, pre, cwd, models } = engineCommand();
        if (!fs.existsSync(cmd)) return resolve({ dml: false, models: false });
        const child = spawn(cmd, [...pre, 'devices', '--models', models], { cwd, env: engineEnv(models), shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
        let out = '';
        child.stdout.setEncoding('utf8');
        child.stdout.on('data', (d) => (out += d));
        const timer = setTimeout(() => killTree(child), 60000);
        child.on('close', () => {
          clearTimeout(timer);
          const line = out.split('\n').find((l) => l.includes('"devices"'));
          try {
            const ev = JSON.parse(line);
            resolve({ dml: !!ev.dml, models: !!ev.models });
          } catch {
            resolve({ dml: false, models: false });
          }
        });
        child.on('error', () => resolve({ dml: false, models: false }));
      });
    }
    return this._devices;
  }

  enqueue(id) {
    if (this.queue.includes(id) || this.current?.id === id) return;
    this.queueClock = Math.max(Date.now(), this.queueClock + 1);
    this.queue.push(id);
    this.library.update(id, { status: 'queued', error: null, queuedAt: new Date(this.queueClock).toISOString() });
    this.notify({ id, status: 'queued' });
    this._next();
  }

  cancel(id) {
    const wasQueued = this.queue.includes(id);
    this.queue = this.queue.filter((q) => q !== id);
    if (this.current && this.current.id === id) {
      this.current.cancelled = true;
      killTree(this.current.child);
    } else if (wasQueued) {
      this.library.update(id, { status: 'error', error: 'Cancelado' });
      this.notify({ id, status: 'error', error: 'Cancelado' });
    }
  }

  /** Cancela y espera a que el proceso termine (para poder borrar sus archivos). */
  async cancelAndWait(id) {
    const job = this.current && this.current.id === id ? this.current : null;
    this.cancel(id);
    if (job) await job.closed;
  }

  shutdown() {
    this.paused = true;
    this.stopping = true;
    this.queue = [];
    if (this.current) killTree(this.current.child);
  }

  _next() {
    if (this.paused || this.current || !this.queue.length) return;
    const id = this.queue.shift();
    const song = this.library.song(id);
    if (!song) return this._next();
    const dir = this.library.dir(id);
    const { cmd, pre, cwd, models } = engineCommand();
    if (!fs.existsSync(cmd)) {
      const error = 'No se encontró el motor de audio. Reinstala Solfy.';
      this.library.update(id, { status: 'error', error });
      this.notify({ id, status: 'error', error });
      return this._next();
    }
    // Sin GPU física (solo el renderizador por software de Windows), "Automático" = CPU.
    const requested = ['cpu', 'gpu'].includes(song.queuedDevice) ? song.queuedDevice : this.device;
    const device = requested === 'auto' && this.hardwareGpu === false ? 'cpu' : requested;
    const args = [...pre, 'process', '--input', this.library.sourceFile(id), '--out', dir, '--title', song.title, '--device', device];
    const available = os.availableParallelism();
    const threads = {
      economy: Math.min(2, available),
      medium: Math.max(1, Math.floor(available / 2)),
      performance: available,
    }[this.profile];
    if (threads) args.push('--threads', String(threads));
    if (device !== 'cpu') args.push('--gpu-load', this.gpuLoad);
    if (song.repeatedNotes===true) args.push('--repeated-notes');
    if (song.lyricsRequested) args.push('--lyrics');

    const child = spawn(cmd, args, { cwd, env: engineEnv(models), shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    // Prioridad baja: el motor usa mucho CPU durante minutos y la ventana debe seguir respondiendo.
    try {
      os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL);
    } catch {
      /* si no se puede, sigue con prioridad normal */
    }
    const job = { id, child, cancelled: false, error: null, done: false, finished: false, stderr: '', started: Date.now(), lastEvent: Date.now() };
    let settle;
    job.closed = new Promise((resolve) => { settle = resolve; });
    this.current = job;
    this.library.update(id, { status: 'processing', error: null, progress: 0 });
    this.notify({ id, status: 'processing', stage: 'starting', pct: 0, elapsed: 0 });

    // Sin eventos durante mucho tiempo = motor colgado.
    job.watchdog = setInterval(() => {
      if (Date.now() - job.lastEvent > WATCHDOG_MS) {
        job.error = 'El motor dejó de responder. Revisa engine.log en la carpeta de la canción.';
        killTree(child);
      }
    }, 30000);

    let buf = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      buf += chunk;
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line.startsWith('{')) continue;
        let ev;
        try {
          ev = JSON.parse(line);
        } catch {
          continue;
        }
        job.lastEvent = Date.now();
        if (ev.type === 'progress') {
          this.notify({ id, status: 'processing', stage: ev.stage, pct: ev.pct, elapsed: (Date.now() - job.started) / 1000 });
        } else if (ev.type === 'notice') {
          this.notify({ id, status: 'processing', notice: String(ev.message || '') });
        } else if (ev.type === 'error') {
          job.error = String(ev.message || 'Error desconocido');
        } else if (ev.type === 'done' && !job.done) {
          job.done = true;
          job.exitTimer = setTimeout(() => killTree(child), EXIT_GRACE_MS);
        }
      }
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (d) => {
      job.stderr = (job.stderr + d).slice(-4000);
    });
    child.on('error', (e) => {
      job.error = `No se pudo iniciar el motor: ${e.message}`;
    });
    child.once('close', async (code) => {
      clearTimeout(job.exitTimer);
      try {
        await this._complete(job, dir, code);
      } finally {
        if (this.current === job) this.current = null;
        settle();
        this._next();
      }
    });
  }

  async _complete(job, dir, code = 0) {
    if (job.finished) return;
    job.finished = true;
    clearInterval(job.watchdog);
    const { id } = job;
    if (this.stopping) return; // Restore the queued/processing state at the next startup.
    try {
      if (job.cancelled) {
        this.library.update(id, { status: 'error', error: 'Cancelado' });
        this.notify({ id, status: 'error', error: 'Cancelado' });
      } else if (job.done) {
        const meta = JSON.parse(await fs.promises.readFile(path.join(dir, 'meta.json'), 'utf8'));
        let warning = null;
        if(this.library.song(id)?.referenceLyrics) {
          try {
            warning=await this.library.alignReference(id,meta.duration);
            meta.lyrics=!!this.library.song(id)?.hasLyrics || meta.lyrics;
          } catch {
            warning='No se pudo sincronizar. Recupera el borrador en Pegar letra.';
          }
        }
        try {
          await this.library.writeMidis(id);
        } catch (e) {
          warning = `No se pudo crear el MIDI: ${e.message}`;
          console.error('[solfy]', warning);
        }
        const seconds = Math.round((Date.now() - job.started) / 1000);
        const device = meta.device || null; // {separation, pitch, gpu_error}
        if (job.cancelled) {
          this.library.update(id, { status: 'error', error: 'Cancelado' });
          this.notify({ id, status: 'error', error: 'Cancelado' });
        } else {
          this.library.update(id, { status: 'ready', duration: meta.duration, hasLyrics: !!meta.lyrics, progress: 1, processSeconds: seconds, warning, device });
          this.notify({ id, status: 'ready', warning });
        }
      } else {
        const error = job.error || `El motor terminó con código ${code}`;
        if (!job.error) console.error('[solfy] engine stderr:', job.stderr);
        this.library.update(id, { status: 'error', error });
        this.notify({ id, status: 'error', error });
      }
    } catch (e) {
      const error = String(e.message || e);
      this.library.update(id, { status: 'error', error });
      this.notify({ id, status: 'error', error });
    }
  }
}

module.exports = { EngineRunner };
