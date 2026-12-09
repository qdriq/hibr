/* حِبر — "اكتب ستيكر" and "اطبع صورة": one editor, sized for the 48 mm print width */
(function () {
'use strict';
const H=window.Hibr,{$,$$,mk}=H;
const R=2,W=H.PW*R;
const SYS='"Geeza Pro","Noto Naskh Arabic","Arial",sans-serif',MF='MoshrefNaskh';
const FONTS={moshref:MF,lalezar:'Lalezar',amiri:'Amiri',plex:'IBM Plex Sans Arabic'};
const LOOKS={naskh:{font:'moshref',mode:'solid',c0:'#111111'},bold:{font:'lalezar',mode:'solid',c0:'#111111'},silver:{font:'moshref',mode:'grad',c1:'#d4d4d4',c2:'#262626'},
  sadu:{font:'lalezar',mode:'sadu'},clear:{font:'plex',mode:'solid',c0:'#111111'}};
const BASE={text:'',look:'naskh',font:'moshref',mode:'solid',c0:'#111111',c1:'#d4d4d4',c2:'#262626',ang:90,alpha:100,saduScale:100,
  fit:'contain',filt:'none',imgOp:100,dim:0,bright:100,contrast:110,len:'40',lenMM:40,ox:0,oy:0,size:160,lh:125,sh:false,out:'auto'};
const DEF={write:{...BASE,text:'حِبر'},photo:{...BASE,text:'',len:'auto',size:90}};
const PAL=['#B3161E','#151313','#E8DFCC'];
const UNIT={ang:'°',alpha:'٪',lh:'٪',saduScale:'٪',imgOp:'٪',dim:'٪',bright:'٪',contrast:'٪',lenMM:' مم'};
let edMode='write',S={...DEF.write,...H.ls.get('hibr.ed.write',{})},img=null,imgId=0,upFam=null,upName='';
const keep=()=>H.ls.set('hibr.ed.'+edMode,S);
const art=mk(),ax=art.getContext('2d'),tl=mk(),tx=tl.getContext('2d'),lc=mk(),lx=lc.getContext('2d'),pc=mk(),px=pc.getContext('2d'),bc=mk();
const view=$('#dcv'),vx=view.getContext('2d');let monoCache=null;

function setMode(m){
  edMode=m;S={...DEF[m],...H.ls.get('hibr.ed.'+m,{})};
  $('#edTitle').textContent=m==='photo'?'اطبع صورة':'اكتب ستيكر';
  $('#ePhotoPick').hidden=m!=='photo';$('#eTxtLbl').textContent=m==='photo'?'كلام فوق الصورة (إذا تبي)':'الكلام';
  $('#dTxt').placeholder=m==='photo'?'خله فاضي إذا تبي الصورة بس':'اكتب هني';
  $('#lnAuto').parentElement.hidden=m!=='photo';if(m!=='photo'&&S.len==='auto')S.len='40';
  sync();draw();
}
function sync(){
  $$('#v-ed [data-k]').forEach(el=>{const v=S[el.dataset.k];if(el.type==='radio')el.checked=el.value===String(v);else if(el.type==='checkbox')el.checked=!!v;else if(!(el.tagName==='TEXTAREA'&&document.activeElement===el))el.value=v});
  $$('#v-ed [data-o]').forEach(o=>{const k=o.dataset.o;o.textContent=H.arNum(S[k])+(UNIT[k]||'')});
  $('#fUwrap').hidden=!upFam;if(upFam){$('#fUL').textContent=upName.slice(0,14);$('#fUL').style.fontFamily=`"${upFam}",inherit`}
  $('#dSolid').hidden=S.mode!=='solid';$('#dGrad').hidden=S.mode!=='grad';$('#dSadu').hidden=S.mode!=='sadu';
  const hasImg=edMode==='photo'&&!!img;$('#eImgOpts').hidden=!hasImg;$('#lnAuto').disabled=!hasImg;
  $('#ePhotoPick .pick').style.display=hasImg?'none':'';
}

/* drawing */
function wrap(c,t,maxW){const out=[];for(const para of String(t).split('\n')){const w=para.split(/\s+/).filter(Boolean);if(!w.length){out.push('');continue}let cur='';
  for(const word of w){const n=cur?cur+' '+word:word;if(cur&&c.measureText(n).width>maxW){out.push(cur);cur=word}else cur=n}out.push(cur)}return out}
function grad(c,cx,cy,w,h){const r=S.ang*Math.PI/180,dx=Math.cos(r),dy=Math.sin(r),L=Math.max(1,(Math.abs(w*dx)+Math.abs(h*dy))/2);
  const g=c.createLinearGradient(cx-dx*L,cy-dy*L,cx+dx*L,cy+dy*L);g.addColorStop(0,S.c1);g.addColorStop(1,S.c2);return g}
const SEQ=[['t',68],['s',8,2],['s',10,1],['s',9,2],['m',100],['s',10,2],['s',26,0],['s',8,1],['s',10,2],['s',10,1],['t',64],['s',5,0],['s',10,2],['s',7,1],['s',8,2],['m',88],['s',10,2],['s',8,1],['s',8,2]];
function stepDia(c,cx,cy,a,b,u){const n=Math.ceil(b/u);for(let i=-n;i<n;i++){const dy=(i+.5)*u,hw=Math.round(a*(1-Math.abs(dy)/b)/u)*u;if(hw>0)c.fillRect(cx-hw,cy+i*u,2*hw,u)}}
function triRow(c,x0,x1,base,h,per,u,phase){const n=Math.max(1,Math.round(h/u));for(let cx=x0+phase;cx<x1+per;cx+=per)for(let i=0;i<n;i++){const hw=Math.round((per/2)*(n-i)/n/u)*u;if(hw>0)c.fillRect(cx-hw,base-(i+1)*u,2*hw,u)}}
function sadu(c,x0,y0,w,h,s){const u=Math.max(1.5,5*s),x1=x0+w;let y=y0,k=0;
  while(y<y0+h){const [t,hh,ci]=SEQ[k%SEQ.length],bh=hh*s;
    if(t==='s'){c.fillStyle=PAL[ci];c.fillRect(x0,y,w,bh+.5)}
    else if(t==='t'){c.fillStyle=PAL[1];c.fillRect(x0,y,w,bh+.5);c.fillStyle=PAL[0];triRow(c,x0,x1,y+bh,bh*.82,62*s,u,(k*17%31)*s)}
    else{c.fillStyle=PAL[1];c.fillRect(x0,y,w,bh+.5);const cy=y+bh/2,f=hh/100;let j=0;
      for(let cx=x0+60*s;cx<x1+70*s;cx+=135*s,j++){const rings=(j+k)%2===0?[[60,46,2],[47,36,1],[35,27,0],[22,17,1],[11,9,2]]:[[46,38,0],[34,28,1],[22,18,0],[10,8,1]];
        for(const [a,b,cc] of rings){c.fillStyle=PAL[cc];stepDia(c,cx,cy,a*s*f,b*s*f,u)}}}
    y+=bh;k++}}
let bgKey='';
function procImg(Wd,Hd){
  const key=[imgId,Wd,Hd,S.fit,S.filt,S.bright,S.contrast].join('|');if(key===bgKey)return bc;bgKey=key;
  bc.width=Wd;bc.height=Hd;const c=bc.getContext('2d',{willReadFrequently:true});c.fillStyle='#fff';c.fillRect(0,0,Wd,Hd);
  const k=S.fit==='contain'?Math.min(Wd/img.width,Hd/img.height):Math.max(Wd/img.width,Hd/img.height),iw=img.width*k,ih=img.height*k;
  c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';c.drawImage(img,(Wd-iw)/2,(Hd-ih)/2,iw,ih);
  const d=c.getImageData(0,0,Wd,Hd),p=d.data,br=S.bright/100,ct=S.contrast/100,f=S.filt;
  for(let i=0;i<p.length;i+=4){let l=.299*p[i]+.587*p[i+1]+.114*p[i+2];
    if(f==='contrast')l=(l-128)*1.35+128;else if(f==='drama')l=(l-128)*1.7+128;else if(f==='fade')l=l*.75+55;
    l=((l*br)-128)*ct+128;p[i]=p[i+1]=p[i+2]=l}
  c.putImageData(d,0,0);return bc;
}
function family(){const f=S.font==='up'&&upFam?upFam:FONTS[S.font]||MF;return `"${f}", ${SYS}`}
function lengthPx(){
  if(S.len==='auto'&&img&&edMode==='photo')return Math.round(W*img.height/img.width);
  if(S.len==='square')return W;
  const mm=S.len==='custom'?S.lenMM:+S.len||40;return Math.round(mm*H.DPMM*R);
}
function draw(){
  const Wd=W,Hd=lengthPx();if(art.width!==Wd)art.width=Wd;if(art.height!==Hd)art.height=Hd;
  const x=ax;x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.shadowColor='transparent';x.shadowBlur=0;x.shadowOffsetX=x.shadowOffsetY=0;
  x.fillStyle='#fff';x.fillRect(0,0,Wd,Hd);
  if(edMode==='photo'&&img){x.globalAlpha=S.imgOp/100;x.drawImage(procImg(Wd,Hd),0,0);x.globalAlpha=1;if(S.dim>0){x.fillStyle=`rgba(0,0,0,${S.dim/100})`;x.fillRect(0,0,Wd,Hd)}}
  else if(edMode==='photo'){x.fillStyle='#8a8178';x.font=`600 ${30*R/2*1.4}px "IBM Plex Sans Arabic",sans-serif`;x.textAlign='center';x.textBaseline='middle';x.direction='rtl';x.fillText('اختار صورة',Wd/2,Hd/2)}
  const text=String(S.text||'').trim();
  if(text){
    const fam=family();x.direction='rtl';x.textAlign='center';x.textBaseline='middle';
    const maxW=Wd*.9,maxH=Hd*.9;let size=S.size*R/2*1.6,lines=[''],lh=size;
    for(let i=0;i<50;i++){x.font=`${size}px ${fam}`;lines=wrap(x,S.text,maxW);lh=size*S.lh/100;const wd=Math.max(1,...lines.map(l=>x.measureText(l).width));if((wd<=maxW&&lines.length*lh<=maxH)||size<8)break;size*=.93}
    const cx=Wd/2+S.ox/100*Wd,cy=Hd/2+S.oy/100*Hd,total=lines.length*lh,y0=cy-total/2+lh/2,widest=Math.max(1,...lines.map(l=>x.measureText(l).width));
    for(const c of [tl,lc,pc]){if(c.width!==Wd)c.width=Wd;if(c.height!==Hd)c.height=Hd}
    tx.clearRect(0,0,Wd,Hd);lx.font=x.font;lx.direction='rtl';lx.textAlign='center';lx.textBaseline='middle';
    const ss=(size/150)*(S.saduScale/100)*.45;
    lines.forEach((l,i)=>{if(!l)return;const y=y0+i*lh;
      lx.globalCompositeOperation='source-over';lx.clearRect(0,0,Wd,Hd);lx.fillStyle='#000';lx.fillText(l,cx,y);
      const m=x.measureText(l),a=m.actualBoundingBoxAscent||size*.5,d=m.actualBoundingBoxDescent||size*.5,L=m.actualBoundingBoxLeft||m.width/2,Rr=m.actualBoundingBoxRight||m.width/2;
      lx.globalCompositeOperation='source-in';
      if(S.mode==='sadu'){px.clearRect(0,0,Wd,Hd);sadu(px,cx-L-4,y-a-4,L+Rr+8,a+d+8,ss);lx.drawImage(pc,0,0)}
      else{lx.fillStyle=S.mode==='solid'?S.c0:grad(lx,cx+(Rr-L)/2,y+(d-a)/2,L+Rr,a+d);lx.fillRect(0,0,Wd,Hd)}
      lx.globalCompositeOperation='source-over';tx.drawImage(lc,0,0)});
    x.globalAlpha=S.alpha/100;
    if(S.sh){x.shadowColor='rgba(0,0,0,.3)';x.shadowBlur=10*size/150;x.shadowOffsetX=size*.03;x.shadowOffsetY=size*.05}
    if(edMode==='photo'&&img&&S.mode==='solid'&&!S.sh){x.save();x.globalAlpha=1;x.shadowColor='#fff';x.shadowBlur=size*.18;x.drawImage(tl,0,0);x.restore();x.globalAlpha=S.alpha/100}
    x.drawImage(tl,0,0);x.globalAlpha=1;x.shadowColor='transparent';
  }
  monoCache=null;show();
}
function outMode(){if(S.out!=='auto')return S.out;return (edMode==='photo'&&img)||S.mode!=='solid'||S.sh?'photo':'text'}
function getMono(){if(!monoCache)monoCache=H.mono(art,outMode());return monoCache}
function show(){const m=getMono();view.width=m.width;view.height=m.height;vx.drawImage(m,0,0);$('#dMeta').textContent=`${H.arNum(48)} × ${H.arNum(Math.round(art.height/R/H.DPMM))} مم`}
let raf=0;const req=()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;draw()})};
const apply=()=>{keep();sync();req()};

$$('#v-ed [data-k]').forEach(el=>{const ev=(el.type==='radio'||el.type==='checkbox')?'change':'input';
  el.addEventListener(ev,()=>{const k=el.dataset.k;if(el.type==='radio'){if(!el.checked)return;S[k]=el.value}else if(el.type==='checkbox')S[k]=el.checked;else if(el.type==='range')S[k]=+el.value;else S[k]=el.value;
    if(k==='look'&&LOOKS[S.look])Object.assign(S,LOOKS[S.look]);
    if(k==='font'||k==='mode'||k==='c0'||k==='c1'||k==='c2')S.look='';
    if(k==='lenMM')S.len='custom';
    apply()})});
$('#dReset').addEventListener('click',()=>{S={...DEF[edMode],text:S.text};apply();H.toast('رجع كل شي مثل أول')});
document.addEventListener('hibr:density',()=>{monoCache=null;if(!$('#v-ed').hidden)show()});

/* drag the words */
let drag=null;const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
view.addEventListener('pointerdown',e=>{if(!String(S.text||'').trim())return;drag={x:e.clientX,y:e.clientY,ox:S.ox,oy:S.oy};try{view.setPointerCapture(e.pointerId)}catch(_){}});
view.addEventListener('pointermove',e=>{if(!drag)return;const r=view.getBoundingClientRect();S.ox=clamp(Math.round(drag.ox+(e.clientX-drag.x)/r.width*100),-45,45);S.oy=clamp(Math.round(drag.oy+(e.clientY-drag.y)/r.height*100),-45,45);sync();req()});
const endDrag=()=>{if(drag){drag=null;keep()}};view.addEventListener('pointerup',endDrag);view.addEventListener('pointercancel',endDrag);

/* fonts */
new FontFace(MF,'url(fonts/moshref-naskh-v2.ttf)').load().then(f=>{document.fonts.add(f);req()}).catch(()=>{});
['80px "Lalezar"','80px "Amiri"','700 80px "IBM Plex Sans Arabic"'].forEach(f=>{try{document.fonts.load(f,'حبر').then(()=>req()).catch(()=>{})}catch(e){}});
async function loadFont(name,buf,store){const f='UF'+Date.now();const ff=new FontFace(f,buf.slice(0));await ff.load();document.fonts.add(ff);upFam=f;upName=name;
  if(store){S.font='up';S.look=''}apply();if(store){try{await H.idb('readwrite',s=>s.put({name,buf},'font'))}catch(e){}}}
$('#dFontFile').addEventListener('change',async e=>{const f=e.target.files&&e.target.files[0];e.target.value='';if(!f)return;
  try{await loadFont(f.name.replace(/\.[^.]+$/,''),await f.arrayBuffer(),true);H.toast('تم تركيب الخط')}catch(err){H.toast('هذا الملف مو خط. جرّب TTF أو OTF')}});

/* picture */
async function useFile(file,store){
  try{
    let src;
    if(/pdf/i.test(file.type||'')||/\.pdf$/i.test(file.name||'')){src=await window.PdfTools.renderPage(await file.arrayBuffer(),1,2.5)}
    else src=await H.loadImg(URL.createObjectURL(file));
    img=src;imgId++;if(S.len!=='auto'&&store)S.len='auto';apply();
    if(store){if(src instanceof HTMLCanvasElement){src.toBlob(b=>H.idb('readwrite',s=>s.put(b,'photo')).catch(()=>{}))}else H.idb('readwrite',s=>s.put(file,'photo')).catch(()=>{})}
  }catch(e){H.toast('ما قدرت أفتح هالملف')}
}
['#dPhoto','#dFile'].forEach(id=>$(id).addEventListener('change',e=>{const f=e.target.files&&e.target.files[0];e.target.value='';if(f)useFile(f,true)}));
$('#dDropImg').addEventListener('click',()=>{img=null;apply();H.idb('readwrite',s=>s.delete('photo')).catch(()=>{})});

/* actions */
const name=()=>String(S.text||'').split('\n')[0].trim().slice(0,30)||(edMode==='photo'?'صورة':'ستيكر');
$('#dPrint').addEventListener('click',()=>{if(edMode==='photo'&&!img&&!String(S.text||'').trim()){H.toast('اختار صورة أول');return}draw();window.Printer.print([getMono()],{name:name()})});
$('#dSave').addEventListener('click',async()=>{draw();const n=await H.ask('شنو تسميه؟',name());if(n==null)return;await window.Saved.add({name:n,kind:edMode==='photo'?'image':'design',canvas:getMono()});H.toast('انحفظ بمحفوظاتي')});

document.addEventListener('hibr:view',e=>{if(e.detail==='write'||e.detail==='photo')setMode(e.detail)});
H.idb('readonly',s=>s.get('font')).then(r=>{if(r&&r.buf)return loadFont(r.name||'خطي',r.buf,false)}).catch(()=>{});
H.idb('readonly',s=>s.get('photo')).then(b=>{if(b)return H.loadImg(URL.createObjectURL(b)).then(i=>{img=i;imgId++;if(!$('#v-ed').hidden){sync();req()}})}).catch(()=>{});
window.Editor={fontInfo:()=>upFam?{fam:upFam,name:upName}:null};
})();
