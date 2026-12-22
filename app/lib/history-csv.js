'use strict';

// Lista explícita de columnas. Datos anteriores a la medición quedan vacíos.
const columns = {
  fecha_utc:'date', cancion:'title', modo:'mode', parcial:'partial', exigencia:'level',
  velocidad:'speed', semitonos:'transpose', octava_libre:'octaveFree', mezcla:'mix',
  latencia_ms:'latencyMs', detector:'detector', notas_evaluadas:'notes',
  notas_acertadas:'hits', acierto_pct:'hitPct', cobertura_0_1:'coverage', puntos:'score', voz:'voiceRole',
};
function cell(value) {
  if (value == null) return '';
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  let s = String(value).replace(/[\r\n\t]/g,' ');
  if (/^\s*[=+@-]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g,'""') + '"';
}
module.exports = rows => '\uFEFF' + [Object.keys(columns).join(','),
  ...rows.map(r => Object.values(columns).map(k => cell(r[k])).join(','))
].join('\r\n') + '\r\n';
