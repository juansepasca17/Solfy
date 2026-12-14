'use strict';
// "Mis tomas": grabaciones del usuario guardadas a pedido dentro de la carpeta de cada canción
// (<biblioteca>/<id>/tomas/toma-<ms>.<ext>). Nunca entran en un paquete .solfy ni en el respaldo.

const fs = require('fs');
const path = require('path');

const TYPES = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a' };
const MIME = { webm: 'audio/webm', ogg: 'audio/ogg', m4a: 'audio/mp4' };
const FILE_RE = /^toma-(\d{13})\.(webm|ogg|m4a)$/;
const MAX_BYTES = 60 * 2 ** 20;

class Takes {
  constructor(library) {
    this.library = library;
  }

  _dir(id) {
    return path.join(this.library.dir(id), 'tomas');
  }

  _file(id, file) {
    if (typeof file !== 'string' || !FILE_RE.test(file)) throw new Error('Toma inválida');
    return path.join(this._dir(id), file);
  }

  /** Guarda la toma y devuelve su nombre de archivo. */
  async save(id, mime, buf) {
    const ext = TYPES[String(mime).split(';')[0]];
    if (!ext || !Buffer.isBuffer(buf) || buf.length < 100 || buf.length > MAX_BYTES) throw new Error('Toma inválida');
    if (!this.library.song(id)) throw new Error('Canción no encontrada');
    await fs.promises.mkdir(this._dir(id), { recursive: true });
    let ms = Date.now();
    while (fs.existsSync(path.join(this._dir(id), `toma-${ms}.${ext}`))) ms++;
    const file = `toma-${ms}.${ext}`;
    await fs.promises.writeFile(path.join(this._dir(id), file), buf);
    return file;
  }

  /** Todas las tomas, de la más nueva a la más vieja: { songId, title, file, date, bytes }. */
  list() {
    const out = [];
    for (const s of this.library.list()) {
      let files = [];
      try {
        files = fs.readdirSync(this._dir(s.id));
      } catch {
        continue;
      }
      for (const file of files) {
        const m = FILE_RE.exec(file);
        if (!m) continue;
        const bytes = fs.statSync(path.join(this._dir(s.id), file)).size;
        out.push({ songId: s.id, title: s.title, file, date: new Date(Number(m[1])).toISOString(), bytes });
      }
    }
    return out.sort((a, b) => (a.date < b.date ? 1 : -1));
  }

  async read(id, file) {
    const buf = await fs.promises.readFile(this._file(id, file));
    return { mime: MIME[FILE_RE.exec(file)[2]], b64: buf.toString('base64') };
  }

  async remove(id, file) {
    await fs.promises.rm(this._file(id, file), { force: true });
    return true;
  }

  path(id, file) {
    return this._file(id, file);
  }
}

module.exports = { Takes, FILE_RE };
