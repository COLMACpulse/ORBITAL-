// ORBITAL v0.22 app layer (studio layout + direction lock + text guard + look match). Kernel: v9 path pixel-identical to v8; v10 path = phase 2 (capped speckle, weighted analog, contrast floor).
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
const lbl=id=>{const e=$(id);return e.querySelector('.lbl')||e};
const pool={workers:[],idle:[],queue:[],pending:new Map(),sources:new Map(),seq:0,fallback:false,
  size(){let hc=navigator.hardwareConcurrency||4;return Math.min(4,Math.max(2,hc-1))},
  start(){if(this.workers.length||this.fallback)return;let url;
    try{url=URL.createObjectURL(new Blob([WORKER_SRC],{type:'text/javascript'}));
      for(let i=0;i<this.size();i++){let w=new Worker(url);w.onmessage=e=>this.done(w,e.data);w.onerror=e=>this.crash(w,e);this.workers.push(w);this.idle.push(w)}
    }catch(e){this.workers.forEach(w=>w.terminate());this.workers=[];this.idle=[];this.fallback=true}
    for(const [key,s] of this.sources)this.broadcast(key,s)},
  broadcast(key,s){for(const w of this.workers)w.postMessage({kind:'src',key,pixels:s.pixels,w:s.w,h:s.h})},
  setSource(key,pixels,w,h){let s={pixels:new Uint8ClampedArray(pixels),w,h};this.sources.set(key,s);if(!this.workers.length&&!this.fallback)this.start();else if(!this.fallback)this.broadcast(key,s)},
  render(key,rec,prio=1,g=null){return this.run({kind:'render',key,rec,guard:g},prio)},
  renderInline(pixels,w,h,rec,g=null){return this.run({kind:'inline',pixels,w,h,rec,guard:g},2)},
  run(msg,prio){if(cancelled)return Promise.reject(Error('Cancelled'));this.start();
    if(this.fallback)return this.mainThread(msg);
    return new Promise((resolve,reject)=>{let id=++this.seq;this.pending.set(id,{resolve,reject});this.queue.push({id,prio,msg});this.queue.sort((a,b)=>b.prio-a.prio||a.id-b.id);this.pump()})},
  pump(){while(this.idle.length&&this.queue.length){let w=this.idle.pop(),j=this.queue.shift();w.job=j.id;w.postMessage({...j.msg,id:j.id})}},
  done(w,d){let p=this.pending.get(d.id);this.pending.delete(d.id);w.job=null;this.idle.push(w);this.pump();if(!p)return;d.error?p.reject(Error(d.error)):p.resolve(d.pixels)},
  crash(w,e){e.preventDefault?.();let p=w.job!=null?this.pending.get(w.job):null;this.pending.delete(w.job);w.job=null;this.idle.push(w);this.pump();if(p)p.reject(Error(e.message||'Worker failed'))},
  async mainThread(msg){await tick();if(cancelled)throw Error('Cancelled');
    let s=msg.kind==='inline'?msg:this.sources.get(msg.key);
    if(s.w*s.h>640*640)throw Error('Workers unavailable in this browser; large render refused.');
    let px=processPixels(s.pixels,s.w,s.h,msg.rec);return msg.guard&&msg.guard.mode!=='off'?applyGuard(s.pixels,px,s.w,s.h,msg.guard):px},
  cancel(){for(const w of this.workers)w.terminate();this.workers=[];this.idle=[];this.queue=[];
    for(const [,p] of this.pending)p.reject(Error('Cancelled'));this.pending.clear()}};

// ---------- stage, traits, cards ----------
function currentNode(){return nodes[selected]||null}
function syncStage(){let hero=$('hero'),sv=$('srcView'),cards=[...document.querySelectorAll('.card')];
  if(base){sv.width=base.width;sv.height=base.height;sv.getContext('2d').drawImage(base,0,0)}sv.hidden=!base;$('empty').hidden=!!base;
  let cv=selected>=0?(showing?base:(heroCache[selected]||cards[selected]?.querySelector('canvas')||null)):(editMode&&base?base:null);
  if(tune&&tune.cv&&selected===tune.i&&!showing)cv=tune.cv;
  $('count').textContent=recipes.length+' finishes';hero.hidden=!cv;
  $('dimensions').textContent=source?source.width+' × '+source.height:'No image loaded';
  $('stageTitle').textContent=selected>=0?(showing?'ORIGINAL':'FINISH '+(selected+1)+' of '+recipes.length):'FINISH';
  let ps=selected>=0&&!showing&&cards[selected]?[...cards[selected].querySelectorAll('p')].map(x=>x.textContent):null;$('metrics').textContent=ps&&ps.length?ps[0]+(ps[1]&&ps.length>2?' · '+ps[1].split(' · ')[0]:''):'Original source stays untouched.';$('metrics').title=ps?ps.join('\n'):'';
  if(cv){hero.width=cv.width;hero.height=cv.height;hero.getContext('2d').drawImage(cv,0,0)}
  traits();dirButtons();drawBoxes()}
function traits(){let box=$('traits');box.replaceChildren();let rec=recipes[selected];if(!rec||showing)return;
  let d=document.createElement('span');d.className='dir';d.textContent='Direction: '+DIRECTIONS[rec.direction];box.append(d);
  for(const o of rec.ops){let l=document.createElement('label'),c=document.createElement('input');c.type='checkbox';c.checked=o.lock;c.disabled=busy;
    c.onchange=()=>{if(busy){c.checked=o.lock;return}o.lock=c.checked;l.classList.toggle('locked',o.lock);record('lock',{id:nodes[selected]?.id,recipe:rec})};
    l.classList.toggle('locked',o.lock);l.append(c,names[o.id]);box.append(l)}
  let p=document.createElement('p');p.className='hint';p.textContent='Locked traits always carry into RESAND.';box.append(p)}
function state(){document.body.classList.toggle('nosrc',!source);syncStage();$('cancel').hidden=!busy;
  for(const id of ['share','quick','quality','exportSize'])$(id).disabled=busy;
  for(const el of document.querySelectorAll('.controls-panel input,.controls-panel select,#modeSeg button,#dirs button'))el.disabled=busy;
  for(const id of ['keepMain','navKeep','signatureKeep','prevFin','nextFin'])$(id).disabled=busy||selected<0;$('navSpin').disabled=busy||!source;$('navResand').disabled=busy||selected<0;
  for(const id of ['spin','resand','compare','save','export'])$(id).disabled=busy||!source||(id!=='spin'&&selected<0);
  for(const id of ['file','camera','cameraButton','uploadButton','demo','load'])$(id).disabled=busy}
function clearShare(){shareFile=null;$('share').hidden=true}
function choose(i){if(!recipes[i])return;if(i!==selected)clearShare();selected=i;lastExport=null;
  if(nodes[i])record('select',{id:nodes[i].id,recipe:recipes[i]});showing=false;lbl('compare').textContent='SHOW ORIGINAL';
  document.querySelectorAll('.card').forEach((el,j)=>el.classList.toggle('active',i===j));setControlsFrom(recipes[i]);state();upgradeHero(i)}
async function upgradeHero(i){if(heroCache[i]||!base)return;let rec=recipes[i];
  try{let px=await pool.render('hero',rec,3,batchGuard);if(recipes[i]!==rec)return;let cv=canvas(base.width,base.height);paint(cv,px,base.width,base.height);heroCache[i]=cv;if(selected===i&&!showing)syncStage()}catch(e){}}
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
  proxyInfo=null;guard.boxes=[];detected=false;if(guard.mode!=='off')setTimeout(()=>findText(),0);recipes=[];selected=-1;$('grid').replaceChildren();showing=false;lbl('compare').textContent='SHOW ORIGINAL';
  status(`${w} × ${h} loaded. Ready to spin.`);state()}
async function intake(input){let f=input.files[0];if(!f||busy)return;busy=true;state();let url;
  try{status('Loading image…');url=URL.createObjectURL(f);let im=new Image();im.src=url;await im.decode();setup(im,im.naturalWidth,im.naturalHeight)}
  catch(e){status('Image could not be loaded: '+e.message)}finally{if(url)URL.revokeObjectURL(url);input.value='';busy=false;state()}}
$('file').onchange=()=>intake($('file'));$('camera').onchange=()=>intake($('camera'));
$('cameraButton').onclick=()=>$('camera').click();$('uploadButton').onclick=()=>$('file').click();
// click or drop on the source panel (and on the finish panel before anything is loaded)
const pickFile=()=>{if(!busy)$('file').click()};
$('srcDrop').onclick=pickFile;$('srcDrop').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pickFile()}};
$('hero').parentElement.addEventListener('click',e=>{if(!source&&!e.target.closest('button'))pickFile()});
for(const v of document.querySelectorAll('.view')){v.addEventListener('dragover',e=>{if([...e.dataTransfer.types].includes('Files')){e.preventDefault();v.classList.add('drop')}});
  v.addEventListener('dragleave',()=>v.classList.remove('drop'));
  v.addEventListener('drop',e=>{e.preventDefault();v.classList.remove('drop');const f=e.dataTransfer.files;if(f&&f.length&&f[0].type.startsWith('image/'))intake({files:f,value:''})})}
addEventListener('dragover',e=>e.preventDefault());addEventListener('drop',e=>e.preventDefault());
$('demo').onclick=()=>{let c=canvas(960,640),x=c.getContext('2d'),g=x.createLinearGradient(0,0,0,640);g.addColorStop(0,'#6d9cae');g.addColorStop(1,'#f0bc83');x.fillStyle=g;x.fillRect(0,0,960,640);x.fillStyle='#ffdf9c';x.beginPath();x.arc(700,190,75,0,7);x.fill();
  for(let j=0;j<4;j++){x.fillStyle=['#687b82','#4e6265','#344b49','#263d36'][j];x.beginPath();x.moveTo(0,640);for(let i=0;i<=960;i+=80)x.lineTo(i,310+j*70+Math.sin(i*.012+j*2)*70);x.lineTo(960,640);x.fill()}setup(c,960,640)};
for(const [id,out] of [['rpm','rv'],['pressure','pv'],['orbit','ov']])$(id).oninput=()=>$(out).value=$(id).value;

// ---------- batch: render all candidates in parallel, select in order, cards stream in ----------
async function batch(parent=null,imported=null,replayParent=null){if(busy||!source)return;
  let parentNode=replayParent||(parent?currentNode():null);let t0=performance.now();
  nodes=[];lastExport=null;cancelled=false;clearShare();busy=true;recipes=[];heroCache=[];selected=-1;showing=false;
  lbl('compare').textContent='SHOW ORIGINAL';$('grid').replaceChildren();state();
  let fallback=0,retries=0;batchGuard=guardSnap();
  try{let q=QUALITY[$('quality').value]||QUALITY.studio,gate=!imported&&$('diverse').checked;
    if(!proxyInfo||proxyInfo.size!==q.size){let pc=scaled(base,q.size);proxyInfo={size:q.size,pixels:pixelsOf(pc),w:pc.width,h:pc.height};pool.setSource('proxy',proxyInfo.pixels,pc.width,pc.height)}
    let list=Array.isArray(imported)?imported:imported?[imported]:null,plan=dirLock==null?directionPlan(parent):[0,1,2,3,4,5].map(()=>dirLock),count=list?list.length:6;
    let make=i=>{let s=seed(),c=controls();if($('wild').checked){let r=rng(s^12345);c={...c,grit:[2000,1000,600,320,120,40][Math.floor(r()*6)],rpm:2+Math.floor(r()*11),pressure:35+Math.floor(r()*66),orbit:Math.floor(r()*101),passes:1+Math.floor(r()*3)}}return recipe(s,c,parent,plan[i])};
    let slots=[];for(let i=0;i<count;i++){let cands=gate?Array.from({length:q.per},()=>make(i)):[];let renders=cands.map(r=>pool.render('proxy',r,1));renders.forEach(p=>p.catch(()=>{}));slots.push({cands,renders})}
    let accepted=[],cardJobs=[];let cs=pool.sources.get('card');
    for(let i=0;i<count;i++){status(`Sanding ${i+1} / ${count}…`);let el=cardShell(i);if(cardTags&&cardTags[i]){const [lab,pct]=cardTags[i].split('|'),t=el.querySelector('h3');t.textContent=lab;t.classList.add('tag');if(pct){const b=document.createElement('span');b.className='pct';b.textContent=pct+'%';b.title='Match to the kept look';el.append(b)}}let assessment=null,rec;
      if(gate){let px=await Promise.all(slots[i].renders),list=slots[i].cands.map((r,k)=>({rec:r,pixels:px[k]}));assessment=selectRendered(proxyInfo.pixels,proxyInfo.w,proxyInfo.h,list,accepted);
      for(let round=0;!assessment.qualified&&round<2;round++){let more=Array.from({length:q.per},()=>make(i)),mpx=await Promise.all(more.map(r=>pool.render('proxy',r,2)));list=list.concat(more.map((r,k)=>({rec:r,pixels:mpx[k]})));assessment=selectRendered(proxyInfo.pixels,proxyInfo.w,proxyInfo.h,list,accepted);retries++}
        accepted.push(assessment.pixels);if(!assessment.qualified)fallback++;rec=assessment.rec}
      else rec=list?canon(list[i]):make(i);
      recipes.push(rec);nodes.push(newNode(rec,parentNode,list?(cardTags?'transfer':'import'):parent?'resand':'spin'));
      cardJobs.push(pool.render('card',rec,2,batchGuard).then(px=>{cardFill(el,rec,assessment,px,cs.w,cs.h);if(selected<0)choose(i);else if(selected===i)syncStage()}));cardJobs[cardJobs.length-1].catch(()=>{})}
    await Promise.all(cardJobs);if(selected<0)choose(0);
    if(cardTags){cardTags=null;status(transferNote);return}
    status(`Done in ${((performance.now()-t0)/1000).toFixed(1)} s. ${dirLock!=null&&!imported?'Locked to '+DIRECTIONS[dirLock]+'. ':''}${fallback?fallback+' finish(es) below the gate; best available shown. ':''}Lock traits, then RESAND.`)}
  catch(e){if(recipes.length&&selected<0)choose(0);status(e.message)}
  finally{cardTags=null;busy=false;state()}}
$('spin').onclick=()=>batch();$('resand').onclick=()=>batch(recipes[selected]);
$('cancel').onclick=()=>{cancelled=true;pool.cancel()};
$('compare').onclick=()=>{showing=!showing;lbl('compare').textContent=showing?'SHOW FINISHES':'SHOW ORIGINAL';syncStage()};
$('quick').onclick=()=>{let on=document.querySelector('main').classList.toggle('quick');lbl('quick').textContent='ONE TOUCH: '+(on?'ON':'OFF')};
$('share').onclick=async()=>{try{if(shareFile&&navigator.canShare?.({files:[shareFile]}))await navigator.share({files:[shareFile]});else if(shareFile)download(shareFile,shareFile.name)}catch(e){status(e.message)}};
if(matchMedia('(max-width:900px)').matches){$('quality').value='field';$('quick').click()}else $('exportSize').value='0';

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
    let px=await pool.renderInline(pixelsOf(out),out.width,out.height,recipes[selected],batchGuard);paint(out,px,out.width,out.height);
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
function validateFormula(f){return f?.schema==='orbital-formula/2'&&(f.engine===ENGINE_ID||(f.engine===V9_ENGINE_ID&&f.recipe?.version===9))&&valid(f.recipe)&&typeof f.name==='string'&&f.source&&/^[a-f0-9]{64}$/.test(f.source.sha256)&&Number.isInteger(f.source.width)&&Number.isInteger(f.source.height)&&Array.isArray(f.trail)&&(f.guard===undefined||validGuard(f.guard))&&(f.print===undefined||validPrint(f.print))}
function persist(){try{localStorage.setItem(KEY,JSON.stringify([...library,...rejected]));return true}catch(e){return false}}
function loadLibrary(){try{let raw=JSON.parse(localStorage.getItem(KEY)||'[]');library=raw.filter(validateFormula);rejected=raw.filter(f=>!validateFormula(f))}catch(e){library=[];rejected=[]}
  let old=0;try{old=(JSON.parse(localStorage.getItem(OLD_KEY)||'[]')||[]).length}catch(e){}return old}
function refreshLibrary(){let el=$('formulaList');el.replaceChildren();library.forEach((f,i)=>{let o=document.createElement('option');o.value=i;o.textContent=f.name+' · '+DIRECTIONS[f.recipe.direction];el.append(o)});refreshSignature()}
async function captureFormula(){if(busy||selected<0)return;busy=true;state();
  try{let name=$('formulaName').value.trim()||'Finish '+recipes[selected].seed,cardCv=document.querySelectorAll('.card')[selected]?.querySelector('canvas');if(!cardCv)throw Error('Wait for this finish to render.');
    let f={schema:'orbital-formula/2',engine:recipes[selected].version===9?V9_ENGINE_ID:ENGINE_ID,name,source:await fingerprint(source),recipe:copy(recipes[selected]),node:copy(currentNode()),trail:copy(trail),preview:await fingerprint(cardCv),export:copy(lastExport)};
    if(batchGuard&&batchGuard.mode!=='off')f.guard={v:GUARD_VERSION,...copy(batchGuard)};try{f.print=await printOf(recipes[selected])}catch(e){}f.thumbnail=cardCv.toDataURL('image/jpeg',.55);library.push(f);$('formulaName').value='';let saved=persist();refreshLibrary();$('formulaList').value=library.length-1;signatureDetail();
    download(new Blob([JSON.stringify(f,null,2)],{type:'application/json'}),'orbital-formula-'+f.recipe.seed+'.json');
    status(saved?'Kept. Saved in this browser and downloaded.':'Downloaded. Browser storage is full or unavailable.')}
  catch(e){status(e.message)}finally{busy=false;state()}}
async function applyFormula(f,transfer){if(busy||!source)return;
  try{if(!validateFormula(f))throw Error(f?.schema==='orbital-formula/1'?OLD_MSG:'Select a saved formula first.');
    let fp=await fingerprint(source),same=fp.sha256===f.source.sha256&&fp.width===f.source.width&&fp.height===f.source.height;
    if(!same&&!transfer)throw Error('Source mismatch. Use TRANSFER for a different image.');
    if(same){trail=copy(f.trail);setGuard(f.guard?{mode:f.guard.mode,boxes:copy(f.guard.boxes)}:{mode:'off',boxes:[]})}else{record('transfer',{from:f.source,origin:f.node});if(guard.mode!=='off'&&!guard.boxes.length)await findText()}
    if(!same){await transferChoices(f);return}
    await batch(null,copy(f.recipe),same?f.node:null);
    if(same&&recipes.length&&!f.print){try{f.print=await printOf(f.recipe);persist();refreshLibrary()}catch(e){}}
    if(same&&recipes.length){let actual=await fingerprint(document.querySelectorAll('.card')[0].querySelector('canvas'));
      status(actual.sha256===f.preview?.sha256&&actual.width===f.preview.width&&actual.height===f.preview.height?'Preview reproduction: SHA-256 MATCH':'Preview differs; exact reproduction not verified.')}}
  catch(e){status(e.message)}}

const oldCount=loadLibrary();

function refreshSignature(){const grid=$('signatureGrid');if(!grid)return;grid.replaceChildren();let term=$('signatureSearch').value.toLowerCase(),cur=+$('formulaList').value;
  library.forEach((f,i)=>{if(!f.name.toLowerCase().includes(term))return;const item=document.createElement('div');item.className='signatureTile'+(i===cur?' sel':'');item.tabIndex=0;
    if(typeof f.thumbnail==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f.thumbnail)){const img=document.createElement('img');img.src=f.thumbnail;img.alt='Saved finish preview';item.append(img)}else{const d=document.createElement('div');d.className='noimg';item.append(d)}
    const n=document.createElement('strong');n.textContent=f.name;item.append(n);const m=document.createElement('small');m.textContent=DIRECTIONS[f.recipe.direction]+' · '+f.recipe.ops.length+' treatments';item.append(m);
    const dots=document.createElement('button');dots.className='dots';dots.setAttribute('aria-label','Formula actions for '+f.name);dots.textContent='⋮';dots.onclick=e=>{e.stopPropagation();selectFormula(i);openMenu(dots,i)};item.append(dots);
    item.onclick=()=>selectFormula(i);item.onkeydown=e=>{if(e.key==='Enter')selectFormula(i)};grid.append(item)});
  $('signatureCount').textContent=library.length+' kept';signatureDetail()}
function selectFormula(i){$('formulaList').value=i;[...document.querySelectorAll('.signatureTile')].forEach(t=>t.classList.remove('sel'));refreshSignature()}
function closeMenu(){document.querySelectorAll('.menu').forEach(m=>m.remove())}
const MENU_ICONS={"Live camera": "<rect x=\"3\" y=\"7\" width=\"12\" height=\"10\" rx=\"2\"/><path d=\"M15 11l6-3v8l-6-3\"/>", "Transfer to this image": "<rect x=\"3\" y=\"6\" width=\"7\" height=\"9\" rx=\"1\"/><rect x=\"14\" y=\"9\" width=\"7\" height=\"9\" rx=\"1\"/><path d=\"M10 10.5h5M13 8.5l2 2-2 2\"/>", "Restore for RESAND (same image)": "<path d=\"M20 11a8 8 0 0 0-14.3-4.9M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9M20 20v-4h-4\"/>", "Rename": "<path d=\"M4 20h4L19 9l-4-4L4 16z\"/>", "Remove": "<path d=\"M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13\"/>"};
function openMenu(anchor,i){closeMenu();const m=document.createElement('div');m.className='menu';
  for(const [label,fn] of [['Live camera',()=>openLive(i)],['Transfer to this image',()=>applyFormula(library[i],true)],['Restore for RESAND (same image)',()=>applyFormula(library[i],false)],['Rename',()=>renameFormula(i)],['Remove',()=>deleteFormula(i)]]){const b=document.createElement('button');b.innerHTML=MENU_ICONS[label]?'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+MENU_ICONS[label]+'</svg>':'';b.append(label);b.onclick=e=>{e.stopPropagation();closeMenu();fn()};m.append(b)}
  document.body.append(m);const r=anchor.getBoundingClientRect();m.style.top=(scrollY+r.bottom+4)+'px';m.style.left=Math.max(8,Math.min(innerWidth-m.offsetWidth-8,scrollX+r.right-m.offsetWidth))+'px'}
document.addEventListener('click',closeMenu);
function renameFormula(i){if(busy)return;let f=library[i];if(!f)return;let n=prompt('Formula name',f.name);
  if(n&&n.trim()){f.name=n.trim().slice(0,100);let ok=persist();refreshLibrary();selectFormula(i);status(ok?'Renamed.':'Renamed in memory only. Export formulas as a backup.')}}
function deleteFormula(i){if(busy||!library[i]||!confirm('Remove this formula from this browser? Exported copies are unaffected.'))return;library.splice(i,1);let ok=persist();refreshLibrary();status(ok?'Removed from this browser.':'Removed in memory only.')}
function signatureDetail(){const f=library[$('formulaList').value];$('signatureDetail').textContent=f?f.name+' · '+f.trail.filter(e=>e.type==='select').length+' recorded selections · source '+f.source.width+' × '+f.source.height:'Select a kept finish.'}
$('oldNote').textContent=oldCount?`${oldCount} formula(s) from v0.17 or earlier are untouched in this browser. Open boneyard/orbital-v0.17.html to use them.`:'';
$('signatureKeep').onclick=()=>{if(selected<0||busy){status('Select a finish first.');return}captureFormula()};
$('signatureSearch').oninput=refreshSignature;



$('vaultReplay').onclick=()=>applyFormula(library[$('formulaList').value],false);
$('vaultTransfer').onclick=()=>applyFormula(library[$('formulaList').value],true);
$('vaultImport').onclick=()=>$('vaultFile').click();
$('vaultFile').onchange=async()=>{try{let f=JSON.parse(await $('vaultFile').files[0].text()),items=Array.isArray(f)?f:[f];
  if(items.some(x=>x?.schema==='orbital-formula/1'))throw Error(OLD_MSG);if(!items.length||!items.every(validateFormula))throw Error('Invalid or incompatible formula');
  library.push(...items);let ok=persist();refreshLibrary();status(ok?'Library imported.':'Imported in memory only; storage unavailable.')}catch(e){status(e.message)}finally{$('vaultFile').value=''}};
$('vaultBackup').onclick=()=>download(new Blob([JSON.stringify(library,null,2)],{type:'application/json'}),'orbital-library.json');
$('vaultTrail').onclick=async()=>{try{if(!source)throw Error('Load a source image first.');download(new Blob([JSON.stringify({engine:ENGINE_ID,source:await fingerprint(source),trail},null,2)],{type:'application/json'}),'orbital-lineage.json')}catch(e){status(e.message)}};
// ---------- v0.20 studio wiring ----------
const DIR_ICONS=['<path d="M12 3c3 4 5 6.5 5 9.5a5 5 0 0 1-10 0C7 9.5 9 7 12 3z"/>','<circle cx="12" cy="12" r="7"/><path d="M12 5v14M5 12h14" opacity=".5"/>','<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>','<path d="M6 18a4 4 0 0 1 0-8 6 6 0 0 1 11.5 1.5A3.5 3.5 0 0 1 17 18z"/>','<path d="M4 20L20 4M4 14l10-10M10 20L20 10"/>','<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 15h16" opacity=".5"/>'];
let dirLock=null;try{let v=localStorage.getItem('orbital.dirLock');if(v!==null&&/^[0-5]$/.test(v))dirLock=+v}catch(e){}
function dirButtons(){const box=$('dirs');if(!box.children.length){DIRECTIONS.forEach((n,d)=>{const b=document.createElement('button');b.dataset.d=d;b.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">'+DIR_ICONS[d]+'</svg>';b.append(n.toUpperCase());b.onclick=()=>setDirLock(dirLock===d?null:d);box.append(b)})}
  const cur=recipes[selected]?.direction;[...box.children].forEach((b,d)=>{b.setAttribute('aria-pressed',String(dirLock===d));b.classList.toggle('current',cur===d);b.title=dirLock===d?'Locked. Tap to unlock.':'Tap to lock SPIN and RESAND to '+DIRECTIONS[d]});
  $('dirhint').textContent=dirLock==null?'Tap a direction to lock it. SPIN and RESAND stay there until you tap it again.':'Locked to '+DIRECTIONS[dirLock]+'. Tap it again to unlock.'}
function setDirLock(d){if(busy)return;dirLock=d;try{d==null?localStorage.removeItem('orbital.dirLock'):localStorage.setItem('orbital.dirLock',String(d))}catch(e){}dirButtons();status(d==null?'Direction unlocked. SPIN shows all six.':'Direction locked to '+DIRECTIONS[d]+'.')}
const GRITS=[2000,1000,600,320,120,40];
$('gritR').oninput=()=>{$('grit').value=String(GRITS[+$('gritR').value]);$('gv').value=$('grit').value};
$('passesR').oninput=()=>{$('passes').value=$('passesR').value;$('psv').value=$('passesR').value};
function setMode(m){$('mode').value=m;document.querySelectorAll('#modeSeg button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.m===m)))}
document.querySelectorAll('#modeSeg button').forEach(b=>b.onclick=()=>{if(!busy)setMode(b.dataset.m)});
$('prevFin').onclick=()=>{if(recipes.length)choose((selected-1+recipes.length)%recipes.length)};
$('nextFin').onclick=()=>{if(recipes.length)choose((selected+1)%recipes.length)};
const keep=()=>$('signatureKeep').click();$('keepMain').onclick=keep;
function nav(id){document.querySelectorAll('.nav button').forEach(b=>b.classList.toggle('on',b.id===id))}
$('navSpin').onclick=()=>{nav('navSpin');$('spin').click()};$('navResand').onclick=()=>{nav('navResand');$('resand').click()};$('navKeep').onclick=()=>{nav('navKeep');keep()};
$('navSig').onclick=()=>{nav('navSig');document.querySelector('.sig').scrollIntoView({behavior:'smooth',block:'start'});$('signatureSearch').focus({preventScroll:true})};
function drawer(open){$('drawer').classList.toggle('open',open);$('scrim').classList.toggle('on',open)}
$('gear').onclick=()=>drawer(true);$('drawerClose').onclick=()=>drawer(false);$('scrim').onclick=()=>drawer(false);
for(const id of ['cameraButton','demo','load','save','vaultReplay','vaultTransfer','vaultImport','vaultTrail'])$(id).addEventListener('click',()=>drawer(false));
document.addEventListener('keydown',e=>{if(e.key==='Escape'){drawer(false);closeMenu()}if(e.target.tagName==='INPUT')return;if(e.key==='ArrowRight')$('nextFin').click();if(e.key==='ArrowLeft')$('prevFin').click()});
// ---------- v0.21 text guard ----------
let guard={mode:'off',boxes:[]},batchGuard=null,editMode=false,detected=false,boxesDirty=false,activeBox=-1;
try{const m=localStorage.getItem('orbital.guardMode');if(['off','crisp','original'].includes(m))guard.mode=m}catch(e){}
function guardSnap(){return guard.mode==='off'?null:{mode:guard.mode,boxes:copy(guard.boxes)}}
function guardUI(){document.querySelectorAll('#guardSeg button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.g===guard.mode)));
  $('guardRow').classList.toggle('on',guard.mode!=='off');$('editBoxes').setAttribute('aria-pressed',String(editMode));
  $('guardInfo').textContent=guard.mode==='off'?'Off. Text gets the full finish.':(guard.mode==='crisp'?'Crisp: text keeps its sharpness and takes the colour grade. ':'Original: text areas keep their source pixels. ')+guard.boxes.length+' box(es)'+(boxesDirty?'. Press APPLY to update the finishes.':'.')+(editMode?' Drag on the image to add a box. Tap a box to select it, drag to move, corner to resize, × to delete.':'')}
function setGuard(g){guard.mode=g.mode;guard.boxes=g.boxes||[];activeBox=-1;try{localStorage.setItem('orbital.guardMode',guard.mode)}catch(e){}if(guard.mode==='off')editMode=false;guardUI();syncStage()}
async function findText(){if(!source)return;$('guardInfo').textContent='Looking for text...';await tick();
  const c=scaled(source,1024);guard.boxes=detectText(pixelsOf(c),c.width,c.height);activeBox=-1;detected=true;boxesDirty=recipes.length>0;guardUI();drawBoxes();
  status(guard.boxes.length?`Found ${guard.boxes.length} text area(s). Check them with EDIT BOXES.`:'No text found. Draw boxes with EDIT BOXES if the image has text.')}
document.querySelectorAll('#guardSeg button').forEach(b=>b.onclick=async()=>{if(busy)return;const was=guard.mode;setGuard({mode:b.dataset.g,boxes:guard.boxes});
  if(guard.mode!=='off'&&!detected&&source)await findText();if(was!==guard.mode&&recipes.length){boxesDirty=true;guardUI()}});
$('findText').onclick=()=>{if(!busy)findText()};
$('editBoxes').onclick=()=>{editMode=!editMode;guardUI();syncStage();if(editMode){const v=$('hero').parentElement,r=v.getBoundingClientRect();if(r.top<0||r.bottom>innerHeight)v.scrollIntoView({block:'center'});drawBoxes()}};
$('clearBoxes').onclick=()=>{guard.boxes=[];activeBox=-1;boxesDirty=recipes.length>0;guardUI();drawBoxes()};
$('applyGuard').onclick=()=>reapplyGuard();
async function reapplyGuard(){if(busy||!recipes.length){boxesDirty=false;guardUI();return}busy=true;state();batchGuard=guardSnap();heroCache=[];
  try{status('Applying text guard...');const cs=pool.sources.get('card'),cards=[...document.querySelectorAll('.card')];
    await Promise.all(recipes.map((rec,i)=>pool.render('card',rec,2,batchGuard).then(px=>{const cv=cards[i].querySelector('canvas');if(cv)paint(cv,px,cs.w,cs.h)})));
    record('guard',{guard:batchGuard});boxesDirty=false;status(batchGuard?'Text guard applied to all six finishes.':'Text guard off. Finishes updated.')}
  catch(e){status(e.message)}finally{busy=false;state();guardUI();if(selected>=0)upgradeHero(selected)}}
function drawBoxes(){const L=$('boxLayer'),hero=$('hero');const show=editMode&&!hero.hidden&&guard.mode!=='off';L.hidden=!show;if(!show)return;
  const vr=hero.parentElement.getBoundingClientRect(),hr=hero.getBoundingClientRect();Object.assign(L.style,{left:(hr.left-vr.left)+'px',top:(hr.top-vr.top)+'px',width:hr.width+'px',height:hr.height+'px'});
  L.replaceChildren();guard.boxes.forEach((b,i)=>{const d=document.createElement('div');d.className='gb';d.dataset.i=i;Object.assign(d.style,{left:b[0]*100+'%',top:b[1]*100+'%',width:b[2]*100+'%',height:b[3]*100+'%'});
    if(i===activeBox){d.classList.add('act');const hd=document.createElement('div');hd.className='h';const x=document.createElement('button');x.className='x';x.textContent='×';x.setAttribute('aria-label','Delete box');
    x.onpointerdown=e=>{e.stopPropagation()};x.onclick=e=>{e.stopPropagation();guard.boxes.splice(i,1);activeBox=-1;boxesDirty=recipes.length>0;guardUI();drawBoxes()};d.append(hd,x)}L.append(d)})}
(()=>{const L=$('boxLayer');let drag=null;const pt=e=>{const r=L.getBoundingClientRect();return [Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)),Math.min(1,Math.max(0,(e.clientY-r.top)/r.height))]};
  L.addEventListener('pointerdown',e=>{if(busy)return;e.preventDefault();L.setPointerCapture(e.pointerId);const p=pt(e),t=e.target,box=t.closest('.gb');
    if(box){const i=+box.dataset.i;activeBox=i;drag={kind:t.classList.contains('h')?'resize':'move',i,start:p,orig:guard.boxes[i].slice()}}
    else{guard.boxes.push([p[0],p[1],0,0]);activeBox=guard.boxes.length-1;drag={kind:'new',i:activeBox,start:p}}});
  L.addEventListener('pointermove',e=>{if(!drag)return;const p=pt(e),b=guard.boxes[drag.i],r4=v=>Math.round(v*10000)/10000;
    if(drag.kind==='new'){b[0]=r4(Math.min(p[0],drag.start[0]));b[1]=r4(Math.min(p[1],drag.start[1]));b[2]=r4(Math.abs(p[0]-drag.start[0]));b[3]=r4(Math.abs(p[1]-drag.start[1]))}
    else if(drag.kind==='move'){b[0]=r4(Math.min(1-b[2],Math.max(0,drag.orig[0]+p[0]-drag.start[0])));b[1]=r4(Math.min(1-b[3],Math.max(0,drag.orig[1]+p[1]-drag.start[1])))}
    else{b[2]=r4(Math.max(.01,Math.min(1-b[0],drag.orig[2]+p[0]-drag.start[0])));b[3]=r4(Math.max(.01,Math.min(1-b[1],drag.orig[3]+p[1]-drag.start[1])))}drawBoxes()});
  const end=()=>{if(!drag)return;const b=guard.boxes[drag.i];if(drag.kind==='new'&&(b[2]<.01||b[3]<.006)){guard.boxes.splice(drag.i,1);activeBox=-1}drag=null;boxesDirty=recipes.length>0;guardUI();drawBoxes()};
  L.addEventListener('pointerup',end);L.addEventListener('pointercancel',end);addEventListener('resize',drawBoxes)})();
guardUI();
// ---------- v0.22 look match ----------
let cardTags=null,transferNote='';
async function printOf(rec){const c=scaled(base,PRINT_SIDE),px=pixelsOf(c);return lookPrint(px,await pool.renderInline(px,c.width,c.height,rec),c.width,c.height)}
async function transferChoices(f){const P=f.recipe.controls.pressure,steps=[[.7,'SOFTER'],[.85,'SOFT'],[1.15,'BOLD'],[1.3,'BOLDER']];
  const vary=k=>{const r=copy(f.recipe);r.controls.pressure=Math.max(1,Math.min(100,Math.round(P*k)));return r};
  if(!f.print){cardTags=['AS KEPT',...steps.map(s=>s[1])];transferNote='Transfer ready. Matching unlocks after you REPRODUCE this formula once on its original image.';
    await batch(null,[copy(f.recipe),...steps.map(s=>vary(s[0]))]);return}
  busy=true;state();let fit;
  try{status('Matching the look to this image...');await tick();const m=matchProxy(pixelsOf(source),source.width,source.height);
    fit=await fitRecipe(f.recipe,f.print,m.px,m.w,m.h,(p,w,h,r)=>pool.renderInline(p,w,h,r))}
  catch(e){fit=null}finally{busy=false;state()}
  const list=[copy(f.recipe),...(fit?[fit.recipe]:[]),...steps.map(s=>vary(s[0]))],labels=['AS KEPT',...(fit?['MATCHED']:[]),...steps.map(s=>s[1])];
  let scores=[];try{const c=scaled(base,PRINT_SIDE),px=pixelsOf(c);scores=await Promise.all(list.map(async r=>printScore(f.print,lookPrint(px,await pool.renderInline(px,c.width,c.height,r),c.width,c.height))))}catch(e){}
  cardTags=labels.map((l,i)=>scores[i]!=null?l+'|'+scores[i]:l);
  const bestI=scores.length?scores.indexOf(Math.max(...scores)):0;
  transferNote=`Transfer ready. Match to "${f.name}": as kept ${scores[0]??'?'}%${fit?', matched '+scores[1]+'%':''}. Pick the one that looks right.`;
  record('match',{formula:f.name,scores,labels,fit:fit?{pressure:fit.pressure,scales:fit.scales}:null});
  await batch(null,list)}
// ---------- v0.22.2 device check ----------
const DEVICE_REF={math:'fb601c5df9d67a6b',jpeg:'6c344d2b2e0945dc',png:'f7da6734d0951f91'};
const CHECK_JPEG='data:image/jpeg;base64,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',CHECK_PNG='data:image/png;base64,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';
async function decodeHash(url){const im=new Image();im.src=url;await im.decode();const c=canvas(im.naturalWidth,im.naturalHeight);c.getContext('2d').drawImage(im,0,0);return checkHash(pixelsOf(c))}
async function deviceCheck(){const t=performance.now(),math=engineCheck(),jpeg=await decodeHash(CHECK_JPEG),png=await decodeHash(CHECK_PNG);return {math,jpeg,png,ms:Math.round(performance.now()-t)}}
$('deviceCheck').onclick=async()=>{const o=$('deviceOut');o.textContent='Checking...';await tick();
  try{const r=await deviceCheck(),ok=k=>r[k]===DEVICE_REF[k];
    o.textContent=(ok('math')?'Engine: exact match. Formulas render the same pixels here as on desktop. ':'Engine: DIFFERS from desktop. Looks will be close, but SHA-256 reproduction will not match formulas made elsewhere. ')
      +(ok('jpeg')&&ok('png')?'Image decoding: exact match. REPRODUCE works across devices with the same file.':(ok('png')?'JPEG decoding differs from desktop Chrome. For JPEG formulas made on another browser, use TRANSFER: same look, the hash will not match.':'Image decoding differs from desktop Chrome. Use TRANSFER for formulas made elsewhere.'))
      +` (${r.ms} ms · ${r.math} ${r.jpeg} ${r.png})`;record('device-check',r)}
  catch(e){o.textContent='Check failed: '+e.message}};
// ---------- v0.23 live camera ----------
// Live view: the exact engine at preview size on every frame it can keep up with. Shutter: full frame, exact render.
const live={on:false,stream:null,rec:null,name:'',facing:'environment',side:320,inflight:0,seq:0,shown:0,times:[],st:null,raf:0,grab:null,img:null};
async function openLive(i){const f=library[i];if(!f||busy)return;
  live.rec=canon(f.recipe);live.name=f.name;$('liveName').textContent=f.name;$('live').hidden=false;document.body.classList.add('living');live.on=true;
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){$('liveMsg').textContent=isSecureContext?'This browser has no camera access.':'Live camera needs a secure address (https or localhost). Host ORBITAL to use it.';return}
  await startStream()}
async function startStream(){stopStream();$('liveMsg').textContent='Starting camera...';$('liveView').classList.toggle('mirror',live.facing==='user');
  try{live.stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:live.facing,width:{ideal:1920},height:{ideal:1080}},audio:false});
    const v=$('liveVideo');v.srcObject=live.stream;await v.play();$('liveMsg').textContent='';live.st=null;live.times=[];live.raf=requestAnimationFrame(liveLoop)}
  catch(e){$('liveMsg').textContent=e&&e.name==='NotAllowedError'?'Camera permission was blocked. Allow it in your browser settings, then try again.':(!isSecureContext?'Live camera needs a secure address (https or localhost).':'Camera unavailable: '+(e&&e.message||e))}}
function stopStream(){cancelAnimationFrame(live.raf);if(live.stream)live.stream.getTracks().forEach(t=>t.stop());live.stream=null;const v=$('liveVideo');v.srcObject=null}
function closeLive(){live.on=false;stopStream();$('live').hidden=true;document.body.classList.remove('living')}
function liveLoop(){if(!live.on||!live.stream)return;live.raf=requestAnimationFrame(liveLoop);const v=$('liveVideo');if(v.readyState<2||!v.videoWidth)return;
  const cap=pool.fallback?1:Math.max(1,pool.workers.length||pool.size());if(live.inflight>=cap)return;
  const s=Math.min(1,live.side/Math.max(v.videoWidth,v.videoHeight)),w=Math.max(1,Math.round(v.videoWidth*s)),h=Math.max(1,Math.round(v.videoHeight*s));
  if(!live.grab||live.grab.width!==w||live.grab.height!==h){live.grab=canvas(w,h);live.st=null}
  const x=live.grab.getContext('2d',{willReadFrequently:true});x.drawImage(v,0,0,w,h);const src=x.getImageData(0,0,w,h).data,id=++live.seq;live.inflight++;
  pool.renderInline(src,w,h,live.rec).then(out=>{live.inflight--;if(!live.on||id<live.shown)return;live.shown=id;paintLive(src,out,w,h)}).catch(()=>{live.inflight--})}
// settle: where the camera image is still, blend the finish gently so it does not crawl; anything moving takes the new frame
function settleLive(src,out,w,h){const n=w*h;let S=live.st;
  if(!S||S.w!==w||S.h!==h){S=live.st={w,h,ref:Float32Array.from(src),acc:Float32Array.from(out),d:new Float32Array(n),row:new Float32Array(n),res:new Uint8ClampedArray(out)};return S.res}
  const {ref,acc,d,row,res}=S,T1=2,T2=6,KMIN=.15;
  for(let p=0;p<n;p++){const i=p*4;d[p]=Math.max(Math.abs(src[i]-ref[i]),Math.abs(src[i+1]-ref[i+1]),Math.abs(src[i+2]-ref[i+2]))}
  for(let y=0;y<h;y++){let s=0;for(let x=-2;x<w;x++){if(x+2<w)s+=d[y*w+x+2];if(x-3>=0)s-=d[y*w+x-3];if(x>=0)row[y*w+x]=s/5}}
  for(let x=0;x<w;x++){let s=0;for(let y=-2;y<h;y++){if(y+2<h)s+=row[(y+2)*w+x];if(y-3>=0)s-=row[(y-3)*w+x];if(y>=0){const p=y*w+x,i=p*4,m=Math.max(s/5,d[p]*.5),k=m<=T1?KMIN:m>=T2?1:KMIN+(1-KMIN)*(m-T1)/(T2-T1);
    for(let c=0;c<3;c++){ref[i+c]+=k*(src[i+c]-ref[i+c]);acc[i+c]+=k*(out[i+c]-acc[i+c]);res[i+c]=acc[i+c]}res[i+3]=255}}}
  return res}
function paintLive(src,out,w,h){const cv=$('liveView');if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h;live.img=null}
  const px=settleLive(src,out,w,h);if(!live.img)live.img=new ImageData(w,h);live.img.data.set(px);cv.getContext('2d').putImageData(live.img,0,0);
  const t=performance.now();live.times.push(t);while(live.times.length&&t-live.times[0]>1000)live.times.shift();$('liveFps').textContent=live.times.length+' fps · '+w+'×'+h}
async function shootLive(){const v=$('liveVideo');if(!live.on||!v.videoWidth)return;const c=canvas(v.videoWidth,v.videoHeight);c.getContext('2d').drawImage(v,0,0);const rec=copy(live.rec),name=live.name;closeLive();
  try{setup(c,c.width,c.height);record('live-capture',{formula:name,width:c.width,height:c.height});cardTags=['LIVE'];transferNote=`Captured ${c.width} × ${c.height}. Rendered exactly with "${name}". KEEP it or export it.`;await batch(null,[rec])}
  catch(e){status(e.message)}}
$('liveClose').onclick=closeLive;$('liveShutter').onclick=shootLive;
$('liveFlip').onclick=()=>{live.facing=live.facing==='user'?'environment':'user';if(live.on)startStream()};
$('liveSize').onclick=()=>{live.side=live.side===320?480:320;$('liveSize').textContent=live.side===320?'FAST':'SHARP';live.st=null};
addEventListener('keydown',e=>{if(live.on&&e.key==='Escape')closeLive();else if(live.on&&(e.key===' '||e.key==='Enter')&&e.target===document.body){e.preventDefault();shootLive()}});
document.addEventListener('visibilitychange',()=>{if(!live.on)return;if(document.hidden)stopStream();else startStream()});
// ---------- v0.24 tuner ----------
// Dials and sliders tune the SELECTED finish: same seed, same treatments, only the render controls move.
// Live preview at card size while held; on release the tuned recipe replaces the finish (lineage: 'tune').
let tune=null;const TUNABLE=['gritR','orbit','pressure','passesR'];
const DIALS=[['gritR','Grit'],['rpm','RPM'],['orbit','Orbit'],['passesR','Passes'],['pressure','Pressure']];
function setControlsFrom(r){if(!r||!r.controls)return;const c=r.controls,g=GRITS.indexOf(c.grit);
  if(g>=0){$('gritR').value=g;$('grit').value=String(c.grit);$('gv').value=c.grit}
  $('orbit').value=c.orbit;$('ov').value=c.orbit;$('pressure').value=c.pressure;$('pv').value=c.pressure;
  $('passesR').value=c.passes;$('passes').value=String(c.passes);$('psv').value=c.passes;$('protect').checked=!!c.protect;setMode(c.mode);drawKnobs()}
function tunedRecipe(){const r=copy(tune.base),c=controls();r.controls={...r.controls,grit:c.grit,pressure:c.pressure,orbit:c.orbit,passes:c.passes,protect:c.protect,mode:c.mode};return r}
function tuneBegin(){if(tune||busy||selected<0||!recipes[selected])return false;tune={i:selected,base:copy(recipes[selected]),node:nodes[selected],cv:null,inflight:false,dirty:false,last:null};$('tuneHint').classList.add('live');return true}
function tunePreview(){if(!tune)return;tune.dirty=true;$('tuneHint').textContent=`Tuning FINISH ${String(tune.i+1).padStart(2,'0')}: grit ${$('grit').value} · pressure ${$('pressure').value} · orbit ${$('orbit').value} · passes ${$('passes').value}`;
  if(tune.inflight)return;const rec=tunedRecipe(),key=JSON.stringify(rec.controls);if(key===tune.last){tune.dirty=false;return}tune.inflight=true;tune.dirty=false;tune.last=key;const cs=pool.sources.get('card');
  pool.render('card',rec,3).then(px=>{if(!tune)return;tune.inflight=false;if(!tune.cv)tune.cv=canvas(cs.w,cs.h);paint(tune.cv,px,cs.w,cs.h);syncStage();if(tune.dirty)tunePreview()}).catch(()=>{if(tune)tune.inflight=false})}
async function tuneEnd(){if(!tune)return;const t=tune,rec=tunedRecipe();const same=JSON.stringify(rec.controls)===JSON.stringify(t.base.controls);
  $('tuneHint').classList.remove('live');$('tuneHint').textContent='Press, hold and drag a dial up or down to tune. With a finish selected you see it change live.';
  if(same){tune=null;syncStage();return}
  recipes[t.i]=rec;nodes[t.i]=newNode(rec,t.node,'tune');record('tune',{from:t.node?.id||null,controls:rec.controls});heroCache[t.i]=null;
  const card=document.querySelectorAll('.card')[t.i],cs=pool.sources.get('card');
  try{const px=await pool.render('card',rec,2,batchGuard);const cv=card&&card.querySelector('canvas');if(cv)paint(cv,px,cs.w,cs.h);
    if(card&&!card.querySelector('.tuned')){const b=document.createElement('span');b.className='tuned';b.textContent='TUNED';card.append(b)}
    const p=card&&card.querySelector('p');if(p)p.textContent=`${rec.controls.mode} · ${DIRECTIONS[rec.direction]} · ${rec.ops.length} treatments · tuned`}catch(e){}
  tune=null;if(selected===t.i){syncStage();upgradeHero(t.i)}status(`FINISH ${String(t.i+1).padStart(2,'0')} tuned. KEEP saves this version.`)}
// sliders: live while dragging, commit on release
for(const id of TUNABLE){const el=$(id);el.addEventListener('pointerdown',()=>tuneBegin());el.addEventListener('input',()=>{if(!tune&&!el._kbd)tuneBegin();tunePreview();drawKnobs()});el.addEventListener('change',()=>tuneEnd());
  el.addEventListener('keydown',e=>{if(e.key.startsWith('Arrow')||e.key==='Home'||e.key==='End'||e.key.startsWith('Page'))tuneBegin()})}
$('rpm').addEventListener('input',()=>drawKnobs());
$('protect').addEventListener('change',()=>{if(tuneBegin()){tunePreview();tuneEnd()}});
document.querySelectorAll('#modeSeg button').forEach(b=>b.addEventListener('click',()=>{if(tuneBegin()){tunePreview();tuneEnd()}}));
// dials
function knobSVG(){return '<svg viewBox="0 0 40 40" aria-hidden="true"><path class="trk" d="" fill="none" stroke-width="3.2" stroke-linecap="round"/><path class="val" d="" fill="none" stroke-width="3.2" stroke-linecap="round"/><circle class="cap" cx="20" cy="20" r="12.5" stroke-width="1.2"/><line class="ptr" x1="20" y1="20" x2="20" y2="10" stroke-width="2.2" stroke-linecap="round"/></svg>'}
const arc=(a0,a1)=>{const r=17,p=a=>[20+r*Math.cos(a),20+r*Math.sin(a)],[x0,y0]=p(a0),[x1,y1]=p(a1);return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${a1-a0>Math.PI?1:0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`};
function drawKnobs(){for(const k of document.querySelectorAll('.knob')){const s=$(k.dataset.for),mn=+s.min,mx=+s.max,v=+s.value,f=mx>mn?(v-mn)/(mx-mn):0,A0=Math.PI*.75,A1=Math.PI*2.25,a=A0+(A1-A0)*f;
  k.querySelector('.trk').setAttribute('d',arc(A0,A1));k.querySelector('.val').setAttribute('d',f>0.001?arc(A0,a):'');
  const l=k.querySelector('.ptr');l.setAttribute('x2',(20+9.5*Math.cos(a)).toFixed(2));l.setAttribute('y2',(20+9.5*Math.sin(a)).toFixed(2));
  k.setAttribute('aria-valuenow',v);k.setAttribute('aria-valuemin',mn);k.setAttribute('aria-valuemax',mx);k.setAttribute('aria-valuetext',s.parentElement.querySelector('output').value)}}
function setSlider(s,v){const mn=+s.min,mx=+s.max,st=+s.step||1;v=Math.min(mx,Math.max(mn,Math.round(v/st)*st));if(+s.value===v)return false;s.value=v;s._kbd=true;s.dispatchEvent(new Event('input',{bubbles:true}));s._kbd=false;return true}
for(const [id,name] of DIALS){const s=$(id),lab=s.closest('label'),k=document.createElement('span');k.className='knob';k.dataset.for=id;k.tabIndex=0;k.setAttribute('role','slider');k.setAttribute('aria-label',name+(id==='rpm'?' (next SPIN)':''));k.innerHTML=knobSVG();
  k.title=id==='rpm'?'RPM: how many treatments the next SPIN uses. Drag up or down.':name+': press, hold and drag up or down. Shift for fine steps.';
  lab.insertBefore(k,s.nextSibling);if(id==='rpm')lab.classList.add('spinonly');
  let drag=null;
  k.addEventListener('pointerdown',e=>{if(busy)return;e.preventDefault();k.setPointerCapture(e.pointerId);k.classList.add('held');k.focus();drag={y:e.clientY,x:e.clientX,v:+s.value};if(id!=='rpm')tuneBegin()});
  k.addEventListener('pointermove',e=>{if(!drag)return;const range=(+s.max)-(+s.min),px=e.shiftKey?900:240,d=(drag.y-e.clientY)+(e.clientX-drag.x)*.5;if(setSlider(s,drag.v+d/px*range)&&id!=='rpm')tunePreview()});
  const up=()=>{if(!drag)return;drag=null;k.classList.remove('held');if(id!=='rpm')tuneEnd()};k.addEventListener('pointerup',up);k.addEventListener('pointercancel',up);
  k.addEventListener('wheel',e=>{if(busy)return;e.preventDefault();if(id!=='rpm'&&!tune)tuneBegin();if(setSlider(s,+s.value+(e.deltaY<0?1:-1)*(+s.step||1))&&id!=='rpm')tunePreview();clearTimeout(k._t);k._t=setTimeout(()=>{if(id!=='rpm')tuneEnd()},350)},{passive:false});
  k.addEventListener('keydown',e=>{const st=+s.step||1,big=Math.max(st,Math.round(((+s.max)-(+s.min))/10));const m={ArrowUp:st,ArrowRight:st,ArrowDown:-st,ArrowLeft:-st,PageUp:big,PageDown:-big}[e.key];
    if(m===undefined&&e.key!=='Home'&&e.key!=='End')return;e.preventDefault();if(id!=='rpm'&&!tune)tuneBegin();const v=e.key==='Home'?+s.min:e.key==='End'?+s.max:+s.value+m;if(setSlider(s,v)&&id!=='rpm')tunePreview();clearTimeout(k._t);k._t=setTimeout(()=>{if(id!=='rpm')tuneEnd()},400)})}
drawKnobs();
// ---------- v0.25 instrument deck ----------
$('compare').title='Show original (or hold the image)';$('export').title='Export finish as PNG';$('compare').setAttribute('aria-label','Show original');$('export').setAttribute('aria-label','Export finish as PNG');
function openTab(t){if(!document.querySelector(`.pane[data-pane="${t}"]`))t='tune';
  document.querySelectorAll('.decktabs button').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.tab===t)));
  document.querySelectorAll('.pane').forEach(p=>p.classList.toggle('on',p.dataset.pane===t));document.body.classList.toggle('batching',t==='batch');try{localStorage.setItem('orbital.tab',t)}catch(e){}if(t==='text')drawBoxes()}
document.querySelectorAll('.decktabs button').forEach(b=>b.onclick=()=>openTab(b.dataset.tab));
document.querySelector('.decktabs').addEventListener('keydown',e=>{const bs=[...document.querySelectorAll('.decktabs button')],i=bs.indexOf(document.activeElement);if(i<0)return;
  const j=e.key==='ArrowRight'?(i+1)%bs.length:e.key==='ArrowLeft'?(i+bs.length-1)%bs.length:-1;if(j<0)return;e.preventDefault();bs[j].focus();openTab(bs[j].dataset.tab)});
try{openTab(localStorage.getItem('orbital.tab')||'tune')}catch(e){openTab('tune')}
// hold the image to see the original; swipe it to move between finishes
(()=>{const v=$('hero').parentElement;let st=null;
  const end=()=>{if(!st)return;clearTimeout(st.t);const was=st;st=null;if(was.peek){showing=false;v.classList.remove('peek');syncStage()}};
  v.addEventListener('pointerdown',e=>{if(!source||selected<0||editMode||e.button>0||e.target.closest('button,#boxLayer'))return;
    st={x:e.clientX,y:e.clientY,peek:false,swiped:false,t:setTimeout(()=>{if(!st||st.swiped)return;st.peek=true;showing=true;v.classList.add('peek');syncStage();$('stageTitle').textContent='ORIGINAL'},170)}});
  v.addEventListener('pointermove',e=>{if(!st||st.peek||st.swiped)return;const dx=e.clientX-st.x,dy=e.clientY-st.y;
    if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)*1.5){st.swiped=true;clearTimeout(st.t);if(recipes.length)choose((selected+(dx<0?1:recipes.length-1))%recipes.length)}
    else if(Math.abs(dy)>14){clearTimeout(st.t)}});
  v.addEventListener('pointerup',end);v.addEventListener('pointercancel',end);v.addEventListener('pointerleave',end);
  v.addEventListener('contextmenu',e=>{if(st)e.preventDefault()})})();
refreshLibrary();state();
