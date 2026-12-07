"""Local Motion Studio: bounded-memory, exact AS KEPT, constant frame rate only."""
import argparse, hashlib, json, pathlib, subprocess as sp, tempfile, os, fractions, sys
HERE=pathlib.Path(__file__).resolve().parent
ROOT=HERE.parent.parent
def digest(p):
    with open(p,'rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def probe(p):
    return json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(p)]))
def run(source,formula,out,preview=False,progress=print):
    source,formula,out=map(lambda x:pathlib.Path(x).resolve(),(source,formula,out))
    if out in (source,formula) or out.exists():raise ValueError('Choose a new output path')
    f=json.loads(formula.read_text()); engine=digest(ROOT/'src/kernel.js')
    if f.get('schema')!='orbital-formula/2' or f.get('engine')!=engine or f.get('recipe',{}).get('version')!=10:raise ValueError('Exact v10 engine formula required')
    if f.get('guard',{}).get('mode','off')!='off':raise ValueError('Motion Text Guard not certified; choose an unguarded signature')
    info=probe(source);v=next(s for s in info['streams'] if s['codec_type']=='video');w,h=v['width'],v['height'];rate=fractions.Fraction(v['avg_frame_rate']);
    if w%2 or h%2 or w*h>3840*2160 or rate<=0 or rate>120:raise ValueError('Unsupported dimensions or frame rate')
    if any(s.get('rotation',0) for s in v.get('side_data_list',[])):raise ValueError('Rotated metadata footage not supported yet')
    stamps=json.loads(sp.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','frame=best_effort_timestamp_time','-of','json',str(source)]))['frames'];ts=[float(x['best_effort_timestamp_time']) for x in stamps];n=len(ts)
    if not n or any(abs(t-ts[0]-i/float(rate))>0.002 for i,t in enumerate(ts)):raise ValueError('Variable frame timing not supported in this release')
    if abs(ts[0])>0.002:raise ValueError('Nonzero video start timestamp not supported')
    audio=[s for s in info['streams'] if s['codec_type']=='audio'];
    if not preview and any(abs(float(s.get('start_time',0)))>0.002 for s in audio):raise ValueError('Nonzero audio start timestamp not supported')
    with tempfile.TemporaryDirectory(dir=out.parent) as td:
        tmp=pathlib.Path(td)/('preview.png' if preview else 'motion.mp4'); log=pathlib.Path(td)/'errors.log'; processes=[]
        with open(log,'w+b') as err:
            try:
                a=['ffmpeg','-v','error','-noautorotate','-i',str(source),'-map','0:v:0','-fps_mode','passthrough'];
                if preview:a+=['-frames:v','1']
                dec=sp.Popen(a+['-threads','1','-f','rawvideo','-pix_fmt','rgba','pipe:1'],stdout=sp.PIPE,stderr=err);processes.append(dec)
                ren=sp.Popen(['node',str(HERE/'stream.cjs'),str(w),str(h),str(formula)],stdin=dec.stdout,stdout=sp.PIPE,stderr=sp.PIPE,text=False);processes.append(ren);dec.stdout.close()
                cmd=['ffmpeg','-v','error','-f','rawvideo','-pixel_format','rgba','-video_size',f'{w}x{h}','-framerate',str(rate),'-i','pipe:0']
                if preview:cmd+=['-frames:v','1','-threads','1']
                else:cmd+=['-i',str(source),'-map','0:v:0','-map','1:a?','-c:a','copy','-c:v','libx264','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart']
                enc=sp.Popen(cmd+[str(tmp)],stdin=ren.stdout,stderr=err);processes.append(enc);ren.stdout.close();count=0
                for line in ren.stderr:
                    msg=line.decode(errors='replace').strip()
                    if msg.startswith('FRAME '):count=int(msg.split()[1]);progress(f'{count}/{1 if preview else n} frames')
                    else:progress(msg)
                if any(x!=0 for x in [p.wait() for p in reversed(processes)]) or count!=(1 if preview else n):raise RuntimeError('Processing failed: '+log.read_text())
                if not preview:
                    sp.run(['ffmpeg','-v','error','-xerror','-i',str(tmp),'-f','null','-'],check=True)
                    q=probe(tmp);ov=next(s for s in q['streams'] if s['codec_type']=='video');assert int(ov['nb_frames'])==n and (ov['width'],ov['height'])==(w,h) and fractions.Fraction(ov['avg_frame_rate'])==rate
                    assert len([s for s in q['streams'] if s['codec_type']=='audio'])==len(audio)
                os.replace(tmp,out)
            finally:
                for p in processes:
                    if p.poll() is None:p.kill();p.wait()
    if not preview:
        receipt={'source_sha256':digest(source),'formula_sha256':digest(formula),'engine':engine,'output_sha256':digest(out),'frames':n,'rate':str(rate),'width':w,'height':h,'mode':'AS KEPT','audio':'stream copy','temporal_smoothing':False}
        out.with_suffix('.receipt.json').write_text(json.dumps(receipt,indent=2))
    return out

def gui():
    import tkinter as tk
    from tkinter import filedialog,messagebox
    import threading,queue
    root=tk.Tk();root.title('ORBITAL | MOTION STUDIO v0.1');root.geometry('700x540');root.configure(bg='#151b25');q=queue.Queue();vals={}
    for key in ('Video','Formula'):
        var=tk.StringVar();vals[key]=var;tk.Label(root,text=key).pack();tk.Entry(root,textvariable=var,width=85).pack();tk.Button(root,text='Browse '+key,command=lambda v=var:v.set(filedialog.askopenfilename())).pack()
    status=tk.StringVar(value='Choose video and exported v10 signature.');tk.Label(root,textvariable=status,wraplength=650).pack(pady=12);image=tk.Label(root);image.pack();approved=False
    def start(preview):
        nonlocal approved
        if not preview and approved!=(vals['Video'].get(),vals['Formula'].get()):return
        s,f=vals['Video'].get(),vals['Formula'].get();out=filedialog.asksaveasfilename(defaultextension='.png' if preview else '.mp4')
        if not out:return
        for b in buttons:b.config(state='disabled')
        def work():
            try:q.put(('done',(run(s,f,out,preview,lambda m:q.put(('status',m))),preview,s,f)))
            except Exception as e:q.put(('error',str(e)))
        threading.Thread(target=work,daemon=True).start()
    def poll():
        nonlocal approved
        while not q.empty():
            k,v=q.get()
            if k=='status':status.set(v);continue
            if k=='done':
                p,preview,s,f=v;status.set('Saved '+str(p));approved=(s,f) if preview and (s,f)==(vals['Video'].get(),vals['Formula'].get()) else False
                if preview:
                    try:
                        im=tk.PhotoImage(file=str(p));scale=max(1,(im.width()+599)//600,(im.height()+249)//250);image.img=im.subsample(scale,scale);image.config(image=image.img)
                    except Exception:pass
            else:status.set(v);approved=False
            buttons[0].config(state='normal');buttons[1].config(state='normal' if approved else 'disabled')
        root.after(100,poll)
    buttons=[tk.Button(root,text='Generate preview',command=lambda:start(True)),tk.Button(root,text='Approve & process video',command=lambda:start(False),state='disabled')]
    for b in buttons:b.pack(pady=5)
    def invalidate(*_):
        nonlocal approved
        approved=False;buttons[1].config(state='disabled')
    for v in vals.values():v.trace_add('write',invalidate)
    root.after(100,poll);root.mainloop()
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('source',nargs='?');p.add_argument('formula',nargs='?');p.add_argument('output',nargs='?');p.add_argument('--preview',action='store_true');a=p.parse_args();gui() if not a.source else run(a.source,a.formula,a.output,a.preview)
