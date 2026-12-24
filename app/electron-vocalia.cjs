// Desde app, tras compilar el motor y preparar modelos locales:
// electron-builder --config electron-vocalia.cjs --win nsis --publish never
const path = require('node:path');
const { build } = require('./package.json');
const version = '1.2.2';
const productName = 'Solfy y Vocalia';
const enginePath = process.env.SOLFY_FROZEN_ENGINE || build.extraResources[0].from;
module.exports = {
  ...build,
  appId: 'io.github.juansepasca17.solfy.vocalia-preview',
  productName,
  artifactName: 'Solfy-y-Vocalia-' + version + '.exe',
  directories: { ...build.directories, output: 'dist/windows-122' },
  files: [...build.files, 'scripts/smoke.js'],
  extraResources: [{ ...build.extraResources[0], from: enginePath }, ...build.extraResources.slice(1)],
  nsis: { ...build.nsis, shortcutName: productName, createStartMenuShortcut: false, uninstallDisplayName: productName },
  extraMetadata: { localPreview: true, productName, name: 'solfy-vocalia-preview', version },
  electronDist: path.join(__dirname, 'node_modules', 'electron', 'dist'),
};
