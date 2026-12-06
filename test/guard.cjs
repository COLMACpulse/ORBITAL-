// Text guard tests on synthetic images. Usage: node test/guard.cjs
const path=require('path'),crypto=require('crypto'),K=require(path.join(__dirname,'../engine.cjs'));
const H=x=>crypto.createHash('sha256').update(x).digest('hex');let fail=0;const ok=(name,c)=>{console.log((c?'PASS ':'FAIL ')+name);if(!c)fail++};
// synthetic poster: soft gradient with a row of dark block letters
const w=480,h=320,src=new Uint8ClampedArray(w*h*4);
for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;src[i]=180+30*Math.sin(x/60);src[i+1]=160+20*Math.cos(y/40);src[i+2]=130;src[i+3]=255}
const letter=(x0,y0,s)=>{const glyph=[[1,1,1,1],[1,0,0,1],[1,1,1,1],[1,0,0,0],[1,0,0,0]];for(let r=0;r<5;r++)for(let c=0;c<4;c++)if(glyph[r][c])for(let yy=0;yy<s;yy++)for(let xx=0;xx<s;xx++){const i=((y0+r*s+yy)*w+x0+c*s+xx)*4;src[i]=src[i+1]=src[i+2]=20}};
for(let k=0;k<7;k++)letter(60+k*44,120,6);
const boxes=K.detectText(src,w,h);
ok('detects the letter row ('+boxes.length+' box)',boxes.length>=1&&boxes.some(b=>b[1]<120/h&&b[1]+b[3]>150/h&&b[2]>.4));
let plain=new Uint8ClampedArray(src.length);for(let i=0;i<plain.length;i+=4){plain[i]=120;plain[i+1]=140;plain[i+2]=160;plain[i+3]=255}
ok('no text on a flat image',K.detectText(plain,w,h).length===0);
const rec=K.recipe(7,{mode:'chaos',grit:120,rpm:5,pressure:80,orbit:40,passes:1,protect:true},null);
const fin=K.processPixels(src,w,h,rec),g=[[.1,.33,.7,.3]];
ok('guard off returns the finish unchanged',H(K.applyGuard(src,fin,w,h,{mode:'off',boxes:g}))===H(fin));
ok('no boxes returns the finish unchanged',H(K.applyGuard(src,fin,w,h,{mode:'crisp',boxes:[]}))===H(fin));
const orig=K.applyGuard(src,fin,w,h,{mode:'original',boxes:g});let same=true;
for(let y=Math.ceil(.36*h);y<Math.floor(.6*h);y++)for(let x=Math.ceil(.13*w);x<Math.floor(.77*w);x++){const i=(y*w+x)*4;for(let k=0;k<3;k++)if(orig[i+k]!==src[i+k])same=false}
ok('original mode keeps source pixels inside the box',same);
let outside=true;for(let i=0;i<w*30*4;i++)if(orig[i]!==fin[i])outside=false;ok('pixels outside the boxes keep the finish',outside);
const hf=(p,x0,y0,x1,y1)=>{let s=0,n=0;const L=i=>.2126*p[i]+.7152*p[i+1]+.0722*p[i+2];for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const i=(y*w+x)*4;s+=Math.abs(4*L(i)-L(i-4)-L(i+4)-L(i-w*4)-L(i+w*4));n++}return s/n};
const crisp=K.applyGuard(src,fin,w,h,{mode:'crisp',boxes:g}),bx=[Math.ceil(.13*w),Math.ceil(.36*h),Math.floor(.77*w),Math.floor(.6*h)];
const eS=hf(src,...bx),eF=hf(fin,...bx),eC=hf(crisp,...bx);
ok(`crisp keeps source detail (src ${eS.toFixed(1)}, crisp ${eC.toFixed(1)}, finish ${eF.toFixed(1)})`,Math.abs(eC-eS)<Math.abs(eF-eS)&&Math.abs(eC-eS)/eS<.25);
ok('guard is deterministic',H(K.applyGuard(src,fin,w,h,{mode:'crisp',boxes:g}))===H(crisp));
ok('validGuard accepts good and rejects bad',K.validGuard({mode:'crisp',boxes:g})&&!K.validGuard({mode:'blur',boxes:g})&&!K.validGuard({mode:'crisp',boxes:[[0,0,2,1]]}));
process.exit(fail?1:0);
