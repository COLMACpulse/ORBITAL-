const clamp=(x,a=0,b=255)=>Math.max(a,Math.min(b,x));
const names=['Exposure','Contrast','Saturation','Warmth','Tint','Fade','Gamma','Shadow lift','Highlight rolloff','Sepia','Cyan shadows','Amber highlights','Cross process','Posterize','Monochrome','Grain','Paper fiber','Canvas weave','Vignette','Light leak','Local exposure','Soft focus','Unsharp','Halation','Chromatic drift','Wave distortion','Micro crop','Print dots','Matte blacks','Color wash','Ink contour','Duotone','Solarized print','Woodcut','Pigment wash','Lithographic stipple','Silver gelatin','Crosshatch','Gouache','Watercolor','Screen print','Parchment','Directional oil','Pigment pooling','Contour engraving','Organic substrate','Analog emulsion','Layered ink'];
function rng(s){return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
function seed(){return crypto.getRandomValues(new Uint32Array(1))[0]}
function hash(x,y,s){let n=Math.imul(x,374761393)^Math.imul(y,668265263)^s;n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295}
const profiles={refine:{gain:.85,protect:.85,clip:.04,edge:.55,min:.015,art:.15,speck:.35,contrast:.8},express:{gain:1.65,protect:.45,clip:.10,edge:1.1,min:.035,art:.85,speck:.8,contrast:.65},chaos:{gain:2.25,protect:.15,clip:.18,edge:1.8,min:.055,art:1,speck:1.6,contrast:.5}};
const SPECKLE_CAP={44:.13,35:.15,40:.18,47:.18,37:.25,30:.7,33:.45,32:.5};
const ANALOG=[5,7,8,9,15,16,18,19,21,23,28,36,43,45,46];
function weightOf(i){return i in SPECKLE_CAP&&i!==30?.35:ANALOG.includes(i)?2.5:1}
function pickWeighted(r,list){let t=0;for(const i of list)t+=weightOf(i);let x=r()*t;for(const i of list){x-=weightOf(i);if(x<=0)return i}return list[list.length-1]}
function recipe(s,c,parent,direction){c={...c,mode:c.mode||'express'};let r=rng(s),ops=[],used=new Set(),p=profiles[c.mode],art=[30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47],geo=[24,25,26],ink=[30,33,37,40];if(parent)for(let o of parent.ops){if(o.lock||(r()<.65&&!(c.protect&&geo.includes(o.id)))){ops.push({...o});used.add(o.id)}}let target=Math.max(c.rpm,ops.length);while(ops.length<target){let pool=names.map((_,i)=>i).filter(i=>!used.has(i)&&!(c.protect&&geo.includes(i))&&!(ink.includes(i)&&ops.some(o=>ink.includes(o.id))));let artistic=pool.filter(i=>art.includes(i));let choices=!ops.some(o=>art.includes(o.id))&&artistic.length&&r()<p.art?artistic:pool;let id=pickWeighted(r,choices);used.add(id);ops.push({id,a:(.35+.65*r())*(r()<.5?-1:1),phase:r()*6.2831853,seed:Math.floor(r()*4294967296),lock:false})}return {version:10,seed:s,direction:Number.isInteger(direction)?direction:(parent&&Number.isInteger(parent.direction)?parent.direction:s%6),controls:c,ops}}
function legacyPixels(src,w,h,rec){let d=new Uint8ClampedArray(src), c=rec.controls, strength=({2000:.12,1000:.25,600:.45,320:.68,120:.9,40:1.25})[c.grit]*c.pressure/100/Math.sqrt(c.passes)/(rec.version>=3?Math.sqrt(Math.max(1,rec.ops.length/3)):1)*(rec.version===4?profiles[c.mode].gain:1);for(let pass=0;pass<c.passes;pass++){for(let o of rec.ops){if(strength===0)continue;let a=o.a*strength, mag=Math.abs(a), prev=(o.id>=21&&o.id<=26||o.id===30||o.id===33||o.id===34||o.id>=36)?new Uint8ClampedArray(d):null;const sample=(xx,yy,k)=>prev[(clamp(Math.round(yy),0,h-1)*w+clamp(Math.round(xx),0,w-1))*4+k];for(let y=0;y<h;y++)for(let x=0;x<w;x++){let i=(y*w+x)*4,R=d[i],G=d[i+1],B=d[i+2],L=.2126*R+.7152*G+.0722*B,u=(x+.5)/w,v=(y+.5)/h,field=1-c.orbit/100*(.5+.5*Math.sin(6*u+4*v+o.phase)*Math.cos(5*v-o.phase)),t=a*field,m=Math.abs(t),q=0;if(rec.version>=3 && c.protect){let j=(y*w+Math.max(0,x-1))*4,k=(Math.max(0,y-1)*w+x)*4;let e=(Math.abs(src[i]-src[j])+Math.abs(src[i]-src[k])+Math.abs(src[i+1]-src[j+1])+Math.abs(src[i+1]-src[k+1]))/255;t*=1-(rec.version===4?profiles[c.mode].protect:.8)*Math.min(1,e);m=Math.abs(t)}switch(o.id){
case 0:R+=55*t;G+=55*t;B+=55*t;break;case 1:R=128+(R-128)*(1+t*.8);G=128+(G-128)*(1+t*.8);B=128+(B-128)*(1+t*.8);break;case 2:R=L+(R-L)*(1+t);G=L+(G-L)*(1+t);B=L+(B-L)*(1+t);break;case 3:R+=35*t;B-=35*t;break;case 4:G+=30*t;R-=15*t;B-=15*t;break;case 5:R=R*(1-.3*m)+38*m;G=G*(1-.3*m)+38*m;B=B*(1-.3*m)+38*m;break;case 6:R=255*Math.pow(R/255,Math.exp(t*.7));G=255*Math.pow(G/255,Math.exp(t*.7));B=255*Math.pow(B/255,Math.exp(t*.7));break;case 7:q=45*t*(1-L/255)**2;R+=q;G+=q;B+=q;break;case 8:q=-50*m*(L/255)**3;R+=q;G+=q;B+=q;break;case 9:R+=(L*1.15-R)*m;G+=(L*.96-G)*m;B+=(L*.72-B)*m;break;case 10:q=45*m*(1-L/255);R-=q;G+=q*.5;B+=q;break;case 11:q=40*m*L/255;R+=q;G+=q*.35;B-=q;break;case 12:R+=t*45*Math.sin(R/255*Math.PI);B-=t*45*Math.sin(B/255*Math.PI);break;case 13:q=Math.max(3,Math.round(16-10*m));R+=(Math.round(R/255*q)*255/q-R)*m;G+=(Math.round(G/255*q)*255/q-G)*m;B+=(Math.round(B/255*q)*255/q-B)*m;break;case 14:R+=(L-R)*m;G+=(L-G)*m;B+=(L-B)*m;break;case 15:q=(hash(Math.floor(u*1800),Math.floor(v*1800),o.seed+pass)-.5)*65*m;R+=q;G+=q;B+=q;break;case 16:q=(hash(Math.floor(u*900),Math.floor(v*180),o.seed)-.5)*45*m;R+=q;G+=q;B+=q;break;case 17:q=12*m*(Math.sin(u*900)+Math.sin(v*900));R+=q;G+=q;B+=q;break;case 18:q=-90*m*((u-.5)**2+(v-.5)**2);R+=q;G+=q;B+=q;break;case 19:q=70*m*Math.exp(-8*((u-.2-.15*Math.sin(o.phase))**2+(v-.25)**2));R+=q;G+=q*.4;B-=q*.2;break;case 20:q=65*t*Math.sin(u*5+o.phase)*Math.cos(v*4);R+=q;G+=q;B+=q;break;case 21:case 22:case 23:{let rad=Math.max(1,Math.round(Math.min(w,h)*.004));for(let k=0;k<3;k++){let z=(sample(x-rad,y,k)+sample(x+rad,y,k)+sample(x,y-rad,k)+sample(x,y+rad,k))/4,old=prev[i+k];d[i+k]=o.id===21?old+(z-old)*m:o.id===22?old+(old-z)*m:old+Math.max(0,z-170)*m*(k===0?.8:.2)}continue}case 24:{let dx=w*.006*t;R=sample(x+dx,y,0);B=sample(x-dx,y,2);break}case 25:case 26:{let xx=o.id===25?x+w*.012*t*Math.sin(v*12+o.phase):w*(.5+(u-.5)*(1-.12*m))-.5,yy=o.id===25?y+h*.012*t*Math.cos(u*12):h*(.5+(v-.5)*(1-.12*m))-.5;for(let k=0;k<4;k++)d[i+k]=sample(xx,yy,k);continue}case 27:q=24*m*Math.sin(u*400)*Math.sin(v*400)*(1-L/255);R+=q;G+=q;B+=q;break;case 28:q=35*m*(1-L/255);R+=q;G+=q;B+=q;break;case 29:R+=25*t;G+=15*m*Math.sin(o.phase);B-=20*t;break;
case 30:case 33:case 34:{let rad=Math.max(1,Math.round(Math.min(w,h)*.006)),edge=0,avg=[0,0,0];for(let k=0;k<3;k++){let l=sample(x-rad,y,k),r=sample(x+rad,y,k),up=sample(x,y-rad,k),dn=sample(x,y+rad,k);edge+=Math.abs(l-r)+Math.abs(up-dn);avg[k]=(l+r+up+dn)/4}let z=clamp(edge/180,0,1), ink=o.id===33? (L>128+35*Math.sin(u*180+v*220)?235:25):255*(1-z);let target=o.id===34?avg.map(k=>Math.round(k/32)*32):[ink,ink*.96,ink*.88];R+=(target[0]-R)*m;G+=(target[1]-G)*m;B+=(target[2]-B)*m;break}
case 31:{let l=L/255;R+=(25+220*l-R)*m;G+=(35+145*l-G)*m;B+=(95+35*l-B)*m;break}
case 32:R+=(Math.abs(R-128)*2-R)*m;G+=(Math.abs(G-128)*2-G)*m;B+=(Math.abs(B-128)*2-B)*m;break;
case 36:{let z=255*Math.pow(L/255,.85);R+=(z-R)*m;G+=(z-G)*m;B+=(z-B)*m;break}
case 37:{let f=(u+v)*260, g=(u-v)*310;let z=(Math.sin(f)<(1-L/255)*1.8-1||Math.sin(g)<(1-L/255)*2-1)?22:239;R+=(z-R)*m;G+=(z*.96-G)*m;B+=(z*.86-B)*m;break}
case 38:case 39:{let rad=Math.max(1,Math.round(Math.min(w,h)*.009)),j=0;let vals=[R,G,B];for(let k=0;k<3;k++){let z=(sample(x-rad,y,k)+sample(x+rad,y,k)+sample(x,y-rad,k)+sample(x,y+rad,k)+vals[k]*2)/6;let q=o.id===38?Math.round(z/24)*24:z*.85+35;vals[k]+=(q-vals[k])*m} [R,G,B]=vals;break}
case 40:{let z=Math.sin(u*420)*Math.sin(v*420), ink=z> L/255*2-1?25:235;R+=(ink-R)*m;G+=(ink*.92-G)*m;B+=(ink*.8-B)*m;break}
case 41:{let z=(hash(Math.floor(u*700),Math.floor(v*900),o.seed)-.5)*28+12*Math.sin(u*83+Math.sin(v*19));R+=(235-R)*m*.17+z*m;G+=(215-G)*m*.17+z*m;B+=(175-B)*m*.17+z*m;break}
case 35:q=hash(Math.floor(u*650),Math.floor(v*650),o.seed)<L/255?245:20;R+=(q-R)*m;G+=(q-G)*m;B+=(q-B)*m;break;}d[i]=R;d[i+1]=G;d[i+2]=B;}}}return d}
function mediaPixels(src,w,h,o,c,count,maxA){let d=new Uint8ClampedArray(src),p=profiles[c.mode],g=({2000:.12,1000:.25,600:.45,320:.68,120:.9,40:1.25})[c.grit],a=Math.min(maxA||1,Math.abs(o.a)*g*c.pressure/100*p.gain/Math.sqrt(c.passes*Math.max(1,count/3))*1.7),rad=Math.max(1,Math.round(Math.min(w,h)*.012));if(!a)return d;const at=(x,y,k)=>src[(clamp(Math.round(y),0,h-1)*w+clamp(Math.round(x),0,w-1))*4+k],LB=new Float64Array(w*h);for(let j=0,n=w*h;j<n;j++)LB[j]=.2126*src[j*4]+.7152*src[j*4+1]+.0722*src[j*4+2];const lum=(x,y)=>LB[clamp(Math.round(y),0,h-1)*w+clamp(Math.round(x),0,w-1)];for(let y=0;y<h;y++)for(let x=0;x<w;x++){let i=(y*w+x)*4,u=x/w,v=y/h,L=lum(x,y)/255,gx=lum(x+rad,y)-lum(x-rad,y),gy=lum(x,y+rad)-lum(x,y-rad),edge=Math.min(1,Math.hypot(gx,gy)/100),theta=Math.atan2(gy,gx)+Math.PI/2,dx=Math.cos(theta),dy=Math.sin(theta),noise=hash(Math.floor(u*350),Math.floor(v*350),o.seed)-.5,coarse=hash(Math.floor(u*55),Math.floor(v*55),o.seed)-.5,field=1-c.orbit/100*(.5+.5*Math.sin(6*u+4*v+o.phase)*Math.cos(5*v-o.phase)),m=a*field*(1-(c.protect?p.protect:0)*edge);for(let k=0;k<3;k++){let z=src[i+k],target=z,avg=(at(x+dx*rad,y+dy*rad,k)+at(x-dx*rad,y-dy*rad,k)+2*z)/4;switch(o.id){case 42:target=Math.round(avg/22)*22+noise*18+12*Math.sin((u*dx+v*dy)*420+o.phase);break;case 43:target=avg*.85+35-45*edge*(1-L)+coarse*22*(1-L);break;case 44:{let wave=Math.sin((u*Math.cos(theta+Math.PI/2)+v*Math.sin(theta+Math.PI/2))*380+o.phase);target=(wave<1-2*L||edge>.65)?24: [244,233,210][k];break;}case 45:target=z*(.94+coarse*.12)+noise*32+8*Math.sin(u*730)*Math.sin(v*690);break;case 46:target=255*(.5+.5*Math.tanh((z/255-.5)*2.4))+noise*25+[8,0,-7][k]*(1-L);break;case 47:{let angle=[.26,1.05,1.83][k],s=Math.sin((u*Math.cos(angle)+v*Math.sin(angle))*360)*Math.sin((v*Math.cos(angle)-u*Math.sin(angle))*360);target=s<2*z/255-1?240:22;break;}}d[i+k]=z+(target-z)*m;}}return d}
const FIELD_CACHE=new WeakMap();
function materialField(src,w,h){const hit=FIELD_CACHE.get(src);if(hit&&hit.w===w&&hit.h===h)return hit.f;const out=materialFieldRaw(src,w,h);FIELD_CACHE.set(src,{w,h,f:out});return out}
function materialFieldRaw(src,w,h){const f=new Float32Array(w*h*4),L=new Float32Array(w*h);for(let i=0;i<L.length;i++)L[i]=(.2126*src[i*4]+.7152*src[i*4+1]+.0722*src[i*4+2])/255;const at=(x,y)=>L[clamp(y,0,h-1)*w+clamp(x,0,w-1)];let r=Math.max(2,Math.round(Math.min(w,h)*.012));for(let y=0;y<h;y++)for(let x=0;x<w;x++){let i=y*w+x,k=i*4,l=L[i],gx=at(x+1,y)-at(x-1,y),gy=at(x,y+1)-at(x,y-1),fine=0,coarse=0;for(let [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){fine+=Math.abs(l-at(x+dx,y+dy));coarse+=Math.abs(l-at(x+dx*r,y+dy*r));}f[k]=Math.min(1,fine*2.5+coarse*.75);f[k+1]=Math.min(1,Math.hypot(gx,gy)*3);f[k+2]=(Math.max(src[k],src[k+1],src[k+2])-Math.min(src[k],src[k+1],src[k+2]))/255;f[k+3]=l;}return f}
function materialBlend(before,after,f,w,h,o,c){if([24,25,26].includes(o.id))return after;let out=after,mode=c.mode||'express',gain=mode==='refine'?.55:mode==='chaos'?1:.8;for(let i=0;i<out.length;i+=4){let t=f[i],e=f[i+1],s=f[i+2],l=f[i+3],x=(i/4)%w,y=Math.floor(i/4/w),n=hash(Math.floor(x/Math.max(1,w/40)),Math.floor(y/Math.max(1,h/40)),o.seed),m=.85;if([15,16,17,27,35,40,41,45,46,47].includes(o.id))m=.55+.55*(1-t)+.15*n;else if([30,33,37,42,44].includes(o.id))m=.55+.35*t+.25*e;else if([34,38,39,43].includes(o.id))m=.6+.35*(1-e)+.15*(1-s);else m=.75+.2*(1-Math.abs(2*l-1))+.1*s;m=clamp(1+gain*(m-1),.45,1.15);if(c.protect)m*=1-.25*e;for(let k=0;k<3;k++)out[i+k]=before[i+k]+(out[i+k]-before[i+k])*m;}return out}
function organicNoise(x,y,s){let a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b;u=u*u*(3-2*u);v=v*v*(3-2*v);return (hash(a,b,s)*(1-u)+hash(a+1,b,s)*u)*(1-v)+(hash(a,b+1,s)*(1-u)+hash(a+1,b+1,s)*u)*v;}
function organicBlend(src,out,w,h,rec,field){let c=rec.controls,g=({refine:.45,express:.85,chaos:1.25})[c.mode]||.85,scale=Math.max(1,Math.min(w,h)),a=g*c.pressure/100;let weights=[0,0,0];for(let o of rec.ops){let j=[15,16,17,27,35,40,41,45,46,47].includes(o.id)?0:[9,10,11,12,29,34,38,39,42,43].includes(o.id)?1:2;weights[j]+=Math.abs(o.a)}let total=weights.reduce((x,y)=>x+y,0);if(!total)return out;weights=weights.map(x=>x/total);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let i=(y*w+x)*4;if(!src[i+3])continue;let t=field[i],e=field[i+1],l=field[i+3],u=x/scale,v=y/scale,s=rec.seed;let broad=organicNoise(u*7,v*7,s)-.5,mid=organicNoise(u*35,v*35,s^12345)-.5,fine=organicNoise(u*170,v*170,s^54321)-.5;let guard=c.protect?1-.85*e:1-.3*e;let surface=weights[0]*(1-.7*t)*(mid*18+fine*12),light=weights[2]*broad*22*(1-Math.abs(2*l-1)),pig=weights[1]*(broad*12+mid*5);for(let j=0;j<3;j++){let chroma=(out[i+j]-(out[i]+out[i+1]+out[i+2])/3)/255;let delta=a*guard*(surface+light+pig*(j===0?1:j===2?-1:.15)+chroma*mid*weights[1]*15);let head=delta>0?255-out[i+j]:out[i+j];out[i+j]+=delta*Math.min(1,head/24)}}return out;}
function transformCharacter(src,out,w,h,rec,field){const c=rec.controls,dir=rec.direction,g=({refine:.28,express:.72,chaos:1})[c.mode]*c.pressure/100*({2000:.12,1000:.25,600:.45,320:.68,120:.9,40:1.25})[c.grit],scale=Math.max(1,Math.min(w,h));for(let y=0;y<h;y++)for(let x=0;x<w;x++){let i=(y*w+x)*4;if(!src[i+3])continue;let t=field[i],edge=field[i+1],l=field[i+3],guard=c.protect?1-.8*edge:1-.25*edge;let n=organicNoise(x/scale*12,y/scale*12,rec.seed)-.5,m=organicNoise(x/scale*65,y/scale*65,rec.seed^7654)-.5;let rgb=[out[i],out[i+1],out[i+2]],L=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];for(let k=0;k<3;k++){let v=rgb[k],d=0;if(dir===0)d=(Math.round(v/32)*32-v)*.8+n*20+m*15*(1-t);if(dir===1)d=(L-v)*.75+(L-128)*.22+m*24; if(dir===2)d=(v-L)*.35+(k===0?20:k===2?-24:4)*(1-l)+n*24;if(dir===3)d=(v-L)*-.22+(k===2?22:k===0?-12:5)*l+n*30;if(dir===4)d=(L-128)*.32-edge*35+m*18;if(dir===5)d=(128-L)*.25+(v-L)*.25+n*42+m*12;let delta=g*guard*d;out[i+k]=v+delta*Math.min(1,(delta>0?255-v:v)/20)}}return out;}
function canon(rec){const c=rec.controls;return {version:rec.version,seed:rec.seed,direction:rec.direction,controls:{mode:c.mode==='refine'?'refine':c.mode==='chaos'?'chaos':'express',grit:c.grit,rpm:c.rpm,pressure:c.pressure,orbit:c.orbit,passes:c.passes,protect:c.protect},ops:rec.ops.map(o=>({id:o.id,a:o.a,phase:o.phase,seed:o.seed,lock:o.lock}))}}
function capMix(before,after,kk){const out=new Uint8ClampedArray(after);for(let i=0;i<out.length;i+=4){out[i]=before[i]+(after[i]-before[i])*kk;out[i+1]=before[i+1]+(after[i+1]-before[i+1])*kk;out[i+2]=before[i+2]+(after[i+2]-before[i+2])*kk}return out}
function processPixels(src,w,h,rec){rec=canon(rec);if(rec.version!==9&&rec.version!==10)throw Error('Recipe version '+rec.version+' needs the v0.17 boneyard build');const v10=rec.version===10;const BOOST=v10?(rec.controls.mode==='chaos'?2:1.6):1;let d=new Uint8ClampedArray(src),c=rec.controls;if(!c.pressure)return d;let field=materialField(src,w,h);for(let j=0;j<c.passes;j++)for(let o of rec.ops){let before=d;if(o.id>=42)d=mediaPixels(d,w,h,o,v10?{...c,pressure:c.pressure*BOOST}:c,rec.ops.length,v10?.6:1);else {let pressure=c.pressure*BOOST/Math.sqrt(c.passes*Math.max(1,rec.ops.length/3));d=legacyPixels(d,w,h,{...rec,version:4,controls:{...c,passes:1,pressure},ops:[o]});}if(v10&&o.id in SPECKLE_CAP)d=capMix(before,d,SPECKLE_CAP[o.id]);if(field)d=materialBlend(before,d,field,w,h,o,c);}return transformCharacter(src,organicBlend(src,d,w,h,rec,field),w,h,rec,field)}

function metrics(a,b,w,h){let n=0,d=0,clip=0,edge=0,ref=0;const lum=(p,i)=>.2126*p[i]+.7152*p[i+1]+.0722*p[i+2];for(let y=0;y<h;y++)for(let x=0;x<w;x++){let i=(y*w+x)*4;if(a[i+3]<128||b[i+3]<128)continue;n++;for(let k=0;k<3;k++){d+=Math.abs(a[i+k]-b[i+k]);clip+=Number((b[i+k]===0||b[i+k]===255)&&a[i+k]>0&&a[i+k]<255)}if(y>0&&a[i-w*4+3]>=128&&b[i-w*4+3]>=128){let e=lum(a,i)-lum(a,i-w*4),f=lum(b,i)-lum(b,i-w*4);edge+=Math.abs(e-f);ref+=Math.abs(e)}if(x>0&&a[i-1]>=128&&b[i-1]>=128){let e=lum(a,i)-lum(a,i-4),f=lum(b,i)-lum(b,i-4);edge+=Math.abs(e-f);ref+=Math.abs(e)}}return {distance:d/(3*Math.max(1,n)*255),clip:clip/(3*Math.max(1,n)),edge:edge/(ref+Math.max(1,n)*4)}}
function broadDistance(a,b,w,h){let total=0,n=0;for(let y=0;y<h;y+=8)for(let x=0;x<w;x+=8){let sums=[0,0,0],count=0;for(let j=y;j<Math.min(y+8,h);j++)for(let k=x;k<Math.min(x+8,w);k++){let i=(j*w+k)*4;if(a[i+3]<128||b[i+3]<128)continue;count++;for(let c=0;c<3;c++)sums[c]+=a[i+c]-b[i+c]}if(count){total+=sums.reduce((s,v)=>s+Math.abs(v),0);n+=count}}return total/(Math.max(1,n)*765)}
function selectCandidate(src,w,h,candidates,accepted){return selectRendered(src,w,h,candidates.map(rec=>({rec,pixels:processPixels(src,w,h,rec)})),accepted)}
function hfEnergy(p,w,h){let s=0,n=0;for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){let i=(y*w+x)*4,L=j=>.2126*p[j]+.7152*p[j+1]+.0722*p[j+2];s+=Math.abs(4*L(i)-L(i-4)-L(i+4)-L(i-w*4)-L(i+w*4));n++}return s/Math.max(1,n)}
function lumStd(p){let s=0,q=0,n=0;for(let i=0;i<p.length;i+=4){if(p[i+3]<128)continue;let L=.2126*p[i]+.7152*p[i+1]+.0722*p[i+2];s+=L;q+=L*L;n++}if(!n)return 0;let m=s/n;return Math.sqrt(Math.max(0,q/n-m*m))}
function contrastKeep(a,b){return lumStd(b)/(lumStd(a)+1e-6)}
function speckle(a,b,w,h){const h0=hfEnergy(a,w,h);return (hfEnergy(b,w,h)-h0)/(h0+1)}
function selectRendered(src,w,h,list,accepted){let best=null;for(let {rec,pixels} of list){let p=profiles[rec.controls.mode]||profiles.refine,m=metrics(src,pixels,w,h),distance=accepted.length?Math.min(...accepted.map(a=>(.55*metrics(a,pixels,w,h).distance+.45*broadDistance(a,pixels,w,h)))):m.distance;m.speckle=speckle(src,pixels,w,h);m.contrast=contrastKeep(src,pixels);let score=distance-2*Math.max(0,m.clip-p.clip)-.12*Math.max(0,m.edge-p.edge)-.04*Math.max(0,m.speckle-p.speck)-.5*Math.max(0,p.contrast-m.contrast);let qualified=distance>=p.min&&m.clip<=p.clip&&m.edge<=p.edge&&m.speckle<=p.speck&&m.contrast>=p.contrast;if(!best||Number(qualified)>Number(best.qualified)||(qualified===best.qualified&&score>best.score))best={rec,pixels,m,distance,score,qualified}}return best}

// Stratified seeds preserve version-8 formula semantics. RESAND explores the parent direction twice.
function directionSeed(s,d){return (s-s%6>4294967290?4294967286:s-s%6)+d;}
function directionPlan(parent){if(!parent)return [0,1,2,3,4,5];let d=parent.seed%6;return [d,d,(d+1)%6,(d+5)%6,(d+2)%6,(d+4)%6];}

function directionPlan(parent){if(!parent)return [0,1,2,3,4,5];let d=parent.direction;return [d,d,(d+1)%6,(d+5)%6,(d+2)%6,(d+4)%6]}

// ORBITAL text guard v1. Runs after the frozen kernel. Shared by main thread and worker.
// Boxes are fractions of the image: [x, y, w, h] in 0..1.
const GUARD_VERSION=1;
function gLum(px,n){const L=new Float32Array(n);for(let i=0;i<n;i++)L[i]=.2126*px[i*4]+.7152*px[i*4+1]+.0722*px[i*4+2];return L}
// Integral-image box blur of RGB, radius r.
function gBlur(px,w,h,r){const W=w+1,S=[new Float64Array(W*(h+1)),new Float64Array(W*(h+1)),new Float64Array(W*(h+1))];
  for(let y=0;y<h;y++){let a=[0,0,0];for(let x=0;x<w;x++){const i=(y*w+x)*4;for(let k=0;k<3;k++){a[k]+=px[i+k];S[k][(y+1)*W+x+1]=S[k][y*W+x+1]+a[k]}}}
  const out=new Float32Array(w*h*3);
  for(let y=0;y<h;y++){const y0=Math.max(0,y-r),y1=Math.min(h,y+r+1);for(let x=0;x<w;x++){const x0=Math.max(0,x-r),x1=Math.min(w,x+r+1),n=(y1-y0)*(x1-x0),o=(y*w+x)*3;
    for(let k=0;k<3;k++)out[o+k]=(S[k][y1*W+x1]-S[k][y0*W+x1]-S[k][y1*W+x0]+S[k][y0*W+x0])/n}}
  return out}
// Feathered mask from boxes, 0..1 per pixel.
function gMask(boxes,w,h){const m=new Float32Array(w*h),f=Math.max(1.5,Math.min(w,h)*.006);
  for(const b of boxes){const x0=b[0]*w,y0=b[1]*h,x1=(b[0]+b[2])*w,y1=(b[1]+b[3])*h;
    const ya=Math.max(0,Math.floor(y0-f)),yb=Math.min(h,Math.ceil(y1+f)),xa=Math.max(0,Math.floor(x0-f)),xb=Math.min(w,Math.ceil(x1+f));
    for(let y=ya;y<yb;y++){const dy=Math.min(y+.5-y0,y1-(y+.5));for(let x=xa;x<xb;x++){const dx=Math.min(x+.5-x0,x1-(x+.5)),d=Math.min(dx,dy);
      let v=d>=0?1:Math.max(0,1+d/f);if(d>=0&&d<f)v=1;const i=y*w+x;if(v>m[i])m[i]=v}}}
  return m}
// Composite: crisp = finish colour (smoothed) + source luminance detail; original = source pixels.
function applyGuard(src,fin,w,h,guard){if(!guard||guard.mode==='off'||!guard.boxes||!guard.boxes.length)return fin;
  const m=gMask(guard.boxes,w,h),out=new Uint8ClampedArray(fin);
  let bf=null,bs=null;if(guard.mode==='crisp'){const r=Math.max(2,Math.round(Math.min(w,h)*.012));bf=gBlur(fin,w,h,r);bs=gBlur(src,w,h,r)}
  for(let p=0,n=w*h;p<n;p++){const a=m[p];if(!a)continue;const i=p*4;
    const det=guard.mode==='crisp'?(.2126*(src[i]-bs[p*3])+.7152*(src[i+1]-bs[p*3+1])+.0722*(src[i+2]-bs[p*3+2])):0;
    for(let k=0;k<3;k++){const t=guard.mode==='crisp'?bf[p*3+k]+det:src[i+k];out[i+k]=fin[i+k]+(t-fin[i+k])*a}}
  return out}
// Heuristic text detection: letter-shaped edge components chained into lines, then a two-tone check.
function detectText(px,w,h){const n=w*h,L=gLum(px,n),G=new Float32Array(n);
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;G[i]=Math.abs(L[i+1]-L[i-1])+Math.abs(L[i+w]-L[i-w])}
  const s=Array.from(G).filter(v=>v>0).sort((a,b)=>a-b),T=Math.max(70,(s[Math.floor(s.length*.9)]||0)*.85);
  const B=new Uint8Array(n);for(let i=0;i<n;i++)B[i]=G[i]>T?1:0;
  // 1. edge components -> letter candidates
  const lab=new Int32Array(n),st=[],ch=[];let id=0;const hmin=Math.max(4,h*.005),hmax=h*.22;
  for(let i=0;i<n;i++){if(!B[i]||lab[i])continue;id++;let x0=w,y0=h,x1=0,y1=0,c=0;st.push(i);lab[i]=id;
    while(st.length){const p=st.pop(),x=p%w,y=(p/w)|0;c++;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const xx=x+dx,yy=y+dy;if(xx<0||yy<0||xx>=w||yy>=h)continue;const q=yy*w+xx;if(B[q]&&!lab[q]){lab[q]=id;st.push(q)}}}
    const bw=x1-x0+1,bh=y1-y0+1,fill=c/(bw*bh);
    if(bh>=hmin&&bh<=hmax&&bw<=bh*10&&bw>=bh*.08&&fill>=Math.min(.12,4/bh)&&fill<=.85)ch.push({x0,y0,x1,y1,bh,bw,cy:(y0+y1)/2})}
  // 2. chain neighbours of similar height on the same baseline
  ch.sort((a,b)=>a.x0-b.x0);const par=ch.map((_,k)=>k),find=k=>{while(par[k]!==k)k=par[k]=par[par[k]];return k};
  for(let a=0;a<ch.length;a++){const A=ch[a];for(let b=a+1;b<ch.length;b++){const Bc=ch[b];if(Bc.x0-A.x1>Math.max(A.bh,Bc.bh)*1.1)break;
    const hr=Math.max(A.bh,Bc.bh)/Math.min(A.bh,Bc.bh);if(hr>1.8)continue;if(Math.abs(A.cy-Bc.cy)>.4*Math.max(A.bh,Bc.bh))continue;{const mh=Math.max(A.bh,Bc.bh);if(Math.abs(A.y0-Bc.y0)>.22*mh&&Math.abs(A.y1-Bc.y1)>.22*mh)continue}if(Bc.x0-A.x1<-.5*Math.min(A.bh,Bc.bh))continue;par[find(b)]=find(a)}}
  const groups=new Map();ch.forEach((c,k)=>{const r=find(k);if(!groups.has(r))groups.set(r,[]);groups.get(r).push(c)});
  // 3. keep lines with 3+ letters (2+ for big title letters) that are clearly two-tone
  let lines=[];for(const g of groups.values()){const big=g.reduce((m,c)=>Math.max(m,c.bh),0)>h*.045;const units=g.reduce((a,c)=>a+Math.max(1,Math.round(c.bw/(.6*c.bh))),0);if(units<(big?3:4)||g.length<3)continue;
    const hs=g.map(c=>c.bh),hm=hs.reduce((a,b)=>a+b,0)/hs.length,hcv=Math.sqrt(hs.reduce((a,b)=>a+(b-hm)**2,0)/hs.length)/hm;if(hcv>.28)continue;
    let x0=w,y0=h,x1=0,y1=0;for(const c of g){x0=Math.min(x0,c.x0);y0=Math.min(y0,c.y0);x1=Math.max(x1,c.x1);y1=Math.max(y1,c.y1)}
    if((x1-x0)<(y1-y0)*1.5)continue;
    if(big){const sg=g.slice().sort((p,q)=>p.x0-q.x0),by=sg.reduce((a,c)=>a+c.y1,0)/sg.length,ys=Math.sqrt(sg.reduce((a,c)=>a+(c.y1-by)**2,0)/sg.length)/hm;
      let gaps=0,r=sg[0].x1;for(let k=1;k<sg.length;k++){if(sg[k].x0>r)gaps++;r=Math.max(r,sg[k].x1)}if(gaps<2||(ys>.17&&!(gaps>=6&&ys<=.3)))continue}
    const hist=new Float64Array(64);let tot=0;for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){hist[Math.min(63,L[y*w+x]>>2)]++;tot++}
    let mu=0;for(let k=0;k<64;k++)mu+=k*hist[k];mu/=tot;let vt=0;for(let k=0;k<64;k++)vt+=hist[k]*(k-mu)**2;vt/=tot;
    let best=0,w0=0,m0=0;for(let t=0;t<63;t++){w0+=hist[t];m0+=t*hist[t];const W0=w0/tot;if(W0<=0||W0>=1)continue;const mA=m0/w0,mB=(mu*tot-m0)/(tot-w0);best=Math.max(best,W0*(1-W0)*(mA-mB)**2)}
    if(vt>0&&best/vt>=.7&&Math.sqrt(vt)>=8)lines.push([x0,y0,x1+1,y1+1,hm])}
  // 4. pad and merge into blocks
  let bx=lines.map(([x0,y0,x1,y1,hm])=>{const p=Math.max(2,Math.round(hm*.3)),q=Math.max(3,Math.round(hm*(hm>h*.045?.35:.7)));return [Math.max(0,x0-q),Math.max(0,y0-p),Math.min(w,x1+q),Math.min(h,y1+p),hm]});
  let merged=true;while(merged){merged=false;for(let a=0;a<bx.length&&!merged;a++)for(let b=a+1;b<bx.length;b++){const A=bx[a],Bb=bx[b];
    if(A[0]<=Bb[2]&&Bb[0]<=A[2]&&A[1]<=Bb[3]&&Bb[1]<=A[3]&&Math.max(A[4],Bb[4])/Math.min(A[4],Bb[4])<2.2){bx[a]=[Math.min(A[0],Bb[0]),Math.min(A[1],Bb[1]),Math.max(A[2],Bb[2]),Math.max(A[3],Bb[3]),Math.max(A[4],Bb[4])];bx.splice(b,1);merged=true;break}}}
  return bx.filter(b=>(b[2]-b[0])*(b[3]-b[1])<n*.35&&(b[3]-b[1])<=b[4]*7).map(b=>[b[0]/w,b[1]/h,(b[2]-b[0])/w,(b[3]-b[1])/h].map(v=>Math.round(v*10000)/10000))}
function detectTextScaled(px,w,h,maxSide){const s=Math.min(1,(maxSide||1024)/Math.max(w,h));if(s>=1)return detectText(px,w,h);
  const W=Math.max(1,Math.round(w*s)),H=Math.max(1,Math.round(h*s)),o=new Uint8ClampedArray(W*H*4);
  for(let y=0;y<H;y++){const sy0=Math.floor(y/s),sy1=Math.min(h,Math.floor((y+1)/s));for(let x=0;x<W;x++){const sx0=Math.floor(x/s),sx1=Math.min(w,Math.floor((x+1)/s));let r=0,g=0,b=0,c=0;
    for(let yy=sy0;yy<Math.max(sy0+1,sy1);yy++)for(let xx=sx0;xx<Math.max(sx0+1,sx1);xx++){const i=(yy*w+xx)*4;r+=px[i];g+=px[i+1];b+=px[i+2];c++}const j=(y*W+x)*4;o[j]=r/c;o[j+1]=g/c;o[j+2]=b/c;o[j+3]=255}}
  return detectText(o,W,H)}
function validGuard(g){return g&&['off','crisp','original'].includes(g.mode)&&Array.isArray(g.boxes)&&g.boxes.length<=64&&g.boxes.every(b=>Array.isArray(b)&&b.length===4&&b.every(v=>Number.isFinite(v)&&v>=0&&v<=1))}

// ORBITAL look fingerprint (v1). Measures what a finish did to its source, so a kept look can be
// scored and steered on other images. Runs on small proxies. Never touches the kernel.
const PRINT_VERSION=1,PRINT_SIDE=320;
function pProxy(px,w,h,side){const s=Math.min(1,(side||PRINT_SIDE)/Math.max(w,h));if(s>=1)return {px,w,h};
  const W=Math.max(1,Math.round(w*s)),H=Math.max(1,Math.round(h*s)),o=new Uint8ClampedArray(W*H*4);
  for(let y=0;y<H;y++){const y0=Math.floor(y/s),y1=Math.max(y0+1,Math.min(h,Math.floor((y+1)/s)));for(let x=0;x<W;x++){const x0=Math.floor(x/s),x1=Math.max(x0+1,Math.min(w,Math.floor((x+1)/s)));let r=0,g=0,b=0,c=0;
    for(let yy=y0;yy<y1;yy++)for(let xx=x0;xx<x1;xx++){const i=(yy*w+xx)*4;r+=px[i];g+=px[i+1];b+=px[i+2];c++}const j=(y*W+x)*4;o[j]=r/c;o[j+1]=g/c;o[j+2]=b/c;o[j+3]=255}}
  return {px:o,w:W,h:H}}
// The look as a mapping: for each source brightness band, what brightness and colour come out.
// Comparable across images because it describes input -> output, not one image's change.
const PB=8;
function lookPrint(src,fin,w,h){const a=pProxy(src,w,h),b=pProxy(fin,w,h),A=a.px,B=b.px,n=a.w*a.h;
  // per band: n, sum Lout, and for colour (cr,cb pooled): sum x, sum y, sum xx, sum xy
  const S=Array.from({length:PB},()=>({n:0,lo:0,x:[0,0],y:[0,0],xx:[0,0],xy:[0,0]}));const LA=new Float32Array(n),LB=new Float32Array(n);
  for(let k=0;k<n;k++){const i=k*4,la=.2126*A[i]+.7152*A[i+1]+.0722*A[i+2],lb=.2126*B[i]+.7152*B[i+1]+.0722*B[i+2];LA[k]=la;LB[k]=lb;
    const s=S[Math.min(PB-1,Math.floor(la/256*PB))];s.n++;s.lo+=lb;
    const xs=[A[i]-la,A[i+2]-la],ys=[B[i]-lb,B[i+2]-lb];for(let c=0;c<2;c++){s.x[c]+=xs[c];s.y[c]+=ys[c];s.xx[c]+=xs[c]*xs[c];s.xy[c]+=xs[c]*ys[c]}}
  // shared colour gain across bands and channels, band-specific offsets (the grade)
  let num=0,den=0;for(const s of S){if(!s.n)continue;for(let c=0;c<2;c++){num+=s.xy[c]-s.x[c]*s.y[c]/s.n;den+=s.xx[c]-s.x[c]*s.x[c]/s.n}}
  const reliable=den/n>=60,g=reliable?Math.max(0,Math.min(1.5,num/den)):.5;
  const hf=(L,W,H)=>{let t=0;for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const k=y*W+x;t+=Math.abs(4*L[k]-L[k-1]-L[k+1]-L[k-W]-L[k+W])}return t/Math.max(1,(W-2)*(H-2))};
  const ha=hf(LA,a.w,a.h),hb=hf(LB,a.w,a.h),r=v=>Math.round(v*100)/100;
  return {v:PRINT_VERSION,bins:S.map(s=>s.n/n>=.01?[r(s.lo/s.n),r((s.y[0]-g*s.x[0])/s.n),r((s.y[1]-g*s.x[1])/s.n),r(s.n/n)]:null),
    sat:reliable?r(g):null,tex:r((hb-ha)/(ha+1))}}
// distance between two fingerprints over what they share; 0 = same look
function printDistance(t,f){const sq=[];const add=(d,s,wt)=>sq.push([wt,(d/s)**2]);
  for(let k=0;k<PB;k++){const x=t.bins[k],y=f.bins[k];if(!x||!y)continue;const wt=Math.sqrt(Math.min(x[3],y[3]));add(y[0]-x[0],8,wt);add(y[1]-x[1],6,wt*.75);add(y[2]-x[2],6,wt*.75)}
  let tw=0;for(const [w] of sq)tw+=w;if(t.sat!=null&&f.sat!=null)add(f.sat-t.sat,.12,tw*.25||1);add(f.tex-t.tex,.3,tw*.2||1);
  let ws=0,s=0;for(const [w,v] of sq){ws+=w;s+=w*v}return ws?Math.sqrt(s/ws):0}
function printScore(t,f){const d=printDistance(t,f);return Math.max(0,Math.round(100/(1+(d/1.5)**2)))}
function validPrint(p){return !!p&&p.v===PRINT_VERSION&&Array.isArray(p.bins)&&p.bins.length===PB&&p.bins.every(b=>b===null||(Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)))&&(p.sat===null||Number.isFinite(p.sat))&&Number.isFinite(p.tex)}
// Adaptive transfer: steer a recipe toward a target fingerprint on a new source.
// Only overall pressure and each treatment's strength move; the result is a plain recipe.
// render(px,w,h,recipe) returns a Promise of pixels, so each round's candidates run in parallel.
// MATCHED fits on this proxy everywhere (app, browser batch, CLI batch): pure JS, so the fitted recipe
// for one image is the same on every device and in every tool.
const MATCH_SIDE=256;function matchProxy(px,w,h){return pProxy(px,w,h,MATCH_SIDE)}
async function fitRecipe(rec,target,px,w,h,render,opts){opts=opts||{};const lam=opts.lambda??.04,rounds=opts.rounds??2;
  const base=canon(rec),P0=Math.max(1,base.controls.pressure);let pres=P0,scales=base.ops.map(()=>1),evals=0;
  const build=(p,sc)=>{const r=canon(base);r.controls.pressure=Math.max(1,Math.min(100,Math.round(p)));r.ops=r.ops.map((o,k)=>({...o,a:Math.max(-1,Math.min(1,Math.round(o.a*sc[k]*1e6)/1e6))}));return r};
  const cost=async(p,sc)=>{evals++;const r=build(p,sc),fp=lookPrint(px,await render(px,w,h,r),w,h);const reg=Math.abs(Math.log(Math.round(Math.max(1,Math.min(100,p)))/P0))+sc.reduce((a,s)=>a+Math.abs(Math.log(Math.max(.05,s))),0);return printDistance(target,fp)+lam*reg};
  let best=await cost(pres,scales);const start=best;
  for(let r=0;r<rounds;r++){const step=r?[.85,1.18]:[.7,1.4];
    const pc=step.map(f=>pres*f).filter(p=>p>=1&&p<=100*1.18),pv=await Promise.all(pc.map(p=>cost(p,scales)));pv.forEach((v,k)=>{if(v<best){best=v;pres=pc[k]}});
    const tries=[];base.ops.forEach((o,k)=>step.concat([.4]).forEach(f=>{if(f>1&&Math.abs(o.a*scales[k]*f)>1)return;tries.push([k,f])}));
    const tv=await Promise.all(tries.map(([k,f])=>{const sc=scales.slice();sc[k]*=f;return cost(pres,sc)}));
    const pick={};tries.forEach(([k,f],j)=>{if(tv[j]<best&&(!pick[k]||tv[j]<pick[k][1]))pick[k]=[f,tv[j]]});const ks=Object.keys(pick);
    if(ks.length){const comb=scales.slice();ks.forEach(k=>comb[k]*=pick[k][0]);const cv=ks.length>1?await cost(pres,comb):pick[ks[0]][1];
      const bestSingle=ks.reduce((a,k)=>pick[k][1]<pick[a][1]?k:a,ks[0]);if(cv<=pick[bestSingle][1]){scales=comb;best=cv}else{scales[bestSingle]*=pick[bestSingle][0];best=pick[bestSingle][1]}}}
  return {recipe:build(pres,scales),pressure:Math.round(Math.max(1,Math.min(100,pres))),scales:scales.map(s=>Math.round(s*100)/100),distance:+best.toFixed(3),start:+start.toFixed(3),evals}}
// Device check, math half: fixed recipes on a built-in pattern, hashed. Same answer on every
// engine that reproduces ORBITAL exactly. (Decoding is checked separately in the app.)
function checkHash(u){let a=0x811c9dc5,b=0x9e3779b9;for(let i=0;i<u.length;i++){a=Math.imul(a^u[i],16777619)>>>0;b=Math.imul(b^u[i],0x01000193)>>>0;b=(b^(b>>>13))>>>0}return ('00000000'+a.toString(16)).slice(-8)+('00000000'+b.toString(16)).slice(-8)}
function engineCheck(){const w=160,h=120,px=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;px[i]=(x*x+y*13)&255;px[i+1]=((x*5)^(y*9))&255;px[i+2]=((x+y)*3+((x*y)>>4))&255;px[i+3]=255}
  const parts=[],modes=['refine','express','chaos'],grits=[2000,1000,600,320,120,40];let last=null;
  for(let i=0;i<12;i++){const rec=recipe(5000+i*104729,{mode:modes[i%3],grit:grits[i%6],rpm:1+i,pressure:30+i*5,orbit:i*8,passes:1+i%3,protect:i%2===0},null,i%6);last=processPixels(px,w,h,rec);parts.push(checkHash(last))}
  parts.push(checkHash(applyGuard(px,last,w,h,{mode:'crisp',boxes:[[.1,.1,.5,.2]]})));parts.push(JSON.stringify(detectText(px,w,h)));parts.push(JSON.stringify(lookPrint(px,last,w,h)));
  const all=parts.join('|');let u=new Uint8Array(all.length);for(let i=0;i<all.length;i++)u[i]=all.charCodeAt(i)&255;return checkHash(u)}

const ENGINE_ID='c719488e7f5074bdaa2730cd674b8d6923995132c3b8efccde1b8a98796f2bdd',V9_ENGINE_ID='01d640e61ce8cb1a81fc2d3049a0e4d7f1cdfc8f225aad3632bb825427ddba85';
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

module.exports={ENGINE_ID,V9_ENGINE_ID,validateFormula,formulaProblem,authorizeSignature,signaturePayload,lookPayload,signatureCanonical,matchProxy,MATCH_SIDE,engineCheck,checkHash,lookPrint,printScore,printDistance,fitRecipe,validPrint,pProxy,PRINT_VERSION,applyGuard,detectText,detectTextScaled,validGuard,GUARD_VERSION,recipe,processPixels,metrics,selectCandidate,selectRendered,directionPlan,materialField,names,profiles,rng,seed,canon,speckle,contrastKeep};
