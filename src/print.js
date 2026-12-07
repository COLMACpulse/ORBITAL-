// ORBITAL look fingerprint (v1). Measures what a finish did to its source, so a kept look can be
// scored and steered on other images. Runs on small proxies. Never touches the kernel.
const PRINT_VERSION=1,PRINT_SIDE=320;
function pProxy(px,w,h,side){const s=Math.min(1,(side||PRINT_SIDE)/Math.max(w,h));if(s>=1)return {px,w,h};
  const W=Math.max(1,Math.round(w*s)),H=Math.max(1,Math.round(h*s)),o=new Uint8ClampedArray(W*H*4);
  for(let y=0;y<H;y++){const y0=Math.floor(y/s),y1=Math.max(y0+1,Math.min(h,Math.floor((y+1)/s)));for(let x=0;x<W;x++){const x0=Math.floor(x/s),x1=Math.max(x0+1,Math.min(w,Math.floor((x+1)/s)));let r=0,g=0,b=0,c=0;
    for(let yy=y0;yy<y1;yy++)for(let xx=x0;xx<x1;xx++){const i=(yy*w+xx)*4;r+=px[i];g+=px[i+1];b+=px[i+2];c++}const j=(y*W+x)*4;o[j]=r/c;o[j+1]=g/c;o[j+2]=b/c;o[j+3]=255}}
  return {px:o,w:W,h:H}}
// The look as a mapping: for each source brightness band, what brightness and colour come out.
// Comparable across images because it describes input -> output, not one image's change.
const PB=8;
function lookPrint(src,fin,w,h){const a=pProxy(src,w,h),b=pProxy(fin,w,h),A=a.px,B=b.px,n=a.w*a.h;
  // per band: n, sum Lout, and for colour (cr,cb pooled): sum x, sum y, sum xx, sum xy
  const S=Array.from({length:PB},()=>({n:0,lo:0,x:[0,0],y:[0,0],xx:[0,0],xy:[0,0]}));const LA=new Float32Array(n),LB=new Float32Array(n);
  for(let k=0;k<n;k++){const i=k*4,la=.2126*A[i]+.7152*A[i+1]+.0722*A[i+2],lb=.2126*B[i]+.7152*B[i+1]+.0722*B[i+2];LA[k]=la;LB[k]=lb;
    const s=S[Math.min(PB-1,Math.floor(la/256*PB))];s.n++;s.lo+=lb;
    const xs=[A[i]-la,A[i+2]-la],ys=[B[i]-lb,B[i+2]-lb];for(let c=0;c<2;c++){s.x[c]+=xs[c];s.y[c]+=ys[c];s.xx[c]+=xs[c]*xs[c];s.xy[c]+=xs[c]*ys[c]}}
  // shared colour gain across bands and channels, band-specific offsets (the grade)
  let num=0,den=0;for(const s of S){if(!s.n)continue;for(let c=0;c<2;c++){num+=s.xy[c]-s.x[c]*s.y[c]/s.n;den+=s.xx[c]-s.x[c]*s.x[c]/s.n}}
  const reliable=den/n>=60,g=reliable?Math.max(0,Math.min(1.5,num/den)):.5;
  const hf=(L,W,H)=>{let t=0;for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const k=y*W+x;t+=Math.abs(4*L[k]-L[k-1]-L[k+1]-L[k-W]-L[k+W])}return t/Math.max(1,(W-2)*(H-2))};
  const ha=hf(LA,a.w,a.h),hb=hf(LB,a.w,a.h),r=v=>Math.round(v*100)/100;
  return {v:PRINT_VERSION,bins:S.map(s=>s.n/n>=.01?[r(s.lo/s.n),r((s.y[0]-g*s.x[0])/s.n),r((s.y[1]-g*s.x[1])/s.n),r(s.n/n)]:null),
    sat:reliable?r(g):null,tex:r((hb-ha)/(ha+1))}}
// distance between two fingerprints over what they share; 0 = same look
function printDistance(t,f){const sq=[];const add=(d,s,wt)=>sq.push([wt,(d/s)**2]);
  for(let k=0;k<PB;k++){const x=t.bins[k],y=f.bins[k];if(!x||!y)continue;const wt=Math.sqrt(Math.min(x[3],y[3]));add(y[0]-x[0],8,wt);add(y[1]-x[1],6,wt*.75);add(y[2]-x[2],6,wt*.75)}
  let tw=0;for(const [w] of sq)tw+=w;if(t.sat!=null&&f.sat!=null)add(f.sat-t.sat,.12,tw*.25||1);add(f.tex-t.tex,.3,tw*.2||1);
  let ws=0,s=0;for(const [w,v] of sq){ws+=w;s+=w*v}return ws?Math.sqrt(s/ws):0}
function printScore(t,f){const d=printDistance(t,f);return Math.max(0,Math.round(100/(1+(d/1.5)**2)))}
function validPrint(p){return !!p&&p.v===PRINT_VERSION&&Array.isArray(p.bins)&&p.bins.length===PB&&p.bins.every(b=>b===null||(Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)))&&(p.sat===null||Number.isFinite(p.sat))&&Number.isFinite(p.tex)}
// Adaptive transfer: steer a recipe toward a target fingerprint on a new source.
// Only overall pressure and each treatment's strength move; the result is a plain recipe.
// render(px,w,h,recipe) returns a Promise of pixels, so each round's candidates run in parallel.
// MATCHED fits on this proxy everywhere (app, browser batch, CLI batch): pure JS, so the fitted recipe
// for one image is the same on every device and in every tool.
const MATCH_SIDE=256;function matchProxy(px,w,h){return pProxy(px,w,h,MATCH_SIDE)}
async function fitRecipe(rec,target,px,w,h,render,opts){opts=opts||{};const lam=opts.lambda??.04,rounds=opts.rounds??2;
  const base=canon(rec),P0=Math.max(1,base.controls.pressure);let pres=P0,scales=base.ops.map(()=>1),evals=0;
  const build=(p,sc)=>{const r=canon(base);r.controls.pressure=Math.max(1,Math.min(100,Math.round(p)));r.ops=r.ops.map((o,k)=>({...o,a:Math.max(-1,Math.min(1,Math.round(o.a*sc[k]*1e6)/1e6))}));return r};
  const cost=async(p,sc)=>{evals++;const r=build(p,sc),fp=lookPrint(px,await render(px,w,h,r),w,h);const reg=Math.abs(Math.log(Math.round(Math.max(1,Math.min(100,p)))/P0))+sc.reduce((a,s)=>a+Math.abs(Math.log(Math.max(.05,s))),0);return printDistance(target,fp)+lam*reg};
  let best=await cost(pres,scales);const start=best;
  for(let r=0;r<rounds;r++){const step=r?[.85,1.18]:[.7,1.4];
    const pc=step.map(f=>pres*f).filter(p=>p>=1&&p<=100*1.18),pv=await Promise.all(pc.map(p=>cost(p,scales)));pv.forEach((v,k)=>{if(v<best){best=v;pres=pc[k]}});
    const tries=[];base.ops.forEach((o,k)=>step.concat([.4]).forEach(f=>{if(f>1&&Math.abs(o.a*scales[k]*f)>1)return;tries.push([k,f])}));
    const tv=await Promise.all(tries.map(([k,f])=>{const sc=scales.slice();sc[k]*=f;return cost(pres,sc)}));
    const pick={};tries.forEach(([k,f],j)=>{if(tv[j]<best&&(!pick[k]||tv[j]<pick[k][1]))pick[k]=[f,tv[j]]});const ks=Object.keys(pick);
    if(ks.length){const comb=scales.slice();ks.forEach(k=>comb[k]*=pick[k][0]);const cv=ks.length>1?await cost(pres,comb):pick[ks[0]][1];
      const bestSingle=ks.reduce((a,k)=>pick[k][1]<pick[a][1]?k:a,ks[0]);if(cv<=pick[bestSingle][1]){scales=comb;best=cv}else{scales[bestSingle]*=pick[bestSingle][0];best=pick[bestSingle][1]}}}
  return {recipe:build(pres,scales),pressure:Math.round(Math.max(1,Math.min(100,pres))),scales:scales.map(s=>Math.round(s*100)/100),distance:+best.toFixed(3),start:+start.toFixed(3),evals}}
// Device check, math half: fixed recipes on a built-in pattern, hashed. Same answer on every
// engine that reproduces ORBITAL exactly. (Decoding is checked separately in the app.)
function checkHash(u){let a=0x811c9dc5,b=0x9e3779b9;for(let i=0;i<u.length;i++){a=Math.imul(a^u[i],16777619)>>>0;b=Math.imul(b^u[i],0x01000193)>>>0;b=(b^(b>>>13))>>>0}return ('00000000'+a.toString(16)).slice(-8)+('00000000'+b.toString(16)).slice(-8)}
function engineCheck(){const w=160,h=120,px=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;px[i]=(x*x+y*13)&255;px[i+1]=((x*5)^(y*9))&255;px[i+2]=((x+y)*3+((x*y)>>4))&255;px[i+3]=255}
  const parts=[],modes=['refine','express','chaos'],grits=[2000,1000,600,320,120,40];let last=null;
  for(let i=0;i<12;i++){const rec=recipe(5000+i*104729,{mode:modes[i%3],grit:grits[i%6],rpm:1+i,pressure:30+i*5,orbit:i*8,passes:1+i%3,protect:i%2===0},null,i%6);last=processPixels(px,w,h,rec);parts.push(checkHash(last))}
  parts.push(checkHash(applyGuard(px,last,w,h,{mode:'crisp',boxes:[[.1,.1,.5,.2]]})));parts.push(JSON.stringify(detectText(px,w,h)));parts.push(JSON.stringify(lookPrint(px,last,w,h)));
  const all=parts.join('|');let u=new Uint8Array(all.length);for(let i=0;i<all.length;i++)u[i]=all.charCodeAt(i)&255;return checkHash(u)}
