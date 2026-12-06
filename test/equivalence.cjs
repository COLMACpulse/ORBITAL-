// Proves the v9 path renders byte-identical pixels to the v8 kernel (v0.17) when direction = seed % 6.
// Usage: node test/equivalence.cjs            (synthetic images, no private data needed)
const crypto=require('crypto'),path=require('path');
const old=require(path.join(__dirname,'../boneyard/engine-v8.cjs')),neo=require(path.join(__dirname,'../engine.cjs'));
const H=x=>crypto.createHash('sha256').update(x).digest('hex');
function img(w,h,k){let p=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let i=(y*w+x)*4;p[i]=(x*255/w+k*40)%256;p[i+1]=(y*255/h+((x*7+y*13+k)%23)*3)%256;p[i+2]=((x^y)*k+90)%256;p[i+3]=255}return p}
const modes=['refine','express','chaos'],grits=[2000,1000,600,320,120,40];let n=0,bad=0,t=performance.now();
for(let k=0;k<10;k++)for(const [w,h] of [[64,43],[128,96],[200,133]])for(let j=0;j<6;j++){
  let c={mode:modes[(k+j)%3],grit:grits[(k*3+j)%6],rpm:1+((k+j*5)%12),pressure:[0,35,65,100][(j+k)%4],orbit:(k*17+j*29)%101,passes:1+((k+j)%3),protect:(k+j)%2===0};
  let r8=old.recipe((Math.imul(k*97+j*13+w,2654435761)>>>0),c,null),r9={...JSON.parse(JSON.stringify(r8)),version:9,direction:r8.seed%6},src=img(w,h,k);
  n++;if(H(old.processPixels(src,w,h,r8))!==H(neo.processPixels(src,w,h,r9))){bad++;console.log('MISMATCH',k,w,j)}}
let rp=0;for(let s=1;s<=20;s++){let r=neo.recipe(s,{mode:'express',grit:320,rpm:4,pressure:70,orbit:30,passes:1,protect:true},null),src=img(96,64,s);if(H(neo.processPixels(src,96,64,r))===H(neo.processPixels(src,96,64,JSON.parse(JSON.stringify(r)))))rp++}
let z=neo.recipe(9,{mode:'chaos',grit:40,rpm:6,pressure:0,orbit:50,passes:2,protect:false},null),zs=img(96,64,3),zero=H(neo.processPixels(zs,96,64,z))===H(zs);
console.log(JSON.stringify({equivalence_cases:n,mismatches:bad,replay:rp+'/20',zero_pressure_identity:zero,ms:Math.round(performance.now()-t)}));
if(bad||rp!==20||!zero)process.exit(1);
// v10 (phase 2): replay, zero pressure, version stamp
let v10ok=0;for(let s=1;s<=20;s++){let r=neo.recipe(s,{mode:['refine','express','chaos'][s%3],grit:600,rpm:5,pressure:65,orbit:55,passes:1,protect:true},null),src=img(96,64,s);if(r.version===10&&H(neo.processPixels(src,96,64,r))===H(neo.processPixels(src,96,64,JSON.parse(JSON.stringify(r)))))v10ok++}
let z10=neo.recipe(4,{mode:'express',grit:120,rpm:5,pressure:0,orbit:30,passes:1,protect:true},null),zero10=H(neo.processPixels(img(96,64,2),96,64,z10))===H(img(96,64,2));
console.log(JSON.stringify({v10_replay:v10ok+'/20',v10_zero_pressure_identity:zero10}));
if(v10ok!==20||!zero10)process.exit(1);

