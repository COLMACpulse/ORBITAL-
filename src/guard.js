// ORBITAL text guard v1. Runs after the frozen kernel. Shared by main thread and worker.
// Boxes are fractions of the image: [x, y, w, h] in 0..1.
const GUARD_VERSION=1;
function gLum(px,n){const L=new Float32Array(n);for(let i=0;i<n;i++)L[i]=.2126*px[i*4]+.7152*px[i*4+1]+.0722*px[i*4+2];return L}
// Integral-image box blur of RGB, radius r.
function gBlur(px,w,h,r){const W=w+1,S=[new Float64Array(W*(h+1)),new Float64Array(W*(h+1)),new Float64Array(W*(h+1))];
  for(let y=0;y<h;y++){let a=[0,0,0];for(let x=0;x<w;x++){const i=(y*w+x)*4;for(let k=0;k<3;k++){a[k]+=px[i+k];S[k][(y+1)*W+x+1]=S[k][y*W+x+1]+a[k]}}}
  const out=new Float32Array(w*h*3);
  for(let y=0;y<h;y++){const y0=Math.max(0,y-r),y1=Math.min(h,y+r+1);for(let x=0;x<w;x++){const x0=Math.max(0,x-r),x1=Math.min(w,x+r+1),n=(y1-y0)*(x1-x0),o=(y*w+x)*3;
    for(let k=0;k<3;k++)out[o+k]=(S[k][y1*W+x1]-S[k][y0*W+x1]-S[k][y1*W+x0]+S[k][y0*W+x0])/n}}
  return out}
// Feathered mask from boxes, 0..1 per pixel.
function gMask(boxes,w,h){const m=new Float32Array(w*h),f=Math.max(1.5,Math.min(w,h)*.006);
  for(const b of boxes){const x0=b[0]*w,y0=b[1]*h,x1=(b[0]+b[2])*w,y1=(b[1]+b[3])*h;
    const ya=Math.max(0,Math.floor(y0-f)),yb=Math.min(h,Math.ceil(y1+f)),xa=Math.max(0,Math.floor(x0-f)),xb=Math.min(w,Math.ceil(x1+f));
    for(let y=ya;y<yb;y++){const dy=Math.min(y+.5-y0,y1-(y+.5));for(let x=xa;x<xb;x++){const dx=Math.min(x+.5-x0,x1-(x+.5)),d=Math.min(dx,dy);
      let v=d>=0?1:Math.max(0,1+d/f);if(d>=0&&d<f)v=1;const i=y*w+x;if(v>m[i])m[i]=v}}}
  return m}
// Composite: crisp = finish colour (smoothed) + source luminance detail; original = source pixels.
function applyGuard(src,fin,w,h,guard){if(!guard||guard.mode==='off'||!guard.boxes||!guard.boxes.length)return fin;
  const m=gMask(guard.boxes,w,h),out=new Uint8ClampedArray(fin);
  let bf=null,bs=null;if(guard.mode==='crisp'){const r=Math.max(2,Math.round(Math.min(w,h)*.012));bf=gBlur(fin,w,h,r);bs=gBlur(src,w,h,r)}
  for(let p=0,n=w*h;p<n;p++){const a=m[p];if(!a)continue;const i=p*4;
    const det=guard.mode==='crisp'?(.2126*(src[i]-bs[p*3])+.7152*(src[i+1]-bs[p*3+1])+.0722*(src[i+2]-bs[p*3+2])):0;
    for(let k=0;k<3;k++){const t=guard.mode==='crisp'?bf[p*3+k]+det:src[i+k];out[i+k]=fin[i+k]+(t-fin[i+k])*a}}
  return out}
// Heuristic text detection: letter-shaped edge components chained into lines, then a two-tone check.
function detectText(px,w,h){const n=w*h,L=gLum(px,n),G=new Float32Array(n);
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;G[i]=Math.abs(L[i+1]-L[i-1])+Math.abs(L[i+w]-L[i-w])}
  const s=Array.from(G).filter(v=>v>0).sort((a,b)=>a-b),T=Math.max(70,(s[Math.floor(s.length*.9)]||0)*.85);
  const B=new Uint8Array(n);for(let i=0;i<n;i++)B[i]=G[i]>T?1:0;
  // 1. edge components -> letter candidates
  const lab=new Int32Array(n),st=[],ch=[];let id=0;const hmin=Math.max(4,h*.005),hmax=h*.22;
  for(let i=0;i<n;i++){if(!B[i]||lab[i])continue;id++;let x0=w,y0=h,x1=0,y1=0,c=0;st.push(i);lab[i]=id;
    while(st.length){const p=st.pop(),x=p%w,y=(p/w)|0;c++;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const xx=x+dx,yy=y+dy;if(xx<0||yy<0||xx>=w||yy>=h)continue;const q=yy*w+xx;if(B[q]&&!lab[q]){lab[q]=id;st.push(q)}}}
    const bw=x1-x0+1,bh=y1-y0+1,fill=c/(bw*bh);
    if(bh>=hmin&&bh<=hmax&&bw<=bh*10&&bw>=bh*.08&&fill>=Math.min(.12,4/bh)&&fill<=.85)ch.push({x0,y0,x1,y1,bh,bw,cy:(y0+y1)/2})}
  // 2. chain neighbours of similar height on the same baseline
  ch.sort((a,b)=>a.x0-b.x0);const par=ch.map((_,k)=>k),find=k=>{while(par[k]!==k)k=par[k]=par[par[k]];return k};
  for(let a=0;a<ch.length;a++){const A=ch[a];for(let b=a+1;b<ch.length;b++){const Bc=ch[b];if(Bc.x0-A.x1>Math.max(A.bh,Bc.bh)*1.1)break;
    const hr=Math.max(A.bh,Bc.bh)/Math.min(A.bh,Bc.bh);if(hr>1.8)continue;if(Math.abs(A.cy-Bc.cy)>.4*Math.max(A.bh,Bc.bh))continue;{const mh=Math.max(A.bh,Bc.bh);if(Math.abs(A.y0-Bc.y0)>.22*mh&&Math.abs(A.y1-Bc.y1)>.22*mh)continue}if(Bc.x0-A.x1<-.5*Math.min(A.bh,Bc.bh))continue;par[find(b)]=find(a)}}
  const groups=new Map();ch.forEach((c,k)=>{const r=find(k);if(!groups.has(r))groups.set(r,[]);groups.get(r).push(c)});
  // 3. keep lines with 3+ letters (2+ for big title letters) that are clearly two-tone
  let lines=[];for(const g of groups.values()){const big=g.reduce((m,c)=>Math.max(m,c.bh),0)>h*.045;const units=g.reduce((a,c)=>a+Math.max(1,Math.round(c.bw/(.6*c.bh))),0);if(units<(big?3:4)||g.length<3)continue;
    const hs=g.map(c=>c.bh),hm=hs.reduce((a,b)=>a+b,0)/hs.length,hcv=Math.sqrt(hs.reduce((a,b)=>a+(b-hm)**2,0)/hs.length)/hm;if(hcv>.28)continue;
    let x0=w,y0=h,x1=0,y1=0;for(const c of g){x0=Math.min(x0,c.x0);y0=Math.min(y0,c.y0);x1=Math.max(x1,c.x1);y1=Math.max(y1,c.y1)}
    if((x1-x0)<(y1-y0)*1.5)continue;
    if(big){const sg=g.slice().sort((p,q)=>p.x0-q.x0),by=sg.reduce((a,c)=>a+c.y1,0)/sg.length,ys=Math.sqrt(sg.reduce((a,c)=>a+(c.y1-by)**2,0)/sg.length)/hm;
      let gaps=0,r=sg[0].x1;for(let k=1;k<sg.length;k++){if(sg[k].x0>r)gaps++;r=Math.max(r,sg[k].x1)}if(gaps<2||(ys>.17&&!(gaps>=6&&ys<=.3)))continue}
    const hist=new Float64Array(64);let tot=0;for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){hist[Math.min(63,L[y*w+x]>>2)]++;tot++}
    let mu=0;for(let k=0;k<64;k++)mu+=k*hist[k];mu/=tot;let vt=0;for(let k=0;k<64;k++)vt+=hist[k]*(k-mu)**2;vt/=tot;
    let best=0,w0=0,m0=0;for(let t=0;t<63;t++){w0+=hist[t];m0+=t*hist[t];const W0=w0/tot;if(W0<=0||W0>=1)continue;const mA=m0/w0,mB=(mu*tot-m0)/(tot-w0);best=Math.max(best,W0*(1-W0)*(mA-mB)**2)}
    if(vt>0&&best/vt>=.7&&Math.sqrt(vt)>=8)lines.push([x0,y0,x1+1,y1+1,hm])}
  // 4. pad and merge into blocks
  let bx=lines.map(([x0,y0,x1,y1,hm])=>{const p=Math.max(2,Math.round(hm*.3)),q=Math.max(3,Math.round(hm*(hm>h*.045?.35:.7)));return [Math.max(0,x0-q),Math.max(0,y0-p),Math.min(w,x1+q),Math.min(h,y1+p),hm]});
  let merged=true;while(merged){merged=false;for(let a=0;a<bx.length&&!merged;a++)for(let b=a+1;b<bx.length;b++){const A=bx[a],Bb=bx[b];
    if(A[0]<=Bb[2]&&Bb[0]<=A[2]&&A[1]<=Bb[3]&&Bb[1]<=A[3]&&Math.max(A[4],Bb[4])/Math.min(A[4],Bb[4])<2.2){bx[a]=[Math.min(A[0],Bb[0]),Math.min(A[1],Bb[1]),Math.max(A[2],Bb[2]),Math.max(A[3],Bb[3]),Math.max(A[4],Bb[4])];bx.splice(b,1);merged=true;break}}}
  return bx.filter(b=>(b[2]-b[0])*(b[3]-b[1])<n*.35&&(b[3]-b[1])<=b[4]*7).map(b=>[b[0]/w,b[1]/h,(b[2]-b[0])/w,(b[3]-b[1])/h].map(v=>Math.round(v*10000)/10000))}
function detectTextScaled(px,w,h,maxSide){const s=Math.min(1,(maxSide||1024)/Math.max(w,h));if(s>=1)return detectText(px,w,h);
  const W=Math.max(1,Math.round(w*s)),H=Math.max(1,Math.round(h*s)),o=new Uint8ClampedArray(W*H*4);
  for(let y=0;y<H;y++){const sy0=Math.floor(y/s),sy1=Math.min(h,Math.floor((y+1)/s));for(let x=0;x<W;x++){const sx0=Math.floor(x/s),sx1=Math.min(w,Math.floor((x+1)/s));let r=0,g=0,b=0,c=0;
    for(let yy=sy0;yy<Math.max(sy0+1,sy1);yy++)for(let xx=sx0;xx<Math.max(sx0+1,sx1);xx++){const i=(yy*w+xx)*4;r+=px[i];g+=px[i+1];b+=px[i+2];c++}const j=(y*W+x)*4;o[j]=r/c;o[j+1]=g/c;o[j+2]=b/c;o[j+3]=255}}
  return detectText(o,W,H)}
function validGuard(g){return g&&['off','crisp','original'].includes(g.mode)&&Array.isArray(g.boxes)&&g.boxes.length<=64&&g.boxes.every(b=>Array.isArray(b)&&b.length===4&&b.every(v=>Number.isFinite(v)&&v>=0&&v<=1))}
