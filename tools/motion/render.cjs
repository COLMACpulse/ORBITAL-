// ORBITAL motion, pass 1: unchanged engine on every frame, parallel workers.
// usage: node render.cjs in.rgb out.rgb W H N formula.json [workers]
const {Worker,isMainThread,workerData,parentPort}=require('worker_threads'),fs=require('fs'),path=require('path');
if(isMainThread){const [inp,outp,w,h,n,form,nw0]=process.argv.slice(2),W=+w,H=+h,N=+n,F=W*H*3,nw=+(nw0||require('os').cpus().length);let done=0;const t0=Date.now();
  const src=new SharedArrayBuffer(N*F);new Uint8Array(src).set(fs.readFileSync(inp));const dst=new SharedArrayBuffer(N*F);const rec=JSON.parse(fs.readFileSync(form)).recipe;
  for(let k=0;k<nw;k++)new Worker(__filename,{workerData:{src,dst,W,H,rec,from:Math.floor(k*N/nw),to:Math.floor((k+1)*N/nw)}}).on('message',()=>{if(++done===nw){fs.writeFileSync(outp,Buffer.from(dst));console.log(`rendered ${N} frames in ${((Date.now()-t0)/1000).toFixed(0)} s on ${nw} workers`)}})}
else{const K=require(path.join(__dirname,'../../engine.cjs')),{src,dst,W,H,rec,from,to}=workerData,s=new Uint8Array(src),d=new Uint8Array(dst),F=W*H*3;
  // A fresh buffer per frame: the engine caches its material field per pixel buffer, so reusing one buffer would reuse frame one's field.
  for(let t=from;t<to;t++){const o=t*F,px=new Uint8ClampedArray(W*H*4);for(let p=0,q=o;p<W*H;p++,q+=3){px[p*4]=s[q];px[p*4+1]=s[q+1];px[p*4+2]=s[q+2];px[p*4+3]=255}
    const r=K.processPixels(px,W,H,rec);for(let p=0,q=o;p<W*H;p++,q+=3){d[q]=r[p*4];d[q+1]=r[p*4+1];d[q+2]=r[p*4+2]}}parentPort.postMessage(1)}
