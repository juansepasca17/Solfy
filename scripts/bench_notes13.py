"""Reproduce 1.2.2 on CSD. Only aggregate measurements leave eval/cache."""
from pathlib import Path
import argparse
import sys
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'engine'))
from solfy_engine.notes import segment, rearticulate, refine_attacks
from solfy_engine.tuning import estimate_offset_cents

def extract(source, output, windows, cpu):
    import soundfile as sf
    import torch
    import torchcrepe
    from bench_pitch_batches import centered_viterbi, infer_cpu
    from solfy_engine.pitch import FMIN, FMAX, pitch_windows, to_mono_16k, frame_rms_db, voiced_midi
    torch.set_num_threads(3)
    infer = infer_cpu
    if not cpu:
        from solfy_engine.backends.onnx_dml import make_session
        session = make_session(ROOT/'models/onnx/crepe_full.onnx')
        def infer(x):
            return torch.from_numpy(session.run(None, {'frames':x.numpy()})[0])
    output.mkdir(parents=True,exist_ok=True)
    for start,stop in windows:
        for f in sorted(source.glob('*.wav')):
            dest = output/f'{start}-{stop}-{f.stem}.npz'
            if dest.exists(): continue
            ref=np.loadtxt(f.with_suffix('.csv'), delimiter=',', skiprows=1,usecols=(0,1,2),ndmin=2)
            ref=ref[(ref[:,0]>=start)&(ref[:,0]<stop)].copy()
            ref[:,:2]-=start
            ref[:,1]=np.minimum(ref[:,1],stop-start)
            with sf.SoundFile(f) as stream:
                rate=stream.samplerate
                stream.seek(start*rate)
                audio=to_mono_16k(stream.read((stop-start)*rate,dtype='float32',always_2d=True).T,rate)
            parts=[]
            for chunk,keep,_ in pitch_windows(audio):
                decoded=[]
                for x in torchcrepe.core.preprocess(torch.from_numpy(chunk)[None],16000,160,512,'cpu',True):
                    logits=infer(x).T.unsqueeze(0)
                    pair=torchcrepe.core.postprocess(logits,FMIN,FMAX,centered_viterbi,return_periodicity=True)
                    decoded.append(torch.stack(pair)[:,0].numpy())
                parts.append(np.concatenate(decoded,axis=1)[:,keep])
            freq,conf=np.concatenate(parts,axis=1)
            db=frame_rms_db(audio,len(freq))
            midi=voiced_midi(freq,conf,db)
            np.savez(dest,ref=ref,midi=midi,db=db,conf=conf,freq=freq)
            print(dest.name,len(ref),flush=True)

def measure(ref, ns):
    from mir_eval.transcription import match_notes
    est=np.array([(n.start,n.end) for n in ns]).reshape(-1,2)
    pitches=np.array([n.pitch for n in ns])
    pairs=match_notes(ref[:,:2],440*np.exp2((ref[:,2]-69)/12),
                      est,440*np.exp2((pitches-69)/12),
                      onset_tolerance=.05,pitch_tolerance=50,offset_ratio=None)
    hit=len(pairs)
    repeat=np.flatnonzero(np.diff(ref[:,2])==0)+1
    return np.array([len(ref),len(ns),hit,100*hit/max(1,len(ns)),100*hit/max(1,len(ref)),
                     200*hit/max(1,len(ns)+len(ref)),len(repeat),sum(i in repeat for i,j in pairs)])

def transcribe_windows(cache, source):
    """Whisper works on the audio alone. Never pass reference annotations to inference."""
    import soundfile as sf
    from solfy_engine.lyrics import transcribe
    from solfy_engine.pitch import to_mono_16k
    for file in sorted(cache.glob('*.npz')):
        a, b, name = file.stem.split('-', 2)
        out = file.with_suffix('.npy')
        if out.exists():
            continue
        duration = int(b) - int(a)
        with sf.SoundFile(source/(name+'.wav')) as stream:
            stream.seek(int(a)*stream.samplerate)
            audio = stream.read(duration*stream.samplerate, dtype='float32', always_2d=True)
            mono = to_mono_16k(audio.T, stream.samplerate)
        words = transcribe(mono, ROOT/'models', duration, lambda _: None, cpu_threads=3)
        np.save(out, np.array([w['start'] for w in words if w['end'] > w['start']]))


def report(cache, words, extra=False):
    for start in ([16,56] if extra else [0,24]):
        files=sorted(cache.glob(f'{start}-*.npz'))
        if not files:
            raise ValueError('Faltan las curvas de evaluación')
        for name in ['historical','base','energy','pulse']+(['whisper'] if words else []):
            rows=[]
            for file in files:
                with np.load(file) as d:
                    m=d['midi']
                    if name!='historical':
                        m=m-estimate_offset_cents(m)/100
                    ns=segment(m,.01)
                    if name in ['energy','whisper','pulse']:
                        starts=np.load(file.with_suffix('.npy')) if name=='whisper' else ()
                        ns=rearticulate(ns,d['db'],.01,starts)
                    if name=='pulse':
                        ns=refine_attacks(ns)
                    if len(d['ref']):
                        rows.append(measure(d['ref'],ns))
            x=np.array(rows)
            print(start,name,'refs/est/hits',x[:,:3].sum(0).astype(int),'macro P/R/F1',x[:,3:6].mean(0).round(2),
                  'repeat/hits',x[:,6:].sum(0).astype(int),'F1',x[:,5].round(1))

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--cpu',action='store_true')
    p.add_argument('--source',type=Path,default=ROOT/'eval/data/csd-local')
    p.add_argument('--extract',action='store_true')
    p.add_argument('--words',action='store_true')
    p.add_argument('--extra',action='store_true')
    a=p.parse_args()
    cache=ROOT/'eval/cache'/('notes13-cpu' if a.cpu else 'notes13')
    if a.extra:
        cache=cache.with_name(cache.name+'-extra')
    if a.extract:
        extract(a.source,cache,[(16,24),(56,88)] if a.extra else [(0,16),(24,56)],a.cpu)
    if a.words and a.extract:
        transcribe_windows(cache, a.source)
    report(cache,a.words,a.extra)
