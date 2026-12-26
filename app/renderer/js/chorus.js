// Ventana Hann de 128 ms a 8 kHz. FFT radix 2 sin dependencias externas.
const N=1024, hann=Float64Array.from({length:N},(_,i)=>0.5-0.5*Math.cos(2*Math.PI*i/N));
const rev=Array.from({length:N},(_,i)=>parseInt(i.toString(2).padStart(10,'0').split('').reverse().join(''),2));
export function layered(samples,offset=0,feature=null,pairs=null) {
  const x=new Float64Array(N),y=new Float64Array(N);
  for(let i=0;i<N;i++) x[rev[i]]=samples[offset+i]*hann[i];
  for(let size=2;size<=N;size*=2) {
    for(let j=0;j<size/2;j++){
      const c=Math.cos(2*Math.PI*j/size),s=-Math.sin(2*Math.PI*j/size);
      for(let p=j;p<N;p+=size){
        const q=p+size/2,u=c*x[q]-s*y[q],v=s*x[q]+c*y[q];
        x[q]=x[p]-u;y[q]=y[p]-v;x[p]+=u;y[p]+=v;
      }
    }
  }
  let max=0;
  for(let k=8;k<=400;k++){x[k]=Math.hypot(x[k],y[k]);max=Math.max(max,x[k]);}
  if(max<0.6) return false;
  if(feature){
    let mean=0,norm=0;
    for(let j=0;j<60;j++){
      const k=12+j*5;
      feature[j]=Math.log1p(2*Math.max(x[k],x[k+1],x[k+2],x[k+3],x[k+4]));
      mean+=feature[j]/60;
    }
    for(let j=0;j<60;j++){feature[j]-=mean;norm+=feature[j]**2;}
    norm=Math.max(2,Math.sqrt(norm));
    for(let j=0;j<60;j++)feature[j]/=norm;
  }
  const peaks=[];
  for(let k=12;k<399;k++) {
    if(x[k]<max*0.09 || x[k]<=x[k-1] || x[k]<x[k+1]) continue;
    const bin=k+0.5*(x[k-1]-x[k+1])/(x[k-1]+x[k+1]-2*x[k]);
    peaks.push({bin,v:x[k]});
  }
  const candidates=[];
  for(const base of peaks){
    if(base.bin>72) break;
    const series=peaks.filter(p=>{
      const h=Math.round(p.bin/base.bin);
      return h>=1 && h<=8 && Math.abs(p.bin-h*base.bin)<Math.max(1.35,p.bin*0.012);
    });
    if(series.length>=3) candidates.push({f:base.bin,series});
  }
  for(const a of candidates) for(const b of candidates){
    const ratio=b.f/a.f;
    if(ratio<1.10 || ratio>1.89) continue;
    const independent=(one,other)=>one.series.filter(p=>Math.abs(p.bin-Math.round(p.bin/other.f)*other.f)>Math.max(2.5,p.bin*0.022));
    const left=independent(a,b),right=independent(b,a);
    if([left,right].every(ps=>ps.length>=2 && ps.some(p=>p.v>=max*0.24))){
      if(!pairs) return true;
      const strength=ps=>ps.reduce((sum,p)=>sum+p.v/max,0);
      pairs.push({bins:[a.f,b.f],weight:Math.min(strength(left),strength(right))});
    }
  }
  return !!pairs?.length;
}

// Dos series armónicas simultáneas. El apoyo temporal no identifica personas.
export function simultaneous(samples,start,end,offsetCents=0){
  const first=Math.ceil(start*8000), last=Math.min(samples.length,Math.floor(end*8000))-N;
  if(first<0 || last-first<480) return null;
  const frames=Math.min(40,1+Math.floor((last-first)/240));
  const counts=new Map();
  for(let i=0;i<frames;i++){
    const pairs=[];
    layered(samples,first+Math.round((last-first)*i/(frames-1)),null,pairs);
    if(!pairs.length) continue;
    const best=pairs.reduce((a,b)=>a.weight>b.weight?a:b);
    const pitches=best.bins.map(bin=>Math.round(69+12*Math.log2(bin*8000/N/440)-offsetCents/100));
    const key=pitches.join(',');
    const result=counts.get(key)||{pitches,hits:0,frames};
    result.hits++;
    counts.set(key,result);
  }
  const best=[...counts.values()].sort((a,b)=>b.hits-a.hits)[0];
  return best && best.hits>=3 && best.hits/frames>=0.45 ? best : null;
}

// Huella de 60 bandas cada 50 ms. Buscar la misma respuesta en distintos
// lugares exige cambios de sonido parecidos y armonías en varias ventanas.
export function chorusHints(samples) {
  const n=Math.max(0,Math.floor((samples.length-N)/400)+1);
  const v=[],layers=new Int32Array(n+1);
  for(let i=0;i<n;i++){
    const f=new Float32Array(60);
    layers[i+1]=layers[i]+Number(layered(samples,i*400,f));
    v.push(f);
  }
  function dot(i,j) {
    const a=v[i],b=v[j];
    let d=0;
    for(let k=0;k<60;k++) d+=a[k]*b[k];
    return d;
  }
  const width=44, matches=[];
  const supported=i=>layers[i+width]-layers[i]>=11;
  for(let i=0;i+width<n;i+=16){
    if(!supported(i)) continue;
    const peaks=[];
    for(let j=0;j+width<n;j++){
      if(!supported(j)) continue;
      let rough=0;
      for(let k=2;k<width;k+=6) rough+=dot(i+k,j+k);
      if(rough<3.7) continue;
      let sum=0;
      for(let k=0;k<width;k++) sum+=dot(i+k,j+k);
      if(sum<width*0.64) continue;
      const prev=peaks.at(-1);
      if(prev && j-prev.j<width+10){
        if(sum>prev.sum){prev.j=j;prev.sum=sum;}
      }else peaks.push({j,sum});
    }
    if(peaks.length<3) continue;
    // Descartar notas sostenidas casi constantes y segmentos sin contraste.
    let self=0;
    for(let k=0;k<width-9;k++)self+=dot(i+k,i+k+9);
    if(self>0.64*(width-9)) continue;
    let a=0,b=width;
    function consensus(k){
      if(i+k<0 || i+k+3>=n)return false;
      let count=0;
      for(const {j} of peaks){
        if(j+k<0 || j+k+3>=n)continue;
        if(dot(i+k,j+k)+dot(i+k+1,j+k+1)+dot(i+k+2,j+k+2)>1.72)count++;
      }
      return count>=Math.max(3,peaks.length*0.6);
    }
    while(a<width-3 && !consensus(a))a++;
    while(b>a+3 && !consensus(b-3))b--;
    if(b-a<26)continue;
    for(const sign of [-1,1]){
      let misses=0;
      for(let step=0;step<60;step+=3){
        const k=sign<0?-step-3:width+step;
        if((sign<0 && a>4) || (sign>0 && b<width-4))break;
        if(consensus(k)){
          if(sign<0)a=k;else b=k+3;
          misses=0;
        }else if(++misses>=2) break;
      }
    }
    for(const {j} of peaks)matches.push({a:Math.max(0,j+a)/20,b:Math.min(n,j+b+1)/20});
  }
  const merged=[];
  for(const span of matches.sort((a,b)=>a.a-b.a)){
    const last=merged.at(-1);
    if(last && last.b+0.35>=span.a)last.b=Math.max(last.b,span.b);
    else merged.push(span);
  }
  return merged.filter(s=>s.b-s.a>=2.5 && s.b-s.a<24);
}
