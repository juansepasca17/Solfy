'use strict';

// Lista explícita de columnas. Datos anteriores a la medición quedan vacíos.
const columns = {
  fecha_utc:'date', cancion:'title', modo:'mode', parcial:'partial', exigencia:'level',
  velocidad:'speed', semitonos:'transpose', octava_libre:'octaveFree', mezcla:'mix',
  latencia_ms:'latencyMs', detector:'detector', notas_evaluadas:'notes',
  notas_acertadas:'hits', acierto_pct:'hitPct', cobertura_0_1:'coverage', puntos:'score', voz:'voiceRole',
};
const reportColumns = {
  voz_clara_pct:'voicedPct', lecturas_afinadas_pct:'inTunePct', centro_cents:'centerCents',
  desviacion_cents:'errorCents', variacion_tonal_cents:'stabilityCents', entrada_ms:'entryMs',
  entradas_medidas:'entryCount', nivel_relativo_db:'dynamicsDb', oscilacion_hz:'vibratoHz',
  oscilacion_cents:'vibratoCents', oscilacion_segundo:'vibratoAt',
};
function cell(value) {
  if (value == null) return '';
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  let s = String(value).replace(/[\r\n\t]/g,' ');
  if (/^\s*[=+@-]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g,'""') + '"';
}
module.exports = rows => '\uFEFF' + [[...Object.keys(columns), ...Object.keys(reportColumns)].join(','),
  ...rows.map(r => [...Object.values(columns).map(k => cell(r[k])),
    ...Object.values(reportColumns).map(k => cell(r.report?.[k]))].join(','))
].join('\r\n') + '\r\n';
