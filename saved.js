/* حِبر — saved items (signatures, pictures, designs) printed with one tap */
(function () {
'use strict';
const H=window.Hibr,{$,mk}=H;
let items={};
/* items live in this browser only */
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KIND={design:'تصميم',signature:'توقيع',image:'صورة'};

function render(){
  const list=Object.values(items).sort((a,b)=>b.created-a.created);
  $('#svEmpty').hidden=list.length>0;
  $('#svList').innerHTML=list.map(it=>`<article class="sv" data-id="${esc(it.id)}">
    <div class="sv-img"><img alt="" src="${it.png}"></div>
    <div><b>${esc(it.name)}</b><small>${KIND[it.kind]||''} · ${H.arNum(Math.round(it.h/H.DPMM))} مم</small></div>
    <div class="sv-act"><button class="primary" type="button" data-a="print">اطبع</button><button class="btn" type="button" data-a="dl" aria-label="حمّل ${esc(it.name)}">حمّل</button><button class="btn" type="button" data-a="del" aria-label="احذف ${esc(it.name)}">احذف</button></div>
  </article>`).join('');
}
async function add({name,kind,canvas}){
  const c=canvas.width===H.PW?canvas:H.mono(canvas,'text');
  const it={id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),name:name||'بدون اسم',kind,png:c.toDataURL('image/png'),w:c.width,h:c.height,created:Date.now()};
  items[it.id]=it;try{await H.idb('readwrite',s=>s.put(it,'item:'+it.id))}catch(e){}
  render();return it;
}
$('#svList').addEventListener('click',async e=>{
  const b=e.target.closest('[data-a]');if(!b)return;const id=b.closest('[data-id]').dataset.id,it=items[id];if(!it)return;
  if(b.dataset.a==='print'){window.Printer.print(H.loadImg(it.png).then(im=>{const c=mk(im.width,im.height);c.getContext('2d').drawImage(im,0,0);return [c]}),{name:it.name})}
  else if(b.dataset.a==='dl'){const im=await H.loadImg(it.png),c=mk(im.width,im.height);c.getContext('2d').drawImage(im,0,0);H.saveImages([{name:H.safeName(it.name)+'.png',blob:await H.canvasBlob(c)}])}
  else if(b.dataset.a==='del'){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='متأكد؟';setTimeout(()=>{b.dataset.sure='';b.textContent='احذف'},3000);return}
    delete items[id];try{await H.idb('readwrite',s=>s.delete('item:'+id))}catch(e){}render();H.toast('انحذف')}
});

/* new picture */
$('#svImgFile').addEventListener('change',async e=>{
  const f=e.target.files&&e.target.files[0];e.target.value='';if(!f)return;
  try{
    let src;if(/pdf/i.test(f.type)&&window.PdfTools)src=await window.PdfTools.renderPage(await f.arrayBuffer(),1,2.5);else src=await H.loadImg(URL.createObjectURL(f));
    const n=await H.ask('اسم الصورة',(f.name||'صورة').replace(/\.[^.]+$/,'').slice(0,30));if(n==null)return;
    const c=mk(src.width,src.height);c.getContext('2d').drawImage(src,0,0);
    await add({name:n,kind:'image',canvas:H.mono(c,'photo')});H.toast('انحفظت')
  }catch(err){H.toast('ما قدرت أفتح الصورة')}
});

/* signature pad */
const dlg=$('#sigDlg'),sc=$('#sigCv'),sx=sc.getContext('2d');let strokes=[],live=null;
function sigClear(){sx.fillStyle='#fff';sx.fillRect(0,0,sc.width,sc.height);sx.strokeStyle='#d8d0c4';sx.lineWidth=2;sx.setLineDash([10,10]);sx.beginPath();sx.moveTo(30,sc.height*.72);sx.lineTo(sc.width-30,sc.height*.72);sx.stroke();sx.setLineDash([])}
function sigRedraw(){sigClear();for(const s of strokes)paint(s,0)}
function paint(s,from){sx.strokeStyle='#000';sx.fillStyle='#000';sx.lineCap='round';sx.lineJoin='round';
  if(s.pts.length===1){sx.beginPath();sx.arc(s.pts[0][0],s.pts[0][1],s.w/2,0,7);sx.fill();return}
  for(let i=Math.max(1,from);i<s.pts.length;i++){const a=s.pts[i-1],b=s.pts[i];sx.lineWidth=(a[2]+b[2])/2;sx.beginPath();sx.moveTo(a[0],a[1]);sx.lineTo(b[0],b[1]);sx.stroke()}}
const pt=e=>{const r=sc.getBoundingClientRect();return [(e.clientX-r.left)/r.width*sc.width,(e.clientY-r.top)/r.height*sc.height]};
sc.addEventListener('pointerdown',e=>{e.preventDefault();try{sc.setPointerCapture(e.pointerId)}catch(_){}const p=pt(e),w=+$('#sigW').value;live={w,pts:[[p[0],p[1],w,e.timeStamp]]};strokes.push(live);paint(live,0)});
sc.addEventListener('pointermove',e=>{if(!live)return;e.preventDefault();const p=pt(e),last=live.pts[live.pts.length-1];if(Math.hypot(p[0]-last[0],p[1]-last[1])<1.5)return;
  const v=Math.hypot(p[0]-last[0],p[1]-last[1])/Math.max(1,e.timeStamp-last[3]),w=e.pointerType==='pen'&&e.pressure>0?live.w*(.3+e.pressure*1.2):Math.max(live.w*.45,Math.min(live.w*1.2,live.w*(1.25-v*.3)))*.5+last[2]*.5;
  const n=live.pts.length;live.pts.push([last[0]+(p[0]-last[0])*.6,last[1]+(p[1]-last[1])*.6,w,e.timeStamp]);paint(live,n)});
const end=()=>{live=null};sc.addEventListener('pointerup',end);sc.addEventListener('pointercancel',end);
$('#svSig').addEventListener('click',()=>{strokes=[];sigClear();dlg.hidden=false;$('#sigClose').focus()});
$('#sigClose').addEventListener('click',()=>{dlg.hidden=true});
$('#sigUndo').addEventListener('click',()=>{strokes.pop();sigRedraw()});
$('#sigClear').addEventListener('click',()=>{strokes=[];sigRedraw()});
$('#sigSave').addEventListener('click',async()=>{
  if(!strokes.length){H.toast('ارسم توقيعك أول');return}
  // crop to the ink, keep a margin, full print width
  let y0=1e9,y1=-1,x0=1e9,x1=-1;for(const s of strokes)for(const p of s.pts){y0=Math.min(y0,p[1]-p[2]);y1=Math.max(y1,p[1]+p[2]);x0=Math.min(x0,p[0]-p[2]);x1=Math.max(x1,p[0]+p[2])}
  const m=24;y0=Math.max(0,y0-m);y1=Math.min(sc.height,y1+m);
  const c=mk(sc.width,y1-y0),cx=c.getContext('2d');cx.fillStyle='#fff';cx.fillRect(0,0,c.width,c.height);
  cx.save();cx.translate(0,-y0);cx.strokeStyle='#000';cx.fillStyle='#000';cx.lineCap='round';cx.lineJoin='round';
  for(const s of strokes){if(s.pts.length===1){cx.beginPath();cx.arc(s.pts[0][0],s.pts[0][1],s.w/2,0,7);cx.fill();continue}for(let i=1;i<s.pts.length;i++){const a=s.pts[i-1],b=s.pts[i];cx.lineWidth=(a[2]+b[2])/2;cx.beginPath();cx.moveTo(a[0],a[1]);cx.lineTo(b[0],b[1]);cx.stroke()}}
  cx.restore();
  dlg.hidden=true;
  const n=await H.ask('اسم التوقيع','توقيعي');if(n==null)return;
  await add({name:n,kind:'signature',canvas:H.mono(c,'text')});H.toast('انحفظ التوقيع');
});

window.Saved={add};
H.idbPrefix('item:').then(all=>{items=all;render()}).catch(()=>render());
render();
})();
