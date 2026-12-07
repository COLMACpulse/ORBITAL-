"""ORBITAL batch, command line. One kept formula over every PNG, JPEG and WebP in a ZIP.
python3 batch/batch.py INPUT.zip FORMULA.json OUTPUT.zip [--proof] [--mode matched] [--guard crisp] [--exclude PATH] [--workers N]
Same engine, same MATCHED fit and same Text Guard as the app. See batch/README.md."""
import concurrent.futures, argparse,zipfile,hashlib,json,io,subprocess,tempfile,pathlib,os,sys
from PIL import Image,ImageOps,ImageDraw,ImageCms
ROOT=pathlib.Path(__file__).resolve().parent
sha=lambda b:hashlib.sha256(b).hexdigest()
p=argparse.ArgumentParser(description='ORBITAL batch: one kept formula over a whole ZIP.');p.add_argument('archive');p.add_argument('formula');p.add_argument('output');p.add_argument('--guard',choices=['off','crisp','original'],default='off');p.add_argument('--mode',choices=['as-kept','matched'],default='as-kept');p.add_argument('--proof',action='store_true',help='finish 6 evenly spaced images only');p.add_argument('--exclude',action='append',default=[]);p.add_argument("--workers",type=int,default=4);a=p.parse_args()
ENGINE_ID,V9_ENGINE_ID=json.loads(subprocess.check_output(['node','-p',"const e=require(process.argv[1]);JSON.stringify([e.ENGINE_ID,e.V9_ENGINE_ID])",str(ROOT.parent/'engine.cjs')]))
def stop(msg):print('ORBITAL batch: '+msg,file=sys.stderr);raise SystemExit(2)
try:f=json.load(open(a.formula))
except (OSError,ValueError) as e:stop('cannot read formula: %s'%e)
if f.get('schema')!='orbital-formula/2' or not isinstance(f.get('recipe'),dict):stop('not an ORBITAL formula file')
v=f['recipe'].get('version')
if not (f.get('engine')==ENGINE_ID and v in (9,10)) and not (f.get('engine')==V9_ENGINE_ID and v==9):stop('formula was made by a different engine and cannot be replayed exactly')
if a.mode=='matched' and not f.get('print'):stop('MATCHED needs a look fingerprint. REPRODUCE this formula once in the app on its original image, KEEP it, then export again.')
assert pathlib.Path(a.archive).resolve()!=pathlib.Path(a.output).resolve(),'Output must differ from source'
config=pathlib.Path(a.formula).read_bytes()+ (ROOT/'render.cjs').read_bytes()+(ROOT.parent/'engine.cjs').read_bytes()+pathlib.Path(__file__).read_bytes()+str((a.mode,a.guard,Image.__version__)).encode()
checkpoint=pathlib.Path(a.output+'.cache');checkpoint.mkdir(exist_ok=True)
def to_srgba(im):
 """Pixels exactly as the app sees them: upright (EXIF orientation applied), colour profile converted to sRGB,
 and nothing hidden under fully transparent pixels (browsers drop it too)."""
 a=im.convert('RGBA').getchannel('A')
 rgb=im.convert('RGB');icc=im.info.get('icc_profile')
 if icc:rgb=ImageCms.profileToProfile(rgb,ImageCms.ImageCmsProfile(io.BytesIO(icc)),ImageCms.createProfile('sRGB'),renderingIntent=ImageCms.Intent.PERCEPTUAL,outputMode='RGB')
 if a.getextrema()[0]==0:rgb.paste((0,0,0),mask=a.point(lambda v:255 if v==0 else 0))
 out=rgb.convert('RGBA');out.putalpha(a);return out
def work(b):
 key=sha(b+config);path=checkpoint/key
 try:
  q=path.read_bytes();m=json.loads(path.with_suffix('.json').read_text());assert sha(q)==m['hash'];return q,m['recipe'],m['boxes']
 except (OSError,ValueError,AssertionError,KeyError):pass
 with tempfile.TemporaryDirectory() as td:
  im=Image.open(io.BytesIO(b));fmt=im.format;assert getattr(im,'n_frames',1)==1 and im.width*im.height<=16_000_000;im=ImageOps.exif_transpose(im);px=to_srgba(im);w,h=px.size
  ip=pathlib.Path(td)/'in';op=pathlib.Path(td)/'out';ip.write_bytes(px.tobytes());res=json.loads(subprocess.check_output(['node',str(ROOT/'render.cjs'),str(ip),str(op),str(w),str(h),str(pathlib.Path(a.formula).resolve()),a.guard,a.mode],timeout=600));r=res['recipe'];fin=Image.frombytes('RGBA',(w,h),op.read_bytes());buf=io.BytesIO();kw={'exif':im.info['exif']} if im.info.get('exif') else {};
  if fmt=='JPEG':fin=fin.convert('RGB');kw.update(quality=95,subsampling=0)
  if fmt=='WEBP':kw.update(lossless=True)
  fin.save(buf,format=fmt,**kw);q=buf.getvalue();check=Image.open(io.BytesIO(q));assert check.size==im.size and check.format==fmt;assert check.convert('RGBA').getchannel('A').tobytes()==px.getchannel('A').tobytes();
  path.write_bytes(q);path.with_suffix('.json').write_text(json.dumps({'hash':sha(q),'recipe':r,'boxes':res['boxes']}));return q,r,res['boxes']
rows=[];cache={};tiles=[]
with zipfile.ZipFile(a.archive) as z:
 infos=z.infolist();names=[i.filename for i in infos];assert len(names)==len(set(names));assert sum(i.file_size for i in infos)<2_000_000_000
 for i in infos:
  path=pathlib.PurePosixPath(i.filename);assert not path.is_absolute() and '..' not in path.parts and '\\' not in i.filename and not i.flag_bits&1,'Unsafe or encrypted entry: '+i.filename
 eligible=[i.filename for i in infos if pathlib.PurePosixPath(i.filename).suffix.lower() in ('.jpg','.jpeg','.png','.webp') and pathlib.PurePosixPath(i.filename).name.lower()!='tv_banner.png' and i.filename not in a.exclude]
 n=min(6,len(eligible));selected={eligible[k*len(eligible)//n] for k in range(n)} if a.proof else set(eligible)  # same picks as the browser PROOF 6
 pool=concurrent.futures.ThreadPoolExecutor(max_workers=a.workers)
 futures={}
 for i in infos:
  if i.filename in selected:
   b=z.read(i);key=sha(b)
   if key not in futures:futures[key]=pool.submit(work,b)
 with tempfile.TemporaryDirectory() as td,zipfile.ZipFile(a.output+'.tmp','w',zipfile.ZIP_DEFLATED) as out:
  for i in infos:
   b=z.read(i);q=b;status='preserved';err=None;r=None;bx=None
   if i.filename in selected:
    try:
     q,r,bx=futures[sha(b)].result()
     status='processed'
     if len(tiles)<6:tiles.append((i.filename,b,q))
    except Exception as e:q=b;status='failed';err=str(e)
   out.writestr(i,q);rows.append(dict(path=i.filename,status=status,source=sha(b),output=sha(q),error=err,recipe=r,boxes=bx))
 os.replace(a.output+'.tmp',a.output)
with zipfile.ZipFile(a.output) as z:
 assert z.namelist()==names and z.testzip() is None
 for row in rows:assert sha(z.read(row['path']))==row['output'];assert row['status']=='processed' or row['source']==row['output']
json.dump(dict(tool='orbital-batch-cli',engine=f['engine'],formula=f['name'],mode=a.mode,guard=a.guard,proof=a.proof,files=rows),open(a.output+'.json','w'),indent=2)
if tiles:
 sheet=Image.new('RGB',(640,220*len(tiles)), '#222222');d=ImageDraw.Draw(sheet)
 for j,(name,b,q) in enumerate(tiles):
  d.text((8,j*220+4),name,fill='white')
  for k,v in enumerate((b,q)):
   im=Image.open(io.BytesIO(v)).convert('RGB');im.thumbnail((310,190));sheet.paste(im,(k*320,j*220+24))
 sheet.save(a.output+'.jpg')
pool.shutdown()
print({s:sum(r['status']==s for r in rows) for s in ('processed','preserved','failed')})
raise SystemExit(int(any(r["status"]=="failed" for r in rows)))
