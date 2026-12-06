// ORBITAL motion, pass 2: settle the finish where the SOURCE is frozen. Motion is judged on the source only.
// Frozen (local change <= T1): blend gently toward the new finished frame (KMIN). Moving (>= T2): take the new frame.
// usage: node settle.cjs src.rgb fin.rgb out.rgb W H N [T1=1.5 T2=4 KMIN=.12]
const fs=require('fs');const a=process.argv.slice(2),[sp,fp,op]=a,W=+a[3],H=+a[4],N=+a[5],T1=+(a[6]||1.5),T2=+(a[7]||4),KMIN=+(a[8]||.12),F=W*H*3;
const src=fs.readFileSync(sp),fb=fs.readFileSync(fp),out=Buffer.alloc(N*F),ref=new Float32Array(F),acc=new Float32Array(F),d=new Float32Array(W*H),row=new Float32Array(W*H);
for(let i=0;i<F;i++){ref[i]=src[i];acc[i]=fb[i]}fb.copy(out,0,0,F);
for(let t=1;t<N;t++){const o=t*F;
  for(let p=0,q=o;p<W*H;p++,q+=3)d[p]=Math.max(Math.abs(src[q]-ref[p*3]),Math.abs(src[q+1]-ref[p*3+1]),Math.abs(src[q+2]-ref[p*3+2]));
  for(let y=0;y<H;y++){let s=0;for(let x=-2;x<W;x++){if(x+2<W)s+=d[y*W+x+2];if(x-3>=0)s-=d[y*W+x-3];if(x>=0)row[y*W+x]=s/5}}
  for(let x=0;x<W;x++){let s=0;for(let y=-2;y<H;y++){if(y+2<H)s+=row[(y+2)*W+x];if(y-3>=0)s-=row[(y-3)*W+x];if(y>=0){const m=Math.max(s/5,d[y*W+x]*.5),k=m<=T1?KMIN:m>=T2?1:KMIN+(1-KMIN)*(m-T1)/(T2-T1),p=y*W+x,q=o+p*3;
    for(let c=0;c<3;c++){ref[p*3+c]+=k*(src[q+c]-ref[p*3+c]);acc[p*3+c]+=k*(fb[q+c]-acc[p*3+c]);out[q+c]=Math.round(acc[p*3+c])}}}}}
fs.writeFileSync(op,out);console.log(`settled ${N} frames (T1 ${T1}, T2 ${T2}, KMIN ${KMIN})`);
