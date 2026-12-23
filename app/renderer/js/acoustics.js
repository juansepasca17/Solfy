// Medidas descriptivas sobre notas sostenidas. Nunca estima una técnica anatómica.
function quantile(values,p) {
  const sorted=values.slice().sort((a,b)=>a-b);
  return sorted[Math.round((sorted.length-1)*p)];
}

export function acousticReport(frames) {
  const valid=frames.filter(f=>Number.isFinite(f.midi));
  if (valid.length<30) return null;
  const center=quantile(valid.map(f=>f.midi),0.5);
  const db=valid.filter(f=>Number.isFinite(f.rms)&&f.rms>0).map(f=>20*Math.log10(f.rms));
  const report={rangeDb:db.length>=30?quantile(db,.9)-quantile(db,.1):null, oscillation:null};
  // Descartar fragmentos, cambios de nota grandes y variación imperceptible.
  const cents=valid.map(f=>100*(f.midi-center));
  const width=quantile(cents,.95)-quantile(cents,.05);
  if(width<25 || width>220 || valid.some((f,i)=>i && f.t-valid[i-1].t>0.055)) return report;
  const duration=valid.at(-1).t-valid[0].t;
  if(duration<1.5) return report;
  const mean=cents.reduce((a,b)=>a+b,0)/cents.length;
  const energy=cents.reduce((a,b)=>a+(b-mean)**2,0);
  let best=0,hz;
  for(let i=30;i<=90;i++){
    const freq=i/10;
    let x=0,y=0;
    for(let j=0;j<valid.length;j++) {
      const a=2*Math.PI*valid[j].t*freq;
      x+=(cents[j]-mean)*Math.cos(a);
      y+=(cents[j]-mean)*Math.sin(a);
    }
    const fraction=2*(x*x+y*y)/(energy*cents.length);
    if(fraction>best){best=fraction;hz=freq;}
  }
  if(best>=0.65) report.oscillation={hz,width};
  return report;
}

export function harmonicPeaks(spectrum, binHz, fundamentalHz) {
  if (!Number.isFinite(fundamentalHz) || fundamentalHz <= 0 || binHz <= 0) return [];
  const peaks = [];
  for (let number = 1; number <= 6; number++) {
    const expected = fundamentalHz * number;
    if (expected >= spectrum.length * binHz) break;
    const center = Math.round(expected / binHz);
    const radius = Math.max(1, Math.ceil(expected * 0.018 / binHz));
    const start = Math.max(1, center - radius);
    const end = Math.min(spectrum.length - 1, center + radius);
    let peak = start;
    for (let bin = start + 1; bin <= end; bin++) if (spectrum[bin] > spectrum[peak]) peak = bin;
    if (Number.isFinite(spectrum[peak])) peaks.push({ number, hz: peak * binHz, db: spectrum[peak] });
  }
  if (!peaks.length) return [];
  const reference = Math.max(...peaks.map(peak => peak.db));
  return peaks.filter(peak => reference - peak.db <= 45)
    .map(peak => ({ number: peak.number, hz: Math.round(peak.hz), relativeDb: Math.round(peak.db - reference) }));
}
