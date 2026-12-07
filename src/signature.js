// ---------- v0.27 signature rulebook (from the founder's Signature Authority v0.1) ----------
// One set of rules for every instrument: the app (still), BATCH, the batch command line and Motion Studio.
// Two IDs, both SHA-256 of key-sorted JSON (array order kept):
//   look ID   = engine + recipe. Follows the look: rename it, add history, it stays the same.
//   record ID = the whole formula file. Changes with name, history, fingerprint; proves which file was used.
// Neither is a digital signature or proof of ownership.
function valid(r){let c=r?.controls;return (r?.version===9||r?.version===10)&&Number.isInteger(r.direction)&&r.direction>=0&&r.direction<6&&Number.isInteger(r.seed)&&r.seed>=0&&r.seed<=4294967295&&c&&Object.hasOwn(profiles,c.mode)&&typeof c.protect==='boolean'
  &&[2000,1000,600,320,120,40].includes(c.grit)&&[['rpm',1,12],['pressure',0,100],['orbit',0,100],['passes',1,3]].every(([k,a,b])=>Number.isInteger(c[k])&&c[k]>=a&&c[k]<=b)
  &&Array.isArray(r.ops)&&r.ops.length>=1&&r.ops.length<=12&&new Set(r.ops.map(o=>o.id)).size===r.ops.length
  &&r.ops.every(o=>Number.isInteger(o.id)&&o.id>=0&&o.id<48&&Number.isFinite(o.a)&&Math.abs(o.a)<=1&&Number.isFinite(o.phase)&&Math.abs(o.phase)<=7&&Number.isInteger(o.seed)&&o.seed>=0&&o.seed<=4294967295&&typeof o.lock==='boolean')}
// Why a formula can't be used, in plain words. Empty string means it is fine.
function formulaProblem(f){
  if(!f||typeof f!=='object'||f.schema!=='orbital-formula/2')return 'This is not an ORBITAL formula. Export one from KEEP in the app.';
  if(!(f.engine===ENGINE_ID||(f.engine===V9_ENGINE_ID&&f.recipe?.version===9)))return 'This formula was made by a different engine and cannot be replayed exactly.';
  if(!valid(f.recipe)||typeof f.name!=='string'||!f.source||!/^[a-f0-9]{64}$/.test(f.source.sha256)||!Number.isInteger(f.source.width)||!Number.isInteger(f.source.height)||f.source.width<=0||f.source.height<=0||!Array.isArray(f.trail))return 'This formula file is damaged or incomplete.';
  if(f.guard!==undefined&&!validGuard(f.guard))return 'This formula has damaged Text Guard settings.';
  if(f.print!==undefined&&!validPrint(f.print))return 'This formula has a damaged look fingerprint.';
  return ''}
function validateFormula(f){return formulaProblem(f)===''}
function signatureCanonical(v){if(v===null||typeof v!=='object')return JSON.stringify(v);if(Array.isArray(v))return '['+v.map(signatureCanonical).join(',')+']';
  return '{'+Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>JSON.stringify(k)+':'+signatureCanonical(v[k])).join(',')+'}'}
function signaturePayload(f){const p=formulaProblem(f);if(p)throw Error(p);return signatureCanonical(f)}
function lookPayload(f){const p=formulaProblem(f);if(p)throw Error(p);return signatureCanonical({engine:f.engine,recipe:f.recipe})}
// Can this instrument run this formula this way? Throws a plain sentence if not.
function authorizeSignature(f,instrument,mode='as-kept',guard='off'){const p=formulaProblem(f);if(p)throw Error(p);
  if(mode==='matched'&&!validPrint(f.print))throw Error('MATCHED needs a look fingerprint. REPRODUCE this formula once on its original image, then KEEP.');
  if(instrument==='motion'){
    if(f.recipe.version!==10)throw Error('Motion takes formulas from this engine (recipe v10) only. Open it in the app, REPRODUCE, KEEP and export again.');
    if(mode!=='as-kept')throw Error('Motion runs AS KEPT only.');
    if(guard!=='off'||(f.guard&&f.guard.mode!=='off'))throw Error('This formula has Text Guard on. Motion does not guard text yet; keep a copy with Text Guard OFF.')}
  return f}
