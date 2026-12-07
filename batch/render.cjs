// One image through the frozen engine. Called by batch.py: raw RGBA in, raw RGBA out, recipe and boxes as JSON.
// Matches the app exactly: MATCHED fits on matchProxy, Text Guard detects with detectTextScaled at 1024.
const fs=require('fs'),e=require('../engine.cjs');
(async()=>{
  const [input,output,w,h,formula,guard,mode]=process.argv.slice(2),W=+w,H=+h;
  const f=JSON.parse(fs.readFileSync(formula)),p=new Uint8ClampedArray(fs.readFileSync(input));
  e.authorizeSignature(f,'batch',mode,guard);
  let r=f.recipe;
  if(mode==='matched'){if(!e.validPrint(f.print))throw Error('MATCHED needs a saved look fingerprint');
    const m=e.matchProxy(p,W,H);r=(await e.fitRecipe(r,f.print,m.px,m.w,m.h,async(p,w,h,r)=>e.processPixels(p,w,h,r))).recipe}
  const boxes=guard==='off'?[]:e.detectTextScaled(p,W,H,1024);
  let q=e.processPixels(p,W,H,r);if(guard!=='off')q=e.applyGuard(p,q,W,H,{mode:guard,boxes});
  for(let i=3;i<p.length;i+=4)if(p[i]!==q[i])throw Error('Alpha changed');
  fs.writeFileSync(output,q);console.log(JSON.stringify({recipe:r,boxes}));
})().catch(err=>{console.error(err.message||err);process.exit(1)});
