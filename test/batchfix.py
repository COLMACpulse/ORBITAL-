# Builds batch test fixtures. Usage: python3 test/batchfix.py OUTDIR /path/photo1.jpg [photo2.jpg ...]
# Writes OUTDIR/in.zip plus formula files: v10.json (no print), print.json (v10 with a look fingerprint), v9.json, alien.json (wrong engine).
import sys, io, json, zipfile, pathlib, subprocess
from PIL import Image, ImageDraw, ImageFont
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True); photos = sys.argv[2:]
R = pathlib.Path(__file__).resolve().parent.parent
def jpg(im): b = io.BytesIO(); im.convert('RGB').save(b, 'JPEG', quality=92); return b.getvalue()
def png(im): b = io.BytesIO(); im.save(b, 'PNG'); return b.getvalue()
ims = []
for p in photos:
    im = Image.open(p); im.thumbnail((520, 520)); ims.append(im.convert('RGB'))
sign = ims[0].copy(); d = ImageDraw.Draw(sign)
try: font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 44)
except OSError: font = ImageFont.load_default()
d.rectangle([20, 20, 480, 110], fill=(245, 240, 225)); d.text((34, 36), 'HAPPY HOUR 4-6', fill=(20, 20, 20), font=font)
alpha = ims[1 % len(ims)].convert('RGBA'); a = Image.new('L', alpha.size, 255); ImageDraw.Draw(a).ellipse([40, 40, alpha.width - 40, alpha.height - 40], fill=0); alpha.putalpha(a)
with zipfile.ZipFile(out / 'in.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('art/', b'')
    for k, im in enumerate(ims): z.writestr(f'art/photo{k}.jpg', jpg(im))
    z.writestr('art/opaque.png', png(ims[-1])); z.writestr('art/sign.png', png(sign)); z.writestr('art/cutout.png', png(alpha))
    z.writestr('art/logo.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>')
    z.writestr('launcher/tv_banner.png', png(ims[0].resize((64, 36)))); z.writestr('README.txt', 'fixture')
    z.writestr('art/dup.jpg', jpg(ims[0]))
    ex6 = Image.Exif(); ex6[0x0112] = 6; bb = io.BytesIO(); ims[2].save(bb, 'JPEG', quality=92, exif=ex6.tobytes()); z.writestr('art/rotated.jpg', bb.getvalue())
    for k, im in enumerate(ims * 2): z.writestr(f'more/m{k}.jpg', jpg(im.transpose(Image.FLIP_LEFT_RIGHT if k < len(ims) else Image.FLIP_TOP_BOTTOM)))
ex = json.load(open(R / 'batch/example-formula.json'))
ids = json.loads(subprocess.check_output(['node', '-p', "const e=require(process.argv[1]);JSON.stringify([e.ENGINE_ID,e.V9_ENGINE_ID])", str(R / 'engine.cjs')]))
json.dump(ex, open(out / 'v10.json', 'w'))
# A look fingerprint made the way the app makes one: source and finish at the print proxy.
fp = subprocess.check_output(['node', '-e', """
const e=require(process.argv[1]),fs=require('fs');const [w,h]=[+process.argv[3],+process.argv[4]];
const px=new Uint8ClampedArray(fs.readFileSync(process.argv[2]));const f=JSON.parse(fs.readFileSync(process.argv[5]));
const s=e.pProxy(px,w,h);process.stdout.write(JSON.stringify(e.lookPrint(s.px,e.processPixels(s.px,s.w,s.h,f.recipe),s.w,s.h)))""",
    str(R / 'engine.cjs'), '/dev/stdin', str(ims[0].width), str(ims[0].height), str(out / 'v10.json')], input=ims[0].convert('RGBA').tobytes())
pf = dict(ex, name=ex['name'] + ' printed', print=json.loads(fp)); json.dump(pf, open(out / 'print.json', 'w'))
r9 = dict(ex['recipe'], version=9, direction=ex['recipe']['seed'] % 6); json.dump(dict(ex, name='old v9', engine=ids[1], recipe=r9), open(out / 'v9.json', 'w'))
json.dump(dict(ex, engine='0' * 64), open(out / 'alien.json', 'w'))
print('fixtures in', out)
