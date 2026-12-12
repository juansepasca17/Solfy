'use strict';
// Copia a renderer/vendor/ las librerías que usa la interfaz, para servirlas localmente (sin CDN).
// Se versionan en el repo para que la app de Android use exactamente los mismos archivos.

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'renderer', 'vendor');
const copies = [
  ['node_modules/opensheetmusicdisplay/build/opensheetmusicdisplay.min.js', 'osmd/opensheetmusicdisplay.min.js'],
  ['node_modules/opensheetmusicdisplay/LICENSE', 'osmd/LICENSE'],
  ['node_modules/signalsmith-stretch/SignalsmithStretch.mjs', 'signalsmith/SignalsmithStretch.mjs'],
  ['node_modules/signalsmith-stretch/README.md', 'signalsmith/README.md'],
];

for (const [from, to] of copies) {
  const dest = path.join(out, to);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(path.join(root, from), dest);
  console.log('ok', to);
}
