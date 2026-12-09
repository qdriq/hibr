/* حِبر — shared helpers: routing, storage, toast, saving files, thermal conversion */
(function () {
'use strict';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const mk=(w,h)=>{const c=document.createElement('canvas');if(w){c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h))}return c};
const arNum=n=>String(n).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);
const frame=()=>new Promise(r=>requestAnimationFrame(()=>r()));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const loadImg=src=>new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=src});
const PW=384,DPMM=8;                       // printer: 384 dots across (48 mm), 8 dots per mm
const isIOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const safeName=s=>String(s||'حبر').replace(/[\\/:*?"<>|#&'\n]/g,'').trim().slice(0,40)||'حبر';

/* storage */
function idbOpen(){return new Promise((res,rej)=>{try{const r=indexedDB.open('hibr',1);r.onupgradeneeded=()=>r.result.createObjectStore('f');r.onerror=()=>rej(r.error);r.onsuccess=()=>res(r.result)}catch(e){rej(e)}})}
async function idb(mode,fn){const db=await idbOpen();return new Promise((res,rej)=>{const t=db.transaction('f',mode),q=fn(t.objectStore('f'));t.oncomplete=()=>res(q&&q.result);t.onerror=()=>rej(t.error)})}
async function idbPrefix(prefix){const db=await idbOpen();return new Promise((res,rej)=>{const out={},t=db.transaction('f','readonly'),c=t.objectStore('f').openCursor(IDBKeyRange.bound(prefix,prefix+'￿'));
  c.onsuccess=()=>{const cur=c.result;if(cur){out[String(cur.key).slice(prefix.length)]=cur.value;cur.continue()}};t.oncomplete=()=>res(out);t.onerror=()=>rej(t.error)})}
const ls={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};

let tt;function toast(m,ms){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),ms||2800)}
const canvasBlob=(c,type)=>new Promise(r=>c.toBlob(b=>r(b),type||'image/png'));

/* saving files: the platform's save when inside Claude, the share sheet on phones, a normal download otherwise */
let cdl=null;
try{const p=window.claude&&window.claude.use&&window.claude.use('downloads');if(p&&p.then)p.then(d=>{cdl=d||null}).catch(()=>{})}catch(e){}
function anchorSave(name,blob){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000)}
async function download(name,blob){
  if(cdl){try{await cdl.save({filename:name,data:blob});toast('انحفظ');return true}catch(e){if(e&&e.code==='declined')return false}}
  anchorSave(name,blob);return true;
}
// files: [{name, blob}] → Photos on iPhone (share sheet), download elsewhere. Must run inside a tap.
async function saveImages(files){
  const list=files.map(f=>new File([f.blob],f.name,{type:'image/png'}));
  if(navigator.canShare&&navigator.share){
    try{if(navigator.canShare({files:list})){await navigator.share({files:list});return 'shared'}}
    catch(e){if(e&&e.name==='AbortError')return 'cancel'}
  }
  if(cdl&&files.length===1){return (await download(files[0].name,files[0].blob))?'saved':'cancel'}
  for(const f of files){await download(f.name,f.blob);await sleep(300)}
  return 'saved';
}

/* screens */
const VIEWS={home:'v-home',write:'v-ed',photo:'v-ed',khutba:'v-khutba',saved:'v-saved'};
function route(){
  let v=(location.hash||'').replace('#','');if(!VIEWS[v])v='home';
  Object.values(VIEWS).forEach(id=>{$('#'+id).hidden=true});$('#'+VIEWS[v]).hidden=false;
  document.dispatchEvent(new CustomEvent('hibr:view',{detail:v}));window.scrollTo(0,0);
}
function go(v){if(('#'+v)===location.hash||(v==='home'&&!location.hash)){route();return}location.hash=v==='home'?'':v;if(v==='home')route()}
window.addEventListener('hashchange',route);
document.addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(b){e.preventDefault();go(b.dataset.go)}});

/* print darkness (shared) */
const dens=$('#density');dens.value=ls.get('hibr.density',3);$('#densityO').textContent=arNum(dens.value);
dens.addEventListener('input',()=>{ls.set('hibr.density',+dens.value);$('#densityO').textContent=arNum(dens.value);document.dispatchEvent(new Event('hibr:density'))});
const level=()=>+ls.get('hibr.density',3);

/* thermal conversion: any canvas → black/white canvas exactly PW wide */
function toPrintWidth(src){
  if(src.width===PW)return src;
  const h=Math.max(1,Math.round(src.height*PW/src.width)),c=mk(PW,h),x=c.getContext('2d');
  x.imageSmoothingEnabled=true;x.imageSmoothingQuality='high';x.fillStyle='#fff';x.fillRect(0,0,PW,h);x.drawImage(src,0,0,PW,h);return c;
}
function mono(src,mode,lv){
  const c=toPrintWidth(src),w=c.width,h=c.height,x=c.getContext('2d',{willReadFrequently:true});
  const d=x.getImageData(0,0,w,h).data,g=new Float32Array(w*h);lv=lv||level();
  for(let i=0;i<w*h;i++){const a=d[i*4+3]/255;g[i]=255*(1-a)+a*(.299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2])}
  if(mode==='photo'){
    const gamma=[1.25,1.12,1,.9,.8][lv-1];for(let i=0;i<w*h;i++)g[i]=255*Math.pow(g[i]/255,1/gamma);
    for(let y=0;y<h;y++)for(let x0=0;x0<w;x0++){const i=y*w+x0,old=g[i],nv=old<128?0:255,err=(old-nv)/8;g[i]=nv;
      if(x0+1<w)g[i+1]+=err;if(x0+2<w)g[i+2]+=err;if(y+1<h){if(x0>0)g[i+w-1]+=err;g[i+w]+=err;if(x0+1<w)g[i+w+1]+=err}if(y+2<h)g[i+2*w]+=err}
  }else{const thr=[135,160,185,205,225][lv-1];for(let i=0;i<w*h;i++)g[i]=g[i]<thr?0:255}
  const out=mk(w,h),ox=out.getContext('2d'),od=ox.createImageData(w,h),o=od.data;
  for(let i=0;i<w*h;i++){const v=g[i]<128?0:255;o[i*4]=o[i*4+1]=o[i*4+2]=v;o[i*4+3]=255}
  ox.putImageData(od,0,0);return out;
}
function joinFrames(frames,gap){
  gap=gap==null?40:gap;
  const h=frames.reduce((s,f)=>s+f.height,0)+gap*Math.max(0,frames.length-1),c=mk(PW,Math.max(1,h)),x=c.getContext('2d');
  x.fillStyle='#fff';x.fillRect(0,0,PW,c.height);let y=0;
  frames.forEach((f,i)=>{x.drawImage(f,0,y);y+=f.height;if(i<frames.length-1){x.fillStyle='#000';for(let X=6;X<PW-6;X+=16)x.fillRect(X,y+gap/2-1,8,2);y+=gap}});
  return c;
}
// group frames into tall images no taller than maxH (phones refuse giant images)
function longImages(frames,maxH){
  maxH=maxH||9000;const groups=[];let cur=[],h=0;
  for(const f of frames){if(cur.length&&h+f.height+40>maxH){groups.push(cur);cur=[];h=0}cur.push(f);h+=f.height+40}
  if(cur.length)groups.push(cur);return groups.map(g=>joinFrames(g));
}

/* small dialogs */
function ask(title,value){return new Promise(res=>{
  const m=$('#askDlg');$('#askTitle').textContent=title;$('#askIn').value=value||'';m.hidden=false;setTimeout(()=>$('#askIn').focus(),50);
  const done=v=>{m.hidden=true;$('#askForm').onsubmit=null;$('#askNo').onclick=null;res(v)};
  $('#askForm').onsubmit=e=>{e.preventDefault();done($('#askIn').value.trim()||value||'')};$('#askNo').onclick=()=>done(null);
})}
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;const open=$$('.sheet').filter(s=>!s.hidden);const top=open[open.length-1];if(top){const c=top.querySelector('[id$=Close],[id$=No],#iosClose');if(c)c.click();else top.hidden=true}});

window.Hibr={$,$$,mk,arNum,frame,sleep,loadImg,PW,DPMM,isIOS,safeName,idb,idbPrefix,ls,toast,canvasBlob,download,saveImages,route,go,level,mono,toPrintWidth,joinFrames,longImages,ask};
})();
