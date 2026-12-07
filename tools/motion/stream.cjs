// ORBITAL Motion Studio frame pipe. Raw RGBA frames in on stdin, finished RGBA frames out on stdout, in order.
// The unchanged engine renders frames on parallel workers; settle (optional) then calms shimmer where the source is still.
// Memory stays bounded: at most 2 x workers frames are in flight, whatever the clip length.
// usage: node stream.cjs W H formula.json [--workers N] [--raw] [--settle T1,T2,KMIN]
// stderr: "FRAME n" after each frame written, then "HASH <engine frames sha256> <output frames sha256>".
const {Worker,isMainThread,workerData,parentPort}=require('worker_threads'),path=require('path');
if(!isMainThread){const K=require(path.join(__dirname,'../../engine.cjs')),{W,H,rec}=workerData;
  parentPort.on('message',m=>{const r=K.processPixels(new Uint8ClampedArray(m.buf),W,H,rec);parentPort.postMessage({i:m.i,buf:r.buffer},[r.buffer])});return}

const fs=require('fs'),crypto=require('crypto'),a=process.argv.slice(2),W=+a[0],H=+a[1],formula=JSON.parse(fs.readFileSync(a[2])),rec=formula.recipe;
require(path.join(__dirname,'../../engine.cjs')).authorizeSignature(formula,'motion');
const opt=k=>{const i=a.indexOf(k);return i<0?null:a[i+1]};
const NW=Math.max(1,+(opt('--workers')||require('os').cpus().length)),RAW=a.includes('--raw');
const [T1,T2,KMIN]=(opt('--settle')||'1.5,4,0.12').split(',').map(Number),N=W*H*4,P=W*H;
const engineHash=crypto.createHash('sha256'),outHash=crypto.createHash('sha256');

// Settle, streaming form of settle.cjs (same math, frame by frame). Motion is judged on the source only.
let ref=null,acc=null;const d=new Float32Array(P),row=new Float32Array(P);
function settle(src,fin){
  if(!ref){ref=new Float32Array(P*3);acc=new Float32Array(P*3);for(let p=0;p<P;p++)for(let c=0;c<3;c++){ref[p*3+c]=src[p*4+c];acc[p*3+c]=fin[p*4+c]}return fin}
  const out=Buffer.alloc(N);
  for(let p=0;p<P;p++)d[p]=Math.max(Math.abs(src[p*4]-ref[p*3]),Math.abs(src[p*4+1]-ref[p*3+1]),Math.abs(src[p*4+2]-ref[p*3+2]));
  for(let y=0;y<H;y++){let s=0;for(let x=-2;x<W;x++){if(x+2<W)s+=d[y*W+x+2];if(x-3>=0)s-=d[y*W+x-3];if(x>=0)row[y*W+x]=s/5}}
  for(let x=0;x<W;x++){let s=0;for(let y=-2;y<H;y++){if(y+2<H)s+=row[(y+2)*W+x];if(y-3>=0)s-=row[(y-3)*W+x];
    if(y>=0){const m=Math.max(s/5,d[y*W+x]*.5),k=m<=T1?KMIN:m>=T2?1:KMIN+(1-KMIN)*(m-T1)/(T2-T1),p=y*W+x;
      for(let c=0;c<3;c++){ref[p*3+c]+=k*(src[p*4+c]-ref[p*3+c]);acc[p*3+c]+=k*(fin[p*4+c]-acc[p*3+c]);out[p*4+c]=Math.round(acc[p*3+c])}out[p*4+3]=255}}}
  return out}

const workers=[],idle=[],jobs=[],sources=new Map(),done=new Map();let nextIn=0,nextOut=0,ended=false,inFlight=0,resumeInput=null,failed=false;
for(let k=0;k<NW;k++){const w=new Worker(__filename,{workerData:{W,H,rec}});w.unref();
  w.on('message',m=>{inFlight--;done.set(m.i,Buffer.from(m.buf));idle.push(w);pump();flush()});
  w.on('error',e=>fail(e));workers.push(w);idle.push(w)}
function fail(e){if(failed)return;failed=true;console.error('ERROR '+(e&&e.message||e));process.exitCode=1;workers.forEach(w=>w.terminate());process.stdin.destroy()}
function pump(){while(idle.length&&jobs.length){const j=jobs.shift(),w=idle.pop();inFlight++;w.postMessage(j,[j.buf])}
  if(resumeInput&&jobs.length+inFlight+done.size<2*NW){const r=resumeInput;resumeInput=null;r()}}
let writing=false;
async function flush(){if(writing)return;writing=true;
  try{while(done.has(nextOut)){const fin=done.get(nextOut);done.delete(nextOut);const src=sources.get(nextOut);sources.delete(nextOut);
      engineHash.update(fin);const out=RAW?fin:settle(src,fin);outHash.update(out);
      if(!process.stdout.write(out))await new Promise(r=>process.stdout.once('drain',r));
      nextOut++;console.error('FRAME '+nextOut);pump()}
    if(ended&&nextOut===nextIn&&!failed){console.error('HASH '+engineHash.digest('hex')+' '+outHash.digest('hex'));workers.forEach(w=>w.terminate())}}
  catch(e){fail(e)}finally{writing=false}}
(async()=>{let buf=Buffer.alloc(N),off=0;
  for await(const chunk of process.stdin){let p=0;while(p<chunk.length){const n=Math.min(N-off,chunk.length-p);chunk.copy(buf,off,p,p+n);off+=n;p+=n;
      if(off===N){const i=nextIn++;sources.set(i,buf);const copy=new Uint8Array(N);copy.set(buf);jobs.push({i,buf:copy.buffer});buf=Buffer.alloc(N);off=0;pump();
        if(jobs.length+inFlight+done.size>=2*NW)await new Promise(r=>resumeInput=r)}}}
  if(off)throw Error('Partial frame: input ended mid-frame');ended=true;flush()})().catch(fail);
