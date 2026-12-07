// ---------- v0.26 BATCH: one formula over a whole ZIP, in the browser ----------
// Uses these app pieces. If any goes missing in a later build, the tab says so instead of half working.
(()=>{
const NEEDS={$:typeof $,library:typeof library,pool:typeof pool,canvas:typeof canvas,copy:typeof copy,download:typeof download,state:typeof state,
  validateFormula:typeof validateFormula,formulaProblem:typeof formulaProblem,authorizeSignature:typeof authorizeSignature,lookPayload:typeof lookPayload,signaturePayload:typeof signaturePayload,validPrint:typeof validPrint,fitRecipe:typeof fitRecipe,matchProxy:typeof matchProxy,detectTextScaled:typeof detectTextScaled,JSZip:typeof JSZip};
const missing=Object.keys(NEEDS).filter(k=>NEEDS[k]==='undefined');
const stats={renders:0,reused:0};window.ORBITAL_BATCH={missing,stats};
const el=id=>document.getElementById('bs'+id),say=s=>el('Status').textContent=s;
if(missing.length){say('Batch unavailable in this build: '+missing.join(', '));document.querySelectorAll('#batchStudio button,#batchStudio input,#batchStudio select').forEach(x=>x.disabled=true);return}

const MAX_ZIP=100*1024*1024,MAX_EXPANDED=200*1024*1024,MAX_ENTRIES=2000,MAX_PX=16e6,PROOF=6;
let zip=null,entries=[],imported=null,approved=false,running=false,pause=false,results=new Map(),rows=[],output=null,config='',filename='';
const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const formula=()=>el('Formula').value==='import'?imported:library[+el('Formula').value];
const selected=()=>entries.filter(e=>e.check?.checked);
// Same picks as the CLI --proof: evenly spaced through the eligible list.
const proofPicks=a=>{const n=Math.min(PROOF,a.length);return Array.from({length:n},(_,i)=>a[Math.floor(i*a.length/n)])};

function refresh(){const keep=el('Formula').value;el('Formula').replaceChildren();
  library.forEach((f,i)=>el('Formula').add(new Option(f.name,i)));if(imported)el('Formula').add(new Option(imported.name+' (imported)','import'));
  if([...el('Formula').options].some(o=>o.value===keep))el('Formula').value=keep;
  if(!el('Formula').options.length)el('Formula').add(new Option('No kept formulas yet',''));invalidate()}
function invalidate(){if(running)return;approved=false;rows=[];output=null;el('Run').disabled=true;el('Export').disabled=el('Receipt').disabled=true;el('Tiles').replaceChildren();el('Progress').value=0}
function lock(on){running=on;busy=on;if(on)cancelled=false;state();$('cancel').hidden=true;
  for(const k of ['Zip','Formula','Import','Mode','Guard','Proof'])el(k).disabled=on;
  el('Inventory').querySelectorAll('input').forEach(x=>x.disabled=on);el('Run').disabled=on||!approved;el('Pause').disabled=!on}

document.querySelector('.decktabs [data-tab="batch"]')?.addEventListener('click',()=>{if(!running)refresh()});
el('Formula').onchange=el('Mode').onchange=el('Guard').onchange=()=>{results.clear();invalidate()};
el('Import').onchange=async()=>{try{const f=JSON.parse(await el('Import').files[0].text());const why=formulaProblem(f);if(why)throw Error(why);
  imported=f;refresh();el('Formula').value='import';results.clear();invalidate();say('Formula loaded: '+f.name)}catch(e){say(e.message)}};

// Read the central directory ourselves first: refuse unsafe paths, encryption, split archives and zip bombs before JSZip touches it.
function inspect(raw){const dv=new DataView(raw);let end=-1;
  for(let i=raw.byteLength-22;i>=Math.max(0,raw.byteLength-65557);i--)if(dv.getUint32(i,true)===0x06054b50&&i+22+dv.getUint16(i+20,true)===raw.byteLength){end=i;break}
  if(end<0)throw Error('Not a ZIP file.');
  const count=dv.getUint16(end+10,true);let p=dv.getUint32(end+16,true),total=0;const names=new Set();
  if(count>MAX_ENTRIES)throw Error('ZIP limit: '+MAX_ENTRIES+' entries.');if(dv.getUint16(end+4,true)||dv.getUint16(end+6,true))throw Error('Split archives are not supported.');
  for(let i=0;i<count;i++){if(dv.getUint32(p,true)!==0x02014b50)throw Error('Damaged ZIP directory.');
    const n=dv.getUint16(p+28,true),x=dv.getUint16(p+30,true),c=dv.getUint16(p+32,true),name=new TextDecoder().decode(new Uint8Array(raw,p+46,n));
    if(names.has(name)||name.startsWith('/')||name.includes('\\')||name.split('/').includes('..')||/^[A-Za-z]:/.test(name))throw Error('Unsafe path in ZIP: '+name);
    if(dv.getUint16(p+8,true)&1)throw Error('Encrypted ZIP entries are not supported.');
    names.add(name);total+=dv.getUint32(p+24,true);if(total>MAX_EXPANDED)throw Error('Expanded ZIP limit: 200 MB.');p+=46+n+x+c}
  return count}
el('Zip').onchange=async()=>{results.clear();invalidate();zip=null;entries=[];el('Inventory').replaceChildren();
  try{const f=el('Zip').files[0];if(!f)return;if(f.size>MAX_ZIP)throw Error('ZIP limit: 100 MB.');filename=f.name;
    const raw=await f.arrayBuffer(),count=inspect(raw);zip=await JSZip.loadAsync(raw,{checkCRC32:true});entries=Object.values(zip.files);
    if(entries.length!==count)throw Error('ZIP entry count mismatch.');
    for(const e of entries){if(e.dir||!/\.(png|jpe?g)$/i.test(e.name)||/(^|\/)tv_banner\.png$/i.test(e.name))continue;
      const l=document.createElement('label'),c=document.createElement('input');c.type='checkbox';c.checked=true;c.onchange=()=>{invalidate();el('Count').textContent=selected().length+' images in '+entries.length+' files'};e.check=c;l.append(c,document.createTextNode(' '+e.name));el('Inventory').append(l)}
    el('Count').textContent=selected().length+' images in '+entries.length+' files';
    say(`${entries.length} files, ${selected().length} images to finish. Untick any you want left alone.`)}catch(e){zip=null;entries=[];say(e.message)}};

async function transform(e,f,mode,guard){
  const b=await e.async('uint8array'),source=await hash(b),key=source+'|'+config;
  if(results.has(key)){stats.reused++;return results.get(key)}stats.renders++;
  const mime=/\.png$/i.test(e.name)?'image/png':'image/jpeg';
  if(mime==='image/png'){if(b[0]!==137||b[1]!==80)throw Error('Not a PNG');const d=new DataView(b.buffer,b.byteOffset,b.byteLength);
    for(let p=8;p+12<=b.length;){const n=d.getUint32(p),t=String.fromCharCode(...b.subarray(p+4,p+8));if(t==='acTL')throw Error('Animated PNG left alone');p+=12+n}}
  else if(b[0]!==255||b[1]!==216)throw Error('Not a JPEG');
  const im=await createImageBitmap(new Blob([b],{type:mime})),w=im.width,h=im.height;
  if(w*h>MAX_PX){im.close();throw Error('Over 16 MP')}
  const c=canvas(w,h),ctx=c.getContext('2d');ctx.drawImage(im,0,0);im.close();
  const px=ctx.getImageData(0,0,w,h).data;let r=copy(f.recipe);
  if(mode==='matched'){const m=matchProxy(px,w,h);r=(await fitRecipe(r,f.print,m.px,m.w,m.h,(a,b,c,d)=>pool.renderInline(a,b,c,d))).recipe}
  const boxes=guard==='off'?[]:detectTextScaled(px,w,h,1024);
  const q=await pool.renderInline(px,w,h,r,{mode:guard,boxes});
  for(let i=3;i<q.length;i+=4)if(q[i]!==px[i])throw Error('Alpha changed');
  ctx.putImageData(new ImageData(q,w,h),0,0);
  const blob=await new Promise(ok=>c.toBlob(ok,mime,.95));if(!blob||blob.type!==mime)throw Error('This browser cannot encode '+mime);
  const verify=await createImageBitmap(blob);if(verify.width!==w||verify.height!==h){verify.close();throw Error('Size changed on encode')}
  const vc=canvas(w,h),vx=vc.getContext('2d');vx.drawImage(verify,0,0);verify.close();const alpha=vx.getImageData(0,0,w,h).data;
  for(let i=3;i<alpha.length;i+=4)if(alpha[i]!==px[i])throw Error('Alpha changed on encode');
  // Keep the finished file as a Blob: the browser can page it out, and the same Blob goes straight into the output ZIP.
  const v={blob,source,output:await hash(await blob.arrayBuffer()),recipe:r,boxes};results.set(key,v);return v}

function check(){if(busy&&!running)throw Error('Finish the current ORBITAL operation first.');const f=formula();
  if(!zip)throw Error('Choose a ZIP first.');if(!selected().length)throw Error('No images ticked.');
  if(!f)throw Error('Choose a kept formula or import one.');
  authorizeSignature(f,'batch',el('Mode').value,el('Guard').value);
  config=JSON.stringify([f.engine,f.recipe,f.print||null,el('Mode').value,el('Guard').value]);return f}

async function tile(e,v){const d=document.createElement('figure'),pair=document.createElement('div');
  for(const b of [new Blob([await e.async('uint8array')]),v.blob]){const i=document.createElement('img'),u=URL.createObjectURL(b);i.onload=i.onerror=()=>URL.revokeObjectURL(u);i.alt='';i.src=u;pair.append(i)}
  const cap=document.createElement('figcaption');cap.textContent=e.name;d.append(pair,cap);el('Tiles').append(d)}

el('Proof').onclick=async()=>{try{invalidate();const f=check();lock(true);pause=false;el('Tiles').hidden=false;
    for(const e of proofPicks(selected())){if(pause)break;say('Proof: '+e.name);await tile(e,await transform(e,f,el('Mode').value,el('Guard').value))}
    approved=!pause;say(approved?'Left is the original, right is finished. Happy? Approve to finish them all.':'Proof paused. Run it again to finish the proof.')}
  catch(e){say(e.message)}finally{if(running)lock(false)}};
el('Pause').onclick=()=>{pause=true;say('Pausing after this image...')};
el('Run').onclick=async()=>{try{const f=check();if(!approved)return;lock(true);pause=false;
    const a=selected(),dest=new JSZip();let done=0;rows=[];el('Progress').max=a.length;
    for(const e of entries){if(pause){say(`Paused at ${done} of ${a.length}. APPROVE again to carry on; finished images are not redone.`);return}
      const b=await e.async('uint8array');let v=b,status='preserved',error=null,r=null,out=null;const source=await hash(b);
      if(e.check?.checked){say(`${done+1} of ${a.length}: ${e.name}`);
        try{r=await transform(e,f,el('Mode').value,el('Guard').value);v=r.blob;out=r.output;status='processed'}catch(err){status='failed';error=err.message}
        el('Progress').value=++done}
      dest.file(e.name,v,{dir:e.dir,date:e.date,createFolders:false,unixPermissions:e.unixPermissions,dosPermissions:e.dosPermissions,comment:e.comment});
      rows.push({path:e.name,status,source,output:out||source,error,recipe:r?.recipe||null,boxes:r?.boxes||null})}
    say('Packing ZIP...');output=await dest.generateAsync({type:'blob',compression:'DEFLATE'});
    const check2=await JSZip.loadAsync(output,{checkCRC32:true});if(Object.keys(check2.files).length!==rows.length)throw Error('Output entry count mismatch.');
    for(const r of rows){const z=check2.file(r.path);if(z&&await hash(await z.async('uint8array'))!==r.output)throw Error('Output hash mismatch: '+r.path)}
    el('Export').disabled=el('Receipt').disabled=false;const n=s=>rows.filter(r=>r.status===s).length;
    say(`Done. ${n('processed')} finished, ${n('preserved')} left alone, ${n('failed')} failed (originals kept).`)}
  catch(e){output=null;say(e.message)}finally{if(running)lock(false)}};
el('Export').onclick=()=>{if(output)download(output,filename.replace(/\.zip$/i,'')+'-ORBITAL.zip')};
el('Receipt').onclick=async()=>{const f=formula(),[,,,mode,guard]=JSON.parse(config),enc=x=>new TextEncoder().encode(x);
  download(new Blob([JSON.stringify({tool:'orbital-batch-browser',look_id:await hash(enc(lookPayload(f))),signature_id:await hash(enc(signaturePayload(f))),engine:f.engine,formula:f.name,mode,guard,proof:false,files:rows},null,2)],{type:'application/json'}),filename.replace(/\.zip$/i,'')+'-ORBITAL.zip.json')};
refresh();say('Choose a ZIP and a formula.');
})();
