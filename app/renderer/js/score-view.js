// Vista de partitura: dibuja el MusicXML de partitura.js con OpenSheetMusicDisplay (BSD-3, local)
// y mueve su cursor con el reloj del reproductor. Clic en la partitura = saltar a ese punto.

import { buildMusicXML, timeToUnit, unitToTime, UNITS_PER_MEASURE } from './partitura.js';

const UNITS_PER_WHOLE = UNITS_PER_MEASURE; // en 4/4, una redonda = un compás = 16 semicorcheas

export class ScoreView {
  /** container: div con scroll; onSeek(tiempo en s) al hacer clic sobre una nota o compás. */
  constructor(container, onSeek) {
    this.el = container;
    this.onSeek = onSeek;
    this.osmd = null;
    this.grid = null;
    this.key = null;
    this.ready = false;
    this._sig = '';
    this._unit = -1;
    this._rendering = null;
    this.el.addEventListener('click', (e) => this._click(e));
  }

  get available() {
    return !!(window.opensheetmusicdisplay && window.opensheetmusicdisplay.OpenSheetMusicDisplay);
  }

  _ensure(colors) {
    if (this.osmd) return;
    const { OpenSheetMusicDisplay } = window.opensheetmusicdisplay;
    this.osmd = new OpenSheetMusicDisplay(this.el, {
      backend: 'svg',
      autoResize: true,
      drawTitle: false,
      drawSubtitle: false,
      drawComposer: false,
      drawPartNames: false,
      drawingParameters: 'compacttight',
      followCursor: true,
      defaultColorMusic: colors.text,
      cursorsOptions: [{ type: 0, color: colors.cursor, alpha: 0.45, follow: true }],
    });
  }

  /**
   * Genera y dibuja la partitura. Solo vuelve a dibujar si algo cambió (notas, tono, letra, notación, tema).
   * params: los de buildMusicXML + { colors: { text, cursor } }
   */
  async render(params) {
    if (!this.available) throw new Error('No se pudo cargar el motor de partituras');
    const sig = JSON.stringify([params.notes.length, params.notes[0], params.notes[params.notes.length - 1], params.transpose, params.solfege, params.notation, params.colors, params.version, params.lyrics ? params.lyrics.join('|').length : 0]);
    if (sig === this._sig && this.ready) return;
    this._sig = sig;
    this.ready = false;
    const { xml, grid, key } = buildMusicXML(params);
    this.grid = grid;
    this.key = key;
    this.xml = xml;
    this._ensure(params.colors);
    this.osmd.setOptions({ defaultColorMusic: params.colors.text });
    const job = (async () => {
      await this.osmd.load(xml);
      this.osmd.render();
      this.osmd.cursor.show();
      this._unit = -1;
      this.ready = true;
    })();
    this._rendering = job;
    try {
      await job;
    } catch (e) {
      // una carga reemplazada por otra más nueva se rechaza: no es un error real
      if (this._rendering === job) throw e;
    }
  }

  /** Lleva el cursor a la nota que suena en `time`. */
  setTime(time) {
    if (!this.ready || !this.grid) return;
    const unit = timeToUnit(this.grid, time);
    if (unit === this._unit) return;
    const cursor = this.osmd.cursor;
    const at = () => cursor.Iterator.currentTimeStamp.RealValue * UNITS_PER_WHOLE;
    if (unit < this._unit || this._unit < 0) cursor.reset();
    // avanzar hasta la última entrada que empieza en o antes de `unit`
    let guard = 0;
    while (!cursor.Iterator.EndReached && guard++ < 20000) {
      cursor.next();
      if (cursor.Iterator.EndReached || at() > unit + 1e-6) {
        cursor.previous();
        break;
      }
    }
    this._unit = unit;
  }

  _click(e) {
    if (!this.ready) return;
    try {
      const { PointF2D } = window.opensheetmusicdisplay;
      const sheet = this.osmd.GraphicSheet;
      const svgPoint = sheet.domToSvg(new PointF2D(e.clientX, e.clientY));
      const osmdPoint = sheet.svgToOsmd(svgPoint);
      const entry = sheet.GetNearestStaffEntry(osmdPoint);
      if (!entry) return;
      const unit = entry.getAbsoluteTimestamp().RealValue * UNITS_PER_WHOLE;
      this.onSeek(unitToTime(this.grid, unit));
    } catch {
      /* clic fuera de la partitura */
    }
  }

  /** "Re mayor", "La menor"… para mostrar al usuario. */
  keyName(notation) {
    if (!this.key) return '';
    const latin = ['Do', 'Re♭', 'Re', 'Mi♭', 'Mi', 'Fa', 'Fa♯', 'Sol', 'La♭', 'La', 'Si♭', 'Si'];
    const english = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
    const names = notation === 'english' ? english : latin;
    return `${names[this.key.tonic]} ${this.key.mode === 'major' ? 'mayor' : 'menor'}`;
  }
}
