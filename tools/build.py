"""Builds index.html and engine.cjs from src/. Run from the repo root: python3 tools/build.py"""
import hashlib,json,os,re
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
k=open(R+'/src/kernel.js').read();gd=open(R+'/src/guard.js').read();pr=open(R+'/src/print.js').read();sig=open(R+'/src/signature.js').read();app=open(R+'/src/app.js').read();head=open(R+'/src/head.html').read()
eid=hashlib.sha256(k.encode()).hexdigest()
v9=re.search(r"V9_ENGINE_ID='([a-f0-9]{64})'",app).group(1)
worker=k+"\n"+gd+"""
const SRC=new Map();
self.onmessage=e=>{const d=e.data;try{if(d.kind==='src'){SRC.set(d.key,{pixels:d.pixels,w:d.w,h:d.h});return}
const s=d.kind==='inline'?d:SRC.get(d.key);if(!s)throw Error('Missing source '+d.key);
let px=processPixels(s.pixels,s.w,s.h,d.rec);if(d.guard&&d.guard.mode!=='off')px=applyGuard(s.pixels,px,s.w,s.h,d.guard);self.postMessage({id:d.id,pixels:px},[px.buffer])}catch(err){self.postMessage({id:d.id,error:err.message})}};
"""
for a,b in [('__ENGINE_ID__',eid),('__WORKER_SRC__',json.dumps(worker))]:
    assert app.count(a)==1,a;app=app.replace(a,b)
open(R+'/index.html','w').write(head+'<script>\n'+k+'\n'+gd+'\n'+pr+'\n'+sig+'\n'+app+'\n'+open(R+'/src/zip.min.js').read()+'\n'+open(R+'/src/batch-ui.js').read()+'\n</script></html>\n')
open(R+'/engine.cjs','w').write(k+"\n"+gd+"\n"+pr+"\nconst ENGINE_ID='"+eid+"',V9_ENGINE_ID='"+v9+"';\n"+sig+"\nmodule.exports={ENGINE_ID,V9_ENGINE_ID,validateFormula,formulaProblem,authorizeSignature,signaturePayload,lookPayload,signatureCanonical,matchProxy,MATCH_SIDE,engineCheck,checkHash,lookPrint,printScore,printDistance,fitRecipe,validPrint,pProxy,PRINT_VERSION,applyGuard,detectText,detectTextScaled,validGuard,GUARD_VERSION,recipe,processPixels,metrics,selectCandidate,selectRendered,directionPlan,materialField,names,profiles,rng,seed,canon,speckle,contrastKeep};\n")
print('built index.html and engine.cjs; ENGINE_ID',eid)
