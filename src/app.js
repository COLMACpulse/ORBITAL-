// ORBITAL v0.19 app layer. Kernel: v9 path pixel-identical to v8; v10 path = phase 2 (capped speckle, weighted analog, contrast floor).
const $=id=>document.getElementById(id);
const DIRECTIONS=['Pigment','Silver','Warmth','Atmosphere','Engraving','Matte'];
const QUALITY={field:{size:128,per:3},studio:{size:160,per:6}};
const CARD=384,HERO=640;
const ENGINE_ID='__ENGINE_ID__',V9_ENGINE_ID='01d640e61ce8cb1a81fc2d3049a0e4d7f1cdfc8f225aad3632bb825427ddba85',KEY='orbital.formulas.v2',OLD_KEY='orbital.formulas.v1';
const WORKER_SRC=__WORKER_SRC__;

let source=null,base=null,selected=-1,recipes=[],showing=false,busy=false,cancelled=false,shareFile=null;
let trail=[],nodes=[],library=[],rejected=[],lastExport=null,heroCache=[],proxyInfo=null;
const copy=x=>JSON.parse(JSON.stringify(x));
const controls=()=>({grit:+$('grit').value,rpm:+$('rpm').value,pressure:+$('pressure').value,orbit:+$('orbit').value,passes:+$('passes').value,protect:$('protect').checked,mode:$('mode').value});
function status(s){$('status').textContent=s}
function canvas(w,h){let c=document.createElement('canvas');c.width=w;c.height=h;return c}
function scaled(src,n){let s=Math.min(1,n/Math.max(src.width,src.height)),c=canvas(Math.max(1,Math.round(src.width*s)),Math.max(1,Math.round(src.height*s)));c.getContext('2d').drawImage(src,0,0,c.width,c.height);return c}
function pixelsOf(c){return c.getContext('2d').getImageData(0,0,c.width,c.height).data}
function paint(cv,px,w,h){cv.width=w;cv.height=h;cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px),w,h),0,0)}
const tick=()=>new Promise(r=>setTimeout(r,0));

// ---------- worker pool: persistent, parallel, sources posted once per batch ----------
const pool={workers:[],idle:[],queue:[],pending:new Map(),sources:new Map(),seq:0,fallback:false,
  size(){let hc=navigator.hardwareConcurrency||4;return Math.min(4,Math.max(2,hc-1))},
  start(){if(this.workers.length||this.fallback)return;let url;
    try{url=URL.createObjectURL(new Blob([WORKER_SRC],{type:'text/javascript'}));
      for(let i=0;i<this.size();i++){let w=new Worker(url);w.onmessage=e=>this.done(w,e.data);w.onerror=e=>this.crash(w,e);this.workers.push(w);this.idle.push(w)}
    }catch(e){this.workers.forEach(w=>w.terminate());this.workers=[];this.idle=[];this.fallback=true}
    for(const [key,s] of this.sources)this.broadcast(key,s)},
  broadcast(key,s){for(const w of this.workers)w.postMessage({kind:'src',key,pixels:s.pixels,w:s.w,h:s.h})},
  setSource(key,pixels,w,h){let s={pixels:new Uint8ClampedArray(pixels),w,h};this.sources.set(key,s);if(!this.workers.length&&!this.fallback)this.start();else if(!this.fallback)this.broadcast(key,s)},
  render(key,rec,prio=1){return this.run({kind:'render',key,rec},prio)},
  renderInline(pixels,w,h,rec){return this.run({kind:'inline',pixels,w,h,rec},2)},
  run(msg,prio){if(cancelled)return Promise.reject(Error('Cancelled'));this.start();
    if(this.fallback)return this.mainThread(msg);
    return new Promise((resolve,reject)=>{let id=++this.seq;this.pending.set(id,{resolve,reject});this.queue.push({id,prio,msg});this.queue.sort((a,b)=>b.prio-a.prio||a.id-b.id);this.pump()})},
  pump(){while(this.idle.length&&this.queue.length){let w=this.idle.pop(),j=this.queue.shift();w.job=j.id;w.postMessage({...j.msg,id:j.id})}},
  done(w,d){let p=this.pending.get(d.id);this.pending.delete(d.id);w.job=null;this.idle.push(w);this.pump();if(!p)return;d.error?p.reject(Error(d.error)):p.resolve(d.pixels)},
  crash(w,e){e.preventDefault?.();let p=w.job!=null?this.pending.get(w.job):null;this.pending.delete(w.job);w.job=null;this.idle.push(w);this.pump();if(p)p.reject(Error(e.message||'Worker failed'))},
  async mainThread(msg){await tick();if(cancelled)throw Error('Cancelled');
    let s=msg.kind==='inline'?msg:this.sources.get(msg.key);
    if(s.w*s.h>640*640)throw Error('Workers unavailable in this browser; large render refused.');
    return processPixels(s.pixels,s.w,s.h,msg.rec)},
  cancel(){for(const w of this.workers)w.terminate();this.workers=[];this.idle=[];this.queue=[];
    for(const [,p] of this.pending)p.reject(Error('Cancelled'));this.pending.clear()}};

// ---------- stage, traits, cards ----------
function currentNode(){return nodes[selected]||null}
function syncStage(){let hero=$('hero'),cards=[...document.querySelectorAll('.card')];
  let cv=selected>=0&&!showing?(heroCache[selected]||cards[selected]?.querySelector('canvas')||base):base;
  $('count').textContent=recipes.length+' finishes';$('empty').hidden=!!cv;hero.hidden=!cv;
  $('dimensions').textContent=source?source.width+' × '+source.height:'No image loaded';
  $('stageTitle').textContent=selected>=0&&!showing?'FINISH '+String(selected+1).padStart(2,'0'):'01 / SOURCE';
  $('metrics').textContent=selected>=0&&!showing&&cards[selected]?[...cards[selected].querySelectorAll('p')].map(x=>x.textContent).join(' | '):'Original source stays untouched.';
  if(cv){hero.width=cv.width;hero.height=cv.height;hero.getContext('2d').drawImage(cv,0,0)}
  traits()}
function traits(){let box=$('traits');box.replaceChildren();let rec=recipes[selected];if(!rec||showing)return;
  let d=document.createElement('span');d.className='dir';d.textContent='Direction: '+DIRECTIONS[rec.direction];box.append(d);
  for(const o of rec.ops){let l=document.createElement('label'),c=document.createElement('input');c.type='checkbox';c.checked=o.lock;c.disabled=busy;
    c.onchange=()=>{if(busy){c.checked=o.lock;return}o.lock=c.checked;l.classList.toggle('locked',o.lock);record('lock',{id:nodes[selected]?.id,recipe:rec})};
    l.classList.toggle('locked',o.lock);l.append(c,names[o.id]);box.append(l)}
  let p=document.createElement('p');p.className='hint';p.textContent='Locked traits always carry into RESAND.';box.append(p)}
function state(){syncStage();$('cancel').hidden=!busy;
  for(const id of ['share','quick','quality','exportSize'])$(id).disabled=busy;
  for(const el of document.querySelectorAll('.controls input,.controls select'))el.disabled=busy;
  for(const id of ['spin','resand','compare','save','export'])$(id).disabled=busy||!source||(id!=='spin'&&selected<0);
  for(const id of ['file','camera','cameraButton','uploadButton','demo','load'])$(id).disabled=busy}
function clearShare(){shareFile=null;$('share').hidden=true}
function choose(i){if(!recipes[i])return;if(i!==selected)clearShare();selected=i;lastExport=null;
  if(nodes[i])record('select',{id:nodes[i].id,recipe:recipes[i]});showing=false;$('compare').textContent='SHOW ORIGINAL';
  document.querySelectorAll('.card').forEach((el,j)=>el.classList.toggle('active',i===j));state();upgradeHero(i)}
async function upgradeHero(i){if(heroCache[i]||!base)return;let rec=recipes[i];
  try{let px=await pool.render('hero',rec,3);if(recipes[i]!==rec)return;let cv=canvas(base.width,base.height);paint(cv,px,base.width,base.height);heroCache[i]=cv;if(selected===i&&!showing)syncStage()}catch(e){}}
function cardShell(i){let el=document.createElement('article');el.className='card';el.tabIndex=0;
  let slot=document.createElement('div');slot.className='slot';slot.textContent='Sanding…';el.append(slot);
  let t=document.createElement('h3');t.textContent='FINISH '+String(i+1).padStart(2,'0');el.append(t);
  el.onclick=()=>choose(i);el.onkeydown=e=>{if(e.target===el&&(e.key==='Enter'||e.key===' ')){e.preventDefault();choose(i)}};
  $('grid').append(el);return el}
function cardFill(el,rec,assessment,px,w,h){let cv=canvas(w,h);paint(cv,px,w,h);el.querySelector('.slot').replaceWith(cv);
  let p=document.createElement('p');p.textContent=`${rec.controls.mode} · ${DIRECTIONS[rec.direction]} · ${rec.ops.length} treatments`;el.append(p);
  if(assessment){let q=document.createElement('p');q.textContent=`${assessment.qualified?'Gate pass':'Best available / below gate'} · separation ${(assessment.distance*100).toFixed(1)}% · new clipping ${(assessment.m.clip*100).toFixed(1)}% · edge change ${assessment.m.edge.toFixed(2)} · speckle ${assessment.m.speckle.toFixed(2)} · contrast kept ${(assessment.m.contrast*100).toFixed(0)}%`;el.append(q)}
  let det=document.createElement('details'),sum=document.createElement('summary');sum.textContent='Treatments';det.append(sum);
  let ul=document.createElement('p');ul.textContent=rec.ops.map(o=>names[o.id]+(o.lock?' (locked)':'')).join(', ');det.append(ul);det.onclick=e=>e.stopPropagation();el.append(det)}

// ---------- intake ----------
function setup(img,w,h){if(w*h>24000000||Math.max(w,h)>8192)throw Error('Source exceeds 24 MP / 8192 px safety limit. Resize a copy first.');
  clearShare();trail=[];nodes=[];lastExport=null;heroCache=[];
  source=canvas(w,h);source.getContext('2d').drawImage(img,0,0,w,h);base=scaled(source,HERO);
  $('original').width=base.width;$('original').height=base.height;$('original').getContext('2d').drawImage(base,0,0);
  pool.setSource('hero',pixelsOf(base),base.width,base.height);
  let card=scaled(base,CARD);pool.setSource('card',pixelsOf(card),card.width,card.height);
  proxyInfo=null;recipes=[];selected=-1;$('grid').replaceChildren();showing=false;$('compare').textContent='SHOW ORIGINAL';
  status(`${w} × ${h} loaded. Ready to spin.`);state()}
async function intake(input){let f=input.files[0];if(!f||busy)return;busy=true;state();let url;
  try{status('Loading image…');url=URL.createObjectURL(f);let im=new Image();im.src=url;await im.decode();setup(im,im.naturalWidth,im.naturalHeight)}
  catch(e){status('Image could not be loaded: '+e.message)}finally{if(url)URL.revokeObjectURL(url);input.value='';busy=false;state()}}
$('file').onchange=()=>intake($('file'));$('camera').onchange=()=>intake($('camera'));
$('cameraButton').onclick=()=>$('camera').click();$('uploadButton').onclick=()=>$('file').click();
$('demo').onclick=()=>{let c=canvas(960,640),x=c.getContext('2d'),g=x.createLinearGradient(0,0,0,640);g.addColorStop(0,'#6d9cae');g.addColorStop(1,'#f0bc83');x.fillStyle=g;x.fillRect(0,0,960,640);x.fillStyle='#ffdf9c';x.beginPath();x.arc(700,190,75,0,7);x.fill();
  for(let j=0;j<4;j++){x.fillStyle=['#687b82','#4e6265','#344b49','#263d36'][j];x.beginPath();x.moveTo(0,640);for(let i=0;i<=960;i+=80)x.lineTo(i,310+j*70+Math.sin(i*.012+j*2)*70);x.lineTo(960,640);x.fill()}setup(c,960,640)};
for(const [id,out] of [['rpm','rv'],['pressure','pv'],['orbit','ov']])$(id).oninput=()=>$(out).value=$(id).value;

// ---------- batch: render all candidates in parallel, select in order, cards stream in ----------
async function batch(parent=null,imported=null,replayParent=null){if(busy||!source)return;
  let parentNode=replayParent||(parent?currentNode():null);let t0=performance.now();
  nodes=[];lastExport=null;cancelled=false;clearShare();busy=true;recipes=[];heroCache=[];selected=-1;showing=false;
  $('compare').textContent='SHOW ORIGINAL';$('grid').replaceChildren();state();
  let fallback=0,retries=0;
  try{let q=QUALITY[$('quality').value]||QUALITY.studio,gate=!imported&&$('diverse').checked;
    if(!proxyInfo||proxyInfo.size!==q.size){let pc=scaled(base,q.size);proxyInfo={size:q.size,pixels:pixelsOf(pc),w:pc.width,h:pc.height};pool.setSource('proxy',proxyInfo.pixels,pc.width,pc.height)}
    let plan=directionPlan(parent),count=imported?1:6;
    let make=i=>{let s=seed(),c=controls();if($('wild').checked){let r=rng(s^12345);c={...c,grit:[2000,1000,600,320,120,40][Math.floor(r()*6)],rpm:2+Math.floor(r()*11),pressure:35+Math.floor(r()*66),orbit:Math.floor(r()*101),passes:1+Math.floor(r()*3)}}return recipe(s,c,parent,plan[i])};
    let slots=[];for(let i=0;i<count;i++){let cands=gate?Array.from({length:q.per},()=>make(i)):[];let renders=cands.map(r=>pool.render('proxy',r,1));renders.forEach(p=>p.catch(()=>{}));slots.push({cands,renders})}
    let accepted=[],cardJobs=[];let cs=pool.sources.get('card');
    for(let i=0;i<count;i++){status(`Sanding ${i+1} / ${count}…`);let el=cardShell(i);let assessment=null,rec;
      if(gate){let px=await Promise.all(slots[i].renders),list=slots[i].cands.map((r,k)=>({rec:r,pixels:px[k]}));assessment=selectRendered(proxyInfo.pixels,proxyInfo.w,proxyInfo.h,list,accepted);
      for(let round=0;!assessment.qualified&&round<2;round++){let more=Array.from({length:q.per},()=>make(i)),mpx=await Promise.all(more.map(r=>pool.render('proxy',r,2)));list=list.concat(more.map((r,k)=>({rec:r,pixels:mpx[k]})));assessment=selectRendered(proxyInfo.pixels,proxyInfo.w,proxyInfo.h,list,accepted);retries++}
        accepted.push(assessment.pixels);if(!assessment.qualified)fallback++;rec=assessment.rec}
      else rec=imported?canon(imported):make(i);
      recipes.push(rec);nodes.push(newNode(rec,parentNode,imported?'import':parent?'resand':'spin'));
      cardJobs.push(pool.render('card',rec,2).then(px=>{cardFill(el,rec,assessment,px,cs.w,cs.h);if(selected<0)choose(i);else if(selected===i)syncStage()}));cardJobs[cardJobs.length-1].catch(()=>{})}
    await Promise.all(cardJobs);if(selected<0)choose(0);
    status(`Done in ${((performance.now()-t0)/1000).toFixed(1)} s. ${fallback?fallback+' finish(es) below the gate; best available shown. ':''}Lock traits, then RESAND.`)}
  catch(e){if(recipes.length&&selected<0)choose(0);status(e.message)}
  finally{busy=false;state()}}
$('spin').onclick=()=>batch();$('resand').onclick=()=>batch(recipes[selected]);
$('cancel').onclick=()=>{cancelled=true;pool.cancel()};
$('compare').onclick=()=>{showing=!showing;$('compare').textContent=showing?'SHOW FINISHES':'SHOW ORIGINAL';syncStage()};
$('quick').onclick=()=>{let on=document.querySelector('main').classList.toggle('quick');$('quick').textContent='ONE TOUCH: '+(on?'ON':'OFF')};
$('share').onclick=async()=>{try{if(shareFile&&navigator.canShare?.({files:[shareFile]}))await navigator.share({files:[shareFile]});else if(shareFile)download(shareFile,shareFile.name)}catch(e){status(e.message)}};
if(matchMedia('(max-width:760px)').matches){$('quality').value='field';$('quick').click()}else $('exportSize').value='0';

// ---------- recipes, export ----------
function download(blob,name){let url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)}
$('save').onclick=()=>download(new Blob([JSON.stringify(recipes[selected],null,2)],{type:'application/json'}),'orbital-recipe.json');
$('load').onclick=()=>$('recipefile').click();
function valid(r){let c=r?.controls;return (r?.version===9||r?.version===10)&&Number.isInteger(r.direction)&&r.direction>=0&&r.direction<6&&Number.isInteger(r.seed)&&r.seed>=0&&r.seed<=4294967295&&c&&Object.hasOwn(profiles,c.mode)&&typeof c.protect==='boolean'
  &&[2000,1000,600,320,120,40].includes(c.grit)&&[['rpm',1,12],['pressure',0,100],['orbit',0,100],['passes',1,3]].every(([k,a,b])=>Number.isInteger(c[k])&&c[k]>=a&&c[k]<=b)
  &&Array.isArray(r.ops)&&r.ops.length>=1&&r.ops.length<=12&&new Set(r.ops.map(o=>o.id)).size===r.ops.length
  &&r.ops.every(o=>Number.isInteger(o.id)&&o.id>=0&&o.id<48&&Number.isFinite(o.a)&&Math.abs(o.a)<=1&&Number.isFinite(o.phase)&&Math.abs(o.phase)<=7&&Number.isInteger(o.seed)&&o.seed>=0&&o.seed<=4294967295&&typeof o.lock==='boolean')}
const OLD_MSG='Made with v0.17 or earlier. Open it in boneyard/orbital-v0.17.html.';
$('recipefile').onchange=async()=>{try{if(!source)throw Error('Load a source image first.');let r=JSON.parse(await $('recipefile').files[0].text());
  if(r?.version>=1&&r.version<=8)throw Error(OLD_MSG);if(!valid(r))throw Error('Invalid recipe');await batch(null,r)}catch(e){status(e.message)}finally{$('recipefile').value=''}};
$('export').onclick=async()=>{if(selected<0)return;cancelled=false;clearShare();busy=true;state();
  try{status('Rendering PNG…');await tick();let limit=+$('exportSize').value,out=limit?scaled(source,limit):scaled(source,Math.max(source.width,source.height));
    let px=await pool.renderInline(pixelsOf(out),out.width,out.height,recipes[selected]);paint(out,px,out.width,out.height);
    try{lastExport={width:out.width,height:out.height,sha256:await digest(px)};record('export',{id:currentNode()?.id,...lastExport})}catch(e){lastExport=null}
    let blob=await new Promise(r=>out.toBlob(r,'image/png'));if(cancelled)throw Error('Cancelled');if(!blob)throw Error('PNG encoding failed');
    let name=`orbital-finish-${recipes[selected].seed}.png`;shareFile=new File([blob],name,{type:'image/png'});$('share').hidden=false;
    if(!navigator.canShare?.({files:[shareFile]}))download(blob,name);status(`PNG ready: ${out.width} × ${out.height}. Use SHARE / SAVE IMAGE.`)}
  catch(e){status(e.message)}finally{busy=false;state()}};

// ---------- lineage + library ----------
async function digest(bytes){if(!crypto.subtle)throw Error('SHA-256 requires HTTPS or a trusted local browser context');return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')}
async function fingerprint(c){return {width:c.width,height:c.height,sha256:await digest(pixelsOf(c))}}
function record(type,data){trail.push({type,at:new Date().toISOString(),...copy(data)})}
function newNode(rec,parent,kind){let n={id:crypto.getRandomValues(new Uint32Array(4)).join('-'),parent:parent?.id||null,kind,recipe:copy(rec)};trail.push({type:'candidate',...copy(n)});return n}
function validateFormula(f){return f?.schema==='orbital-formula/2'&&(f.engine===ENGINE_ID||(f.engine===V9_ENGINE_ID&&f.recipe?.version===9))&&valid(f.recipe)&&typeof f.name==='string'&&f.source&&/^[a-f0-9]{64}$/.test(f.source.sha256)&&Number.isInteger(f.source.width)&&Number.isInteger(f.source.height)&&Array.isArray(f.trail)}
function persist(){try{localStorage.setItem(KEY,JSON.stringify([...library,...rejected]));return true}catch(e){return false}}
function loadLibrary(){try{let raw=JSON.parse(localStorage.getItem(KEY)||'[]');library=raw.filter(validateFormula);rejected=raw.filter(f=>!validateFormula(f))}catch(e){library=[];rejected=[]}
  let old=0;try{old=(JSON.parse(localStorage.getItem(OLD_KEY)||'[]')||[]).length}catch(e){}return old}
function refreshLibrary(){let el=$('formulaList');el.replaceChildren();library.forEach((f,i)=>{let o=document.createElement('option');o.value=i;o.textContent=f.name+' · '+DIRECTIONS[f.recipe.direction];el.append(o)});refreshSignature()}
async function captureFormula(){if(busy||selected<0)return;busy=true;state();
  try{let name=$('formulaName').value.trim()||'Finish '+recipes[selected].seed,cardCv=document.querySelectorAll('.card')[selected]?.querySelector('canvas');if(!cardCv)throw Error('Wait for this finish to render.');
    let f={schema:'orbital-formula/2',engine:recipes[selected].version===9?V9_ENGINE_ID:ENGINE_ID,name,source:await fingerprint(source),recipe:copy(recipes[selected]),node:copy(currentNode()),trail:copy(trail),preview:await fingerprint(cardCv),export:copy(lastExport)};
    f.thumbnail=cardCv.toDataURL('image/jpeg',.55);library.push(f);let saved=persist();refreshLibrary();$('formulaList').value=library.length-1;signatureDetail();
    download(new Blob([JSON.stringify(f,null,2)],{type:'application/json'}),'orbital-formula-'+f.recipe.seed+'.json');
    status(saved?'Kept. Saved in this browser and downloaded.':'Downloaded. Browser storage is full or unavailable.')}
  catch(e){status(e.message)}finally{busy=false;state()}}
async function applyFormula(f,transfer){if(busy||!source)return;
  try{if(!validateFormula(f))throw Error(f?.schema==='orbital-formula/1'?OLD_MSG:'Select a saved formula first.');
    let fp=await fingerprint(source),same=fp.sha256===f.source.sha256&&fp.width===f.source.width&&fp.height===f.source.height;
    if(!same&&!transfer)throw Error('Source mismatch. Use TRANSFER for a different image.');
    if(same)trail=copy(f.trail);else record('transfer',{from:f.source,origin:f.node});
    await batch(null,copy(f.recipe),same?f.node:null);
    if(same&&recipes.length){let actual=await fingerprint(document.querySelectorAll('.card')[0].querySelector('canvas'));
      status(actual.sha256===f.preview?.sha256&&actual.width===f.preview.width&&actual.height===f.preview.height?'Preview reproduction: SHA-256 MATCH':'Preview differs; exact reproduction not verified.')}}
  catch(e){status(e.message)}}

const oldCount=loadLibrary();
const sig=document.createElement('section');sig.className='panel';
sig.innerHTML=`<div class="panelhead"><h2>YOUR CREATIVE SIGNATURE</h2><small id="signatureCount"></small></div><p>Breed it. Keep it. Put it on any image.</p><div class="row"><input id="formulaName" placeholder="Name this finish" maxlength="100"><button id="signatureKeep" class="primary">KEEP SELECTED FINISH</button><input id="signatureSearch" placeholder="Find a formula" aria-label="Find a formula"></div><div id="signatureGrid"></div><p id="signatureDetail"></p><div class="row"><button id="signatureRename">RENAME</button><button id="signatureDelete">REMOVE</button><button id="signatureBranch">RESTORE FOR RESAND</button></div><p id="oldNote"></p><p>Keep original images and JSON backups. Thumbnails are previews, not artwork.</p>`;
const panel=document.createElement('section');panel.className='panel';
panel.innerHTML=`<h2>FORMULA VAULT / LINEAGE</h2><select id="formulaList" aria-label="Saved formulas"></select><button id="vaultReplay">REPRODUCE</button><button id="vaultTransfer">TRANSFER</button><button id="vaultImport">IMPORT FORMULA</button><input type="file" id="vaultFile" accept=".json" hidden><button id="vaultBackup">BACKUP LIBRARY</button><button id="vaultTrail">EXPORT LINEAGE</button><p>Reproduce needs the same source image and checks the preview hash. Transfer puts the recipe on another image.</p>`;
document.querySelector('main').append(sig,panel);
const rowStyle=document.createElement('style');rowStyle.textContent='.row{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}.row>*{flex:1;min-width:120px}#formulaName,#signatureSearch{background:#111;color:#fff;border:1px solid #555;padding:10px;border-radius:5px}';document.head.append(rowStyle);
function refreshSignature(){const grid=$('signatureGrid');if(!grid)return;grid.replaceChildren();let term=$('signatureSearch').value.toLowerCase();
  library.forEach((f,i)=>{if(!f.name.toLowerCase().includes(term))return;const item=document.createElement('button');item.className='signatureTile';
    if(typeof f.thumbnail==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f.thumbnail)){const img=document.createElement('img');img.src=f.thumbnail;img.alt='Saved finish preview';item.append(img)}
    const n=document.createElement('strong');n.textContent=f.name;item.append(n);const m=document.createElement('small');m.textContent=DIRECTIONS[f.recipe.direction]+' · '+f.recipe.ops.length+' treatments';item.append(m);
    item.onclick=()=>{$('formulaList').value=i;signatureDetail()};grid.append(item)});
  $('signatureCount').textContent=library.length+' kept';signatureDetail()}
function signatureDetail(){const f=library[$('formulaList').value];$('signatureDetail').textContent=f?f.name+' · '+f.trail.filter(e=>e.type==='select').length+' recorded selections · source '+f.source.width+' × '+f.source.height:'Select a kept finish.'}
$('oldNote').textContent=oldCount?`${oldCount} formula(s) from v0.17 or earlier are untouched in this browser. Open boneyard/orbital-v0.17.html to use them.`:'';
$('signatureKeep').onclick=()=>{if(selected<0||busy){status('Select a finish first.');return}captureFormula()};
$('signatureSearch').oninput=refreshSignature;$('formulaList').onchange=signatureDetail;
$('signatureRename').onclick=()=>{if(busy)return;let i=+$('formulaList').value,f=library[i];if(!f)return;let n=prompt('Formula name',f.name);
  if(n&&n.trim()){f.name=n.trim().slice(0,100);let ok=persist();refreshLibrary();$('formulaList').value=i;signatureDetail();status(ok?'Renamed.':'Renamed in memory only. Back up the library.')}};
$('signatureDelete').onclick=()=>{if(busy)return;let i=+$('formulaList').value;if(!library[i]||!confirm('Remove this formula from this browser? Downloaded copies are unaffected.'))return;
  library.splice(i,1);let ok=persist();refreshLibrary();status(ok?'Removed from this browser.':'Removed in memory only.')};
$('signatureBranch').onclick=()=>applyFormula(library[$('formulaList').value],false);
$('vaultReplay').onclick=()=>applyFormula(library[$('formulaList').value],false);
$('vaultTransfer').onclick=()=>applyFormula(library[$('formulaList').value],true);
$('vaultImport').onclick=()=>$('vaultFile').click();
$('vaultFile').onchange=async()=>{try{let f=JSON.parse(await $('vaultFile').files[0].text()),items=Array.isArray(f)?f:[f];
  if(items.some(x=>x?.schema==='orbital-formula/1'))throw Error(OLD_MSG);if(!items.length||!items.every(validateFormula))throw Error('Invalid or incompatible formula');
  library.push(...items);let ok=persist();refreshLibrary();status(ok?'Library imported.':'Imported in memory only; storage unavailable.')}catch(e){status(e.message)}finally{$('vaultFile').value=''}};
$('vaultBackup').onclick=()=>download(new Blob([JSON.stringify(library,null,2)],{type:'application/json'}),'orbital-library.json');
$('vaultTrail').onclick=async()=>{try{if(!source)throw Error('Load a source image first.');download(new Blob([JSON.stringify({engine:ENGINE_ID,source:await fingerprint(source),trail},null,2)],{type:'application/json'}),'orbital-lineage.json')}catch(e){status(e.message)}};
refreshLibrary();state();
