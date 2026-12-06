// Look fingerprint + fit tests on synthetic images. Usage: node test/print.cjs
const path=require('path'),K=require(path.join(__dirname,'../engine.cjs'));let fail=0;const ok=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);if(!c)fail++};
const img=(w,h,f)=>{const p=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4,[r,g,b]=f(x/w,y/h);p[i]=r;p[i+1]=g;p[i+2]=b;p[i+3]=255}return p};
const A=img(300,200,(u,v)=>[60+150*u,90+100*v,140-80*u]),B=img(240,320,(u,v)=>[200-120*v,70+140*u*v,90+120*u]);
const rec=K.recipe(4242,{mode:'express',grit:600,rpm:5,pressure:65,orbit:55,passes:1,protect:true},null,1),snap=JSON.stringify(rec);
const fa=K.processPixels(A,300,200,rec),pa=K.lookPrint(A,fa,300,200);
ok('fingerprint is valid',K.validPrint(pa));ok('same look scores 100 against itself',K.printScore(pa,pa)===100);
ok('fingerprint is deterministic',JSON.stringify(K.lookPrint(A,fa,300,200))===JSON.stringify(pa));
ok('identity finish scores below the look',K.printScore(pa,K.lookPrint(A,A,300,200))<K.printScore(pa,pa)-20);
ok('validPrint rejects junk',!K.validPrint({v:1,bins:[1,2]})&&!K.validPrint(null));
(async()=>{const fit=await K.fitRecipe(rec,pa,B,240,320,async(p,w,h,r)=>K.processPixels(p,w,h,r));const r=fit.recipe;
  ok('fit returns a v10 recipe in range',r.version===10&&Number.isInteger(r.controls.pressure)&&r.controls.pressure>=1&&r.controls.pressure<=100&&r.ops.every(o=>Math.abs(o.a)<=1));
  ok('fit keeps seed, direction and treatments',r.seed===rec.seed&&r.direction===rec.direction&&r.ops.map(o=>o.id).join()===rec.ops.map(o=>o.id).join());
  ok('fit never worse than its start ('+fit.start+' -> '+fit.distance+')',fit.distance<=fit.start+1e-9);
  ok('fit does not change the input recipe',JSON.stringify(rec)===snap);
  const fit2=await K.fitRecipe(rec,pa,B,240,320,async(p,w,h,r)=>K.processPixels(p,w,h,r));ok('fit is deterministic',JSON.stringify(fit2.recipe)===JSON.stringify(r));
  process.exit(fail?1:0)})();
