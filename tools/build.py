"""Builds index.html and engine.cjs from src/. Run from the repo root: python3 tools/build.py"""
import hashlib,json,os
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
k=open(R+'/src/kernel.js').read();app=open(R+'/src/app.js').read();head=open(R+'/src/head.html').read()
eid=hashlib.sha256(k.encode()).hexdigest()
worker=k+"""
const SRC=new Map();
self.onmessage=e=>{const d=e.data;try{if(d.kind==='src'){SRC.set(d.key,{pixels:d.pixels,w:d.w,h:d.h});return}
const s=d.kind==='inline'?d:SRC.get(d.key);if(!s)throw Error('Missing source '+d.key);
const px=processPixels(s.pixels,s.w,s.h,d.rec);self.postMessage({id:d.id,pixels:px},[px.buffer])}catch(err){self.postMessage({id:d.id,error:err.message})}};
"""
for a,b in [('__ENGINE_ID__',eid),('__WORKER_SRC__',json.dumps(worker))]:
    assert app.count(a)==1,a;app=app.replace(a,b)
open(R+'/index.html','w').write(head+'<script>\n'+k+'\n'+app+'\n</script></html>\n')
open(R+'/engine.cjs','w').write(k+"\nmodule.exports={recipe,processPixels,metrics,selectCandidate,selectRendered,directionPlan,materialField,names,profiles,rng,seed,canon,speckle,contrastKeep};\n")
print('built index.html and engine.cjs; ENGINE_ID',eid)
