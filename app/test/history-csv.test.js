const test = require('node:test');
const assert = require('node:assert/strict');
const csv = require('../lib/history-csv');
test('exporta columnas de canto sin fórmulas, rutas ni datos extra', () => {
  const text = csv([{title:' =1,"sol"\nLuna', transpose:-3, notes:8,hits:6,hitPct:75,raw:'privado'}]);
  assert.ok(text.includes('"\' =1,""sol"" Luna"'));
  assert.ok(text.includes(',-3,'));
  assert.ok(text.includes(',8,6,75,'));
  assert.ok(!text.includes('privado'));
  assert.equal(text.split('\r\n').length,3);
});

test('la selección de voz acompaña al puntaje',()=>{
  const text=csv([{voiceRole:'lead'},{voiceRole:'chorus'}]);
  assert.match(text,/puntos,voz/);
  assert.match(text,/"lead"/);
  assert.match(text,/"chorus"/);
});
