import argparse,zipfile,hashlib,json,io,subprocess,tempfile,pathlib,os
from PIL import Image,ImageOps,ImageDraw
ROOT=pathlib.Path(__file__).resolve().parent
sha=lambda b:hashlib.sha256(b).hexdigest()
p=argparse.ArgumentParser();p.add_argument('archive');p.add_argument('formula');p.add_argument('output');p.add_argument('--guard',choices=['off','crisp','original'],default='off');p.add_argument('--mode',choices=['as-kept','matched'],default='as-kept');p.add_argument('--proof',action='store_true');p.add_argument('--exclude',action='append',default=[]);a=p.parse_args()
f=json.load(open(a.formula));assert f['engine']==sha((ROOT.parent/'src/kernel.js').read_bytes()),'Engine mismatch';assert f['recipe']['version'] in (9,10)
assert pathlib.Path(a.archive).resolve()!=pathlib.Path(a.output).resolve(),'Output must differ from source'
rows=[];cache={};tiles=[]
with zipfile.ZipFile(a.archive) as z:
 infos=z.infolist();names=[i.filename for i in infos];assert len(names)==len(set(names));assert sum(i.file_size for i in infos)<2_000_000_000
 for i in infos:
  path=pathlib.PurePosixPath(i.filename);assert not path.is_absolute() and '..' not in path.parts and '\\' not in i.filename
 eligible=[i.filename for i in infos if pathlib.PurePosixPath(i.filename).suffix.lower() in ('.jpg','.jpeg','.png','.webp') and not i.filename.endswith('tv_banner.png') and i.filename not in a.exclude]
 selected=set(eligible[::max(1,len(eligible)//6)][:6]) if a.proof else set(eligible)
 with tempfile.TemporaryDirectory() as td,zipfile.ZipFile(a.output+'.tmp','w',zipfile.ZIP_DEFLATED) as out:
  for i in infos:
   b=z.read(i);q=b;status='preserved';err=None;r=None
   if i.filename in selected:
    try:
     key=sha(b)
     if key in cache:q,r=cache[key]
     else:
      im=Image.open(io.BytesIO(b));fmt=im.format;assert getattr(im,'n_frames',1)==1 and im.width*im.height<=16_000_000;px=im.convert('RGBA');w,h=px.size
      ip=pathlib.Path(td)/'in';op=pathlib.Path(td)/'out';ip.write_bytes(px.tobytes());r=json.loads(subprocess.check_output(['node',str(ROOT/'render.cjs'),str(ip),str(op),str(w),str(h),str(pathlib.Path(a.formula).resolve()),a.guard,a.mode],timeout=180));fin=Image.frombytes('RGBA',(w,h),op.read_bytes());buf=io.BytesIO();kw={k:im.info[k] for k in ('icc_profile','exif') if k in im.info};
      if fmt=='JPEG':fin=fin.convert('RGB');kw.update(quality=95,subsampling=0)
      if fmt=='WEBP':kw.update(lossless=True)
      fin.save(buf,format=fmt,**kw);q=buf.getvalue();check=Image.open(io.BytesIO(q));assert check.size==im.size and check.format==fmt;assert check.convert('RGBA').getchannel('A').tobytes()==px.getchannel('A').tobytes();cache[key]=(q,r)
     status='processed'
     if len(tiles)<6:tiles.append((i.filename,b,q))
    except Exception as e:q=b;status='failed';err=str(e)
   out.writestr(i,q);rows.append(dict(path=i.filename,status=status,source=sha(b),output=sha(q),error=err,recipe=r))
 os.replace(a.output+'.tmp',a.output)
with zipfile.ZipFile(a.output) as z:
 assert z.namelist()==names and z.testzip() is None
 for row in rows:assert sha(z.read(row['path']))==row['output'];assert row['status']=='processed' or row['source']==row['output']
json.dump(dict(engine=f['engine'],formula=f['name'],mode=a.mode,guard=a.guard,proof=a.proof,files=rows),open(a.output+'.json','w'),indent=2)
if tiles:
 sheet=Image.new('RGB',(640,220*len(tiles)), '#222222');d=ImageDraw.Draw(sheet)
 for j,(name,b,q) in enumerate(tiles):
  d.text((8,j*220+4),name,fill='white')
  for k,v in enumerate((b,q)):
   im=Image.open(io.BytesIO(v)).convert('RGB');im.thumbnail((310,190));sheet.paste(im,(k*320,j*220+24))
 sheet.save(a.output+'.jpg')
print({s:sum(r['status']==s for r in rows) for s in ('processed','preserved','failed')})
