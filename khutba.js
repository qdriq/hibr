/* حِبر — خطبة الجمعة: the exact file cut to the printer's size, or the same words in a bigger font */
(function () {
'use strict';
const H=window.Hibr,T=window.PdfTools,{$,$$,mk}=H;
const R=2,W=H.PW*R,SYS='"Geeza Pro","Noto Naskh Arabic","Arial",sans-serif';
const KF={amiri:'Amiri',moshref:'MoshrefNaskh',noto:'Noto Naskh Arabic',plex:'IBM Plex Sans Arabic'};
const D={mode:'cut',font:'amiri',size:30,lh:190,justify:true,bold:true,lenMM:70,nocut:false,num:true,cq:'#b3161e',ch:'#1d4ed8',cb:'#111111',cutDir:'down',cutMM:48,cutLines:4,order:'ltr'};
let multi=false,S={...D,...H.ls.get('hibr.khutba',{})},src=[],blk=[],frames=[],sel=new Set(),fileName='خطبة',garbled=false,textFrom='';
const keep=()=>H.ls.set('hibr.khutba',S);
const txt=$('#kText');txt.value=H.ls.get('hibr.khutbaText','');textFrom=txt.value?'user':'';
const UNIT={lh:'٪',lenMM:' مم',cutMM:' مم'};

function sync(){
  $$('#v-khutba [data-k]').forEach(el=>{const v=S[el.dataset.k];if(el.type==='radio')el.checked=el.value===String(v);else if(el.type==='checkbox')el.checked=!!v;else el.value=v});
  $$('#v-khutba [data-o]').forEach(o=>{const k=o.dataset.o;o.textContent=H.arNum(S[k])+(UNIT[k]||'')});
  $('#kCutBox').hidden=S.mode!=='cut';$('#kOrderBox').hidden=!(multi&&S.mode==='cut');$('#kTextBox').hidden=S.mode!=='text';
  $('#kCutMMRow').hidden=S.cutDir!=='down';$('#kCutLinesRow').hidden=S.cutDir!=='side';
  $('#kGarbled').hidden=!(S.mode==='text'&&garbled&&(!txt.value.trim()||textFrom==='pdf'));
}
function setBusy(m){$('#kBusy').hidden=!m;if(m)$('#kBusy').textContent=m}

/* ---------- getting the sermon ---------- */
$('#kFile').addEventListener('change',async e=>{
  const files=[...(e.target.files||[])];e.target.value='';if(!files.length)return;
  setBusy('يفتح الخطبة…');src=[];blk=[];frames=[];garbled=false;
  try{
    for(const f of files){
      if(/pdf/i.test(f.type)||/\.pdf$/i.test(f.name)){const doc=await T.open(await f.arrayBuffer());for(let i=1;i<=doc.numPages;i++)src.push(T.pdfSource(await doc.getPage(i)));fileName=cleanName(f.name)}
      else{src.push(T.imgSource(await H.loadImg(URL.createObjectURL(f))));fileName='خطبة'}
    }
    await analyse();
    multi=pagesWithColumns();
    $('#kInfo').textContent=`✓ ${fileName} · ${H.arNum(src.length)} صفحة`;
    await pdfText();
    if(S.mode==='text'&&garbled&&textFrom!=='user'){S.mode='cut';keep()}
    sync();await build();
  }catch(err){H.toast('ما قدرت أفتح الملف. تأكد إنه PDF أو صور',3500)}
  setBusy(null);
});
$('#kDocx').addEventListener('change',async e=>{
  const f=e.target.files&&e.target.files[0];e.target.value='';if(!f)return;
  setBusy('يقرا ملف الوورد…');
  try{const t=await window.Docx.read(await f.arrayBuffer());if(!t.trim())throw new Error('empty');
    setText(t,'docx');fileName=cleanName(f.name);$('#kInfo').textContent=`✓ ${fileName} (وورد)`;S.mode='text';keep();sync();await build()}
  catch(err){H.toast(err&&err.message==='nodecompress'?'المتصفح قديم وما يقدر يقرا الوورد. حدّث الجهاز أو الصق النص':'ما قدرت أقرا ملف الوورد',3500)}
  setBusy(null);
});
$('#kPasteBtn').addEventListener('click',()=>{$('#pasteIn').value=textFrom==='user'||textFrom==='docx'?txt.value:'';$('#pasteDlg').hidden=false;setTimeout(()=>$('#pasteIn').focus(),50)});
$('#pasteNo').addEventListener('click',()=>{$('#pasteDlg').hidden=true});
$('#pasteOk').addEventListener('click',()=>{const t=$('#pasteIn').value.trim();$('#pasteDlg').hidden=true;if(!t)return;setText(t,'user');S.mode='text';keep();sync();build()});
function setText(t,from){txt.value=t;textFrom=from;H.ls.set('hibr.khutbaText',t)}
const cleanName=n=>String(n||'خطبة').replace(/\.[^.]+$/,'').replace(/[_]+/g,' ').trim().slice(0,40)||'خطبة';

async function analyse(){
  blk=[];
  for(let p=0;p<src.length;p++){
    const s=src[p],a=Math.min(1.5,1400/Math.max(s.w,s.h)),c=await s.render(null,a),m=T.inkMap(c,s.kind==='img'?150:200);
    for(const b of T.blocks(m,S.order==='ltr')){
      const rows=T.rowsOf(m,b.x0,b.y0,b.x1,b.y1);
      blk.push({page:p,rect:{x:b.x0/a,y:b.y0/a,w:(b.x1-b.x0)/a,h:(b.y1-b.y0)/a},rows,a,pitch:T.linePitch(rows,b.x1-b.x0)/a});
    }
  }
}
function pagesWithColumns(){const by={};for(const b of blk)(by[b.page]=by[b.page]||[]).push(b);
  return Object.values(by).some(list=>list.some(a=>list.some(b=>a!==b&&Math.abs(a.rect.y-b.rect.y)<a.rect.h*.3&&Math.abs(a.rect.x-b.rect.x)>a.rect.w*.5)))}
// the PDF's own words, used only when they are clean
async function pdfText(){
  const pages=src.filter(s=>s.kind==='pdf');if(!pages.length){garbled=false;return}
  let all='';
  try{for(const s of pages){const tc=await s.page.getTextContent();const items=tc.items.filter(i=>i.str&&i.str.trim()).map(i=>({s:i.str,x:i.transform[4],y:i.transform[5]}));
    items.sort((a,b)=>Math.abs(b.y-a.y)>3?b.y-a.y:b.x-a.x);let line=[],ly=null;const lines=[];
    for(const it of items){if(ly!==null&&Math.abs(it.y-ly)>3){lines.push(line.map(i=>i.s).join(' '));line=[]}line.push(it);ly=it.y}
    if(line.length)lines.push(line.map(i=>i.s).join(' '));all+=lines.join('\n')+'\n\n'}}catch(e){}
  const letters=(all.match(/\p{L}/gu)||[]).length,odd=(all.match(/[᐀-᣿Ⰰ-⹿ꀀ-꯿-]/g)||[]).length;
  garbled=!letters||odd/letters>.02||pagesWithColumns();   // columns of mini-pages come out in the wrong order, so they count as unreadable too
  if(!garbled&&textFrom!=='user'&&textFrom!=='docx')setText(all.trim(),'pdf');
}

/* ---------- the exact file, cut ---------- */
async function buildCut(){
  const out=[];
  for(let bi=0;bi<blk.length;bi++){
    const b=blk[bi],s=src[b.page],r=b.rect,rows=b.rows,toRow=u=>u*b.a,toU=y=>y/b.a;
    const T0=S.cutDir==='down'?r.w*(S.cutMM*H.DPMM/H.PW):b.pitch*S.cutLines;
    const cuts=[0];let y=0;
    while(r.h-y>T0*1.05){const lo=S.cutDir==='down'?y+T0*.72:y+T0-b.pitch*.45,hi=S.cutDir==='down'?y+T0:y+T0+b.pitch*.45;
      const c=toU(T.bestCut(rows,toRow(lo),toRow(hi)));if(c<=y+1)break;cuts.push(c);y=c}
    cuts.push(r.h);
    for(let i=0;i<cuts.length-1;i++){
      const rect={x:r.x,y:r.y+cuts[i],w:r.w,h:cuts[i+1]-cuts[i]};if(rect.h<2)continue;
      let c;
      if(S.cutDir==='down')c=await s.render(rect,Math.min(W/rect.w,8));
      else{const raw=await s.render(rect,Math.min(W/rect.h,10));c=mk(raw.height,raw.width);const x=c.getContext('2d');x.translate(0,raw.width);x.rotate(-Math.PI/2);x.drawImage(raw,0,0)}
      const m=H.mono(c,'text');if(!blankish(m))out.push(m);
      if(out.length%3===0)await H.frame();
    }
    setBusy(`يقص… ${H.arNum(bi+1)} من ${H.arNum(blk.length)}`);
  }
  return out;
}
function blankish(c){const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=16)if(d[i]<128)n++;return n<4}

/* ---------- the same words, bigger ---------- */
function parse(text){
  return String(text||'').replace(/\r/g,'').split(/\n\s*\n/).map(p=>p.trim()).filter(Boolean).map(p=>{
    let title=false;if(/^#\s*/.test(p)){title=true;p=p.replace(/^#\s*/,'')}
    p=p.replace(/\s*\n\s*/g,' ');
    const segs=[];let st={q:0,h:0,r:0,b:0},cur='';const push=()=>{if(cur){segs.push({t:cur,...st});cur=''}};
    for(let i=0;i<p.length;i++){const ch=p[i];
      if(ch==='*'&&p[i+1]==='*'){push();st={...st,b:st.b?0:1};i++;continue}
      if(ch==='{'||ch==='﴿'){push();st={...st,q:1};cur+=ch;continue}
      if(ch==='}'||ch==='﴾'){cur+=ch;push();st={...st,q:0};continue}
      if(ch==='«'){push();st={...st,h:1};cur+=ch;continue}
      if(ch==='»'){cur+=ch;push();st={...st,h:0};continue}
      if(ch==='['){push();st={...st,r:1};cur+=ch;continue}
      if(ch===']'){cur+=ch;push();st={...st,r:0};continue}
      cur+=ch}
    push();
    const pieces=[];let piece=[];
    for(const sg of segs){for(const pt of sg.t.split(/(\s+)/)){if(!pt)continue;if(/^\s+$/.test(pt)){if(piece.length){pieces.push(piece);piece=[]}continue}piece.push({...sg,t:pt})}}
    if(piece.length)pieces.push(piece);return {title,pieces};
  });
}
const fam=()=>`"${KF[S.font]||'Amiri'}", ${SYS}`;
const fontFor=(sg,title,size)=>`${(sg.b||title)?700:400} ${size*(sg.r?.62:1)*(title?1.18:1)}px ${fam()}`;
const colorFor=sg=>sg.r?'#555555':sg.q?S.cq:sg.h?S.ch:sg.b?S.cq:S.cb;
function layout(x,paras){
  const size=S.size*R,m=14*R,aw=W-2*m,lh=size*S.lh/100,lines=[];x.direction='rtl';
  for(const p of paras){
    let line=[],lw=0;x.font=fontFor({},p.title,size);const sp=x.measureText(' ').width;
    const flush=last=>{if(line.length)lines.push({pieces:line,w:lw,title:p.title,last,sp,lh:lh*(p.title?1.12:1)});line=[];lw=0};
    for(const pc of p.pieces){let pw=0;for(const sg of pc){x.font=fontFor(sg,p.title,size);sg.w=x.measureText(sg.t).width;pw+=sg.w}
      if(line.length&&lw+sp+pw>aw)flush(false);line.push({segs:pc,w:pw});lw=line.length>1?lw+sp+pw:pw}
    flush(true);if(lines.length)lines[lines.length-1].gapAfter=lh*.35;
  }
  return {lines,m,aw,size};
}
function drawLines(x,L,lines,y){
  x.direction='rtl';x.textAlign='right';x.textBaseline='alphabetic';
  for(const ln of lines){const base=y+ln.lh*.66;let xr,extra=0;
    if(ln.title)xr=W/2+ln.w/2;else{xr=W-L.m;if(S.justify&&!ln.last&&ln.pieces.length>1)extra=(L.aw-ln.w)/(ln.pieces.length-1)}
    for(const pc of ln.pieces){for(const sg of pc.segs){x.font=fontFor(sg,ln.title,L.size);x.fillStyle=x.strokeStyle=colorFor(sg);x.fillText(sg.t,xr,base);
        if(S.bold){x.lineWidth=Math.max(1,L.size*.035);x.lineJoin='round';x.strokeText(sg.t,xr,base)}xr-=sg.w}xr-=ln.sp+extra}
    y+=ln.lh+(ln.gapAfter||0)}
}
async function buildText(){
  const paras=parse(txt.value);if(!paras.length)return [];
  const L=layout(mk(W,10).getContext('2d'),paras),pad=10*R,maxH=S.nocut?Infinity:S.lenMM*H.DPMM*R-2*pad,groups=[];let cur=[],h=0;
  for(const ln of L.lines){if(cur.length&&h+ln.lh>maxH){groups.push(cur);cur=[];h=0}cur.push(ln);h+=ln.lh+(ln.gapAfter||0)}
  if(cur.length)groups.push(cur);
  const out=[];
  for(let i=0;i<groups.length;i++){const g=groups[i],gh=g.reduce((s,l)=>s+l.lh+(l.gapAfter||0),0),fh=S.nocut?Math.ceil(gh+2*pad):Math.round(S.lenMM*H.DPMM*R);
    const c=mk(W,Math.max(fh,gh+2*pad)),x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);drawLines(x,L,g,pad);
    if(S.num&&groups.length>1){x.font=`600 ${11*R}px "IBM Plex Sans Arabic",sans-serif`;x.fillStyle='#000';x.textAlign='left';x.direction='rtl';x.fillText(`${H.arNum(i+1)}/${H.arNum(groups.length)}`,6*R,c.height-5*R)}
    out.push(H.mono(c,'text'));if(i%4===3)await H.frame()}
  return out;
}

/* ---------- build + preview ---------- */
let gen=0;
async function build(){
  const my=++gen;
  const can=S.mode==='cut'?blk.length>0:!!txt.value.trim();
  if(!can){frames=[];show();return}
  setBusy(S.mode==='cut'?'يقص الخطبة…':'يرتب الكلام…');
  try{if(S.mode==='text'){const f=KF[S.font];try{await document.fonts.load(`700 40px "${f}"`,'بسم');await document.fonts.load(`40px "${f}"`,'بسم')}catch(e){}}
    const f=S.mode==='cut'?await buildCut():await buildText();if(my!==gen)return;frames=f;sel=new Set(frames.map((_,i)=>i));show()}
  catch(e){H.toast('صار خطأ وأنا أجهز الستيكرات')}
  setBusy(null);
}
function show(){
  const box=$('#kFrames');box.innerHTML='';
  if(!frames.length){$('#kCount').textContent=S.mode==='cut'&&!blk.length?'اختار ملف الخطبة فوق':S.mode==='text'&&!txt.value.trim()?'حط نص الخطبة فوق':'الستيكرات تطلع هني';$('#kSelBox').hidden=true;updSel();return}
  const cm=Math.round(frames.reduce((s,f)=>s+f.height,0)/H.DPMM/10);
  $('#kCount').textContent=`${H.arNum(frames.length)} ستيكر · تقريباً ${H.arNum(cm)} سم ورق`;$('#kSelBox').hidden=frames.length<2;
  frames.forEach((f,i)=>{const fig=document.createElement('figure');fig.className='kf';
    const lab=document.createElement('label'),cb=document.createElement('input');cb.type='checkbox';cb.checked=sel.has(i);
    cb.addEventListener('change',()=>{cb.checked?sel.add(i):sel.delete(i);updSel()});lab.append(cb,document.createTextNode(' '+H.arNum(i+1)));
    const v=mk(f.width,f.height);v.getContext('2d').drawImage(f,0,0);v.setAttribute('role','img');v.setAttribute('aria-label','ستيكر '+(i+1));
    fig.append(lab,v);box.append(fig)});
  updSel();
}
function updSel(){const n=sel.size;$('#kPrint').disabled=!n;$('#kPrintL').textContent=!frames.length?'اطبع':n===frames.length?`اطبع (${H.arNum(n)} ستيكر)`:`اطبع المحدد (${H.arNum(n)})`}
let tmr=0;const later=()=>{clearTimeout(tmr);tmr=setTimeout(build,280)};
$$('#v-khutba [data-k]').forEach(el=>{const ev=(el.type==='radio'||el.type==='checkbox')?'change':'input';
  el.addEventListener(ev,async()=>{const k=el.dataset.k;if(el.type==='radio'){if(!el.checked)return;S[k]=el.value}else if(el.type==='checkbox')S[k]=el.checked;else if(el.type==='range')S[k]=+el.value;else S[k]=el.value;keep();sync();
    if(k==='order'&&src.length){setBusy('يرتب الصفحات…');await analyse();setBusy(null)}later()})});
txt.addEventListener('input',()=>{textFrom='user';H.ls.set('hibr.khutbaText',txt.value);sync();later()});
document.addEventListener('hibr:density',()=>{if(!$('#v-khutba').hidden)later()});
document.addEventListener('hibr:view',e=>{if(e.detail==='khutba'){sync();if(!frames.length)later()}});
$('#kAll').addEventListener('click',()=>{sel=new Set(frames.map((_,i)=>i));$$('#kFrames input').forEach(c=>c.checked=true);updSel()});
$('#kNone').addEventListener('click',()=>{sel=new Set();$$('#kFrames input').forEach(c=>c.checked=false);updSel()});
$('#kPrint').addEventListener('click',()=>window.Printer.print(frames.filter((_,i)=>sel.has(i)),{name:fileName}));
['40px "Amiri"','700 40px "Amiri"','40px "Noto Naskh Arabic"','40px "IBM Plex Sans Arabic"'].forEach(f=>{try{document.fonts.load(f,'بسم الله').catch(()=>{})}catch(e){}});
sync();
window.Khutba={state:()=>({frames:frames.length,blocks:blk.length,garbled,mode:S.mode})};
})();
