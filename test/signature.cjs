// Signature rulebook checks (v0.27). Founder's 12 Signature Authority checks, ported, plus look ID checks.
// Usage, from the repo root: node test/signature.cjs
const assert=require('assert/strict'),fs=require('fs'),crypto=require('crypto'),cp=require('child_process'),os=require('os'),path=require('path'),vm=require('vm');
const K=require('../engine.cjs'),f=JSON.parse(fs.readFileSync('batch/example-formula.json'));
const hash=x=>crypto.createHash('sha256').update(x).digest('hex'),id=x=>hash(K.signaturePayload(x)),look=x=>hash(K.lookPayload(x)),clone=x=>JSON.parse(JSON.stringify(x));
let count=0;function test(name,fn){fn();count++;console.log('PASS '+name)}
test('portable identity after JSON roundtrip and reordered keys',()=>assert.equal(id(f),id(Object.fromEntries(Object.entries(clone(f)).reverse()))));
test('record ID unchanged from Signature Authority v0.1 (a694efd1...)',()=>assert.equal(id(f),'a694efd15746eb128da03ca7ac1678875b76d551de86c65a050ff06feee7272d'));
test('all three instrument policies accept same signature',()=>{for(const i of ['still','batch','motion'])assert.equal(id(K.authorizeSignature(f,i)),id(f))});
for(const [name,mut] of [['wrong engine',x=>x.engine='0'.repeat(64)],['invalid operation',x=>x.recipe.ops[0].id=999],['invalid dimensions',x=>x.source.width=0],['wrong schema',x=>x.schema='unknown']])
  test('reject '+name+' in every instrument',()=>{let x=clone(f);mut(x);for(const i of ['still','batch','motion'])assert.throws(()=>K.authorizeSignature(x,i))});
test('MATCHED rejects missing fingerprint',()=>assert.throws(()=>K.authorizeSignature(f,'batch','matched'),/fingerprint/));
test('motion rejects guard',()=>assert.throws(()=>K.authorizeSignature(f,'motion','as-kept','original'),/Text Guard/));
test('motion rejects v9, batch accepts it',()=>{let x=clone(f);x.recipe.version=9;assert.throws(()=>K.authorizeSignature(x,'motion'),/v10/);K.authorizeSignature(x,'batch')});
test('changed recipe changes both IDs',()=>{let x=clone(f);x.recipe.seed++;assert.notEqual(id(x),id(f));assert.notEqual(look(x),look(f))});
test('rename and history keep the look ID, change the record ID',()=>{let x=clone(f);x.name='renamed';x.trail.push({type:'note'});assert.equal(look(x),look(f));assert.notEqual(id(x),id(f))});
test('a fingerprint keeps the look ID',()=>{let x=clone(f);const px=Uint8ClampedArray.from({length:64*48*4},(_,i)=>i%4===3?255:(i*29)%256);x.print=K.lookPrint(px,K.processPixels(px,64,48,f.recipe),64,48);assert.equal(look(x),look(f));assert.notEqual(id(x),id(f))});
test('plain reasons, no codes',()=>{for(const [x,re] of [[{},/not an ORBITAL formula/],[{...clone(f),engine:'0'.repeat(64)},/different engine/],[{...clone(f),trail:null},/damaged or incomplete/]])assert.throws(()=>K.authorizeSignature(x,'still'),re)});
const w=32,h=24,px=Uint8ClampedArray.from({length:w*h*4},(_,i)=>i%4===3?255:(i*17)%256),expected=Buffer.from(K.processPixels(px,w,h,f.recipe));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orb-sig-'));
try{const input=path.join(dir,'in'),output=path.join(dir,'out'),bad=path.join(dir,'bad.json');fs.writeFileSync(input,px);fs.writeFileSync(bad,JSON.stringify({...f,engine:'0'.repeat(64)}));
  test('batch raw pixels equal still kernel',()=>{cp.execFileSync('node',['batch/render.cjs',input,output,w,h,'batch/example-formula.json','off','as-kept']);assert.deepEqual(fs.readFileSync(output),expected)});
  test('motion stream raw pixels equal still kernel on two frames',()=>{const out=cp.execFileSync('node',['tools/motion/stream.cjs',w,h,'batch/example-formula.json','--raw','--workers','1'],{input:Buffer.concat([Buffer.from(px),Buffer.from(px)]),stdio:['pipe','pipe','pipe']});assert.deepEqual(out,Buffer.concat([expected,expected]))});
  test('batch renderer and motion stream refuse a bad formula',()=>{assert.throws(()=>cp.execFileSync('node',['batch/render.cjs',input,output,w,h,bad,'off','as-kept'],{stdio:'pipe'}));assert.throws(()=>cp.execFileSync('node',['tools/motion/stream.cjs',w,h,bad],{input:Buffer.from(px),stdio:'pipe'}))});
  test('command line tool prints both IDs and refuses with exit 2',()=>{const o=JSON.parse(cp.execFileSync('node',['tools/signature.cjs','batch/example-formula.json','motion']));assert.equal(o.signature_id,id(f));assert.equal(o.look_id,look(f));
    const r=cp.spawnSync('node',['tools/signature.cjs',bad,'batch']);assert.equal(r.status,2);assert.match(String(r.stderr),/different engine/)});
}finally{fs.rmSync(dir,{recursive:true,force:true})}
test('browser source gives the same IDs as Node',()=>{const ctx=vm.createContext({});
  vm.runInContext(['kernel','guard','print'].map(n=>fs.readFileSync('src/'+n+'.js','utf8')).join('\n')+'\nconst ENGINE_ID='+JSON.stringify(K.ENGINE_ID)+',V9_ENGINE_ID='+JSON.stringify(K.V9_ENGINE_ID)+';\n'+fs.readFileSync('src/signature.js','utf8'),ctx);
  ctx.f=f;assert.equal(hash(vm.runInContext('signaturePayload(f)',ctx)),id(f));assert.equal(hash(vm.runInContext('lookPayload(f)',ctx)),look(f))});
test('built index.html carries the rulebook once and the app no longer has its own copy',()=>{const html=fs.readFileSync('index.html','utf8');assert.equal(html.split('function formulaProblem(').length,2);assert.equal(fs.readFileSync('src/app.js','utf8').includes('function validateFormula('),false)});
console.log(count+' checks passed; look '+look(f)+' record '+id(f));
