/* حِبر — PDF and image sources: render whole pages or regions, find text blocks (mini-pages, columns) */
(function () {
'use strict';
const H=window.Hibr,{mk}=H;
function lib(){const L=window.pdfjsLib;if(!L)throw new Error('pdf.js missing');if(!L.GlobalWorkerOptions.workerSrc)L.GlobalWorkerOptions.workerSrc='lib/pdf.worker.min.js';return L}
async function open(buf){return lib().getDocument({data:new Uint8Array(buf),isEvalSupported:false}).promise}
async function renderRegion(page,scale,rect){ // rect in PDF points (top-left origin); null = whole page
  const vp=page.getViewport({scale}),r=rect||{x:0,y:0,w:vp.width/scale,h:vp.height/scale};
  const c=mk(r.w*scale,r.h*scale),x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
  await page.render({canvasContext:x,viewport:vp,transform:[1,0,0,1,-r.x*scale,-r.y*scale],background:'rgba(255,255,255,1)'}).promise;
  return c;
}
async function renderPage(buf,n,scale){const d=await open(buf),p=await d.getPage(n||1);return renderRegion(p,scale||2,null)}

/* source = {w,h (units), render(rect, scale) → canvas, analyse canvas} for a PDF page or an image */
function pdfSource(page){
  const vp=page.getViewport({scale:1});
  return {kind:'pdf',page,w:vp.width,h:vp.height,render:(rect,scale)=>renderRegion(page,scale,rect)};
}
function imgSource(img){
  return {kind:'img',img,w:img.width,h:img.height,render:async(rect,scale)=>{
    const r=rect||{x:0,y:0,w:img.width,h:img.height},c=mk(r.w*scale,r.h*scale),x=c.getContext('2d');
    x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.imageSmoothingQuality='high';x.drawImage(img,r.x,r.y,r.w,r.h,0,0,c.width,c.height);return c}};
}

/* ink map of a canvas (1 = ink) */
function inkMap(c,thr){
  const w=c.width,h=c.height,d=c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data,ink=new Uint8Array(w*h);
  thr=thr||200;
  // photos of paper: compare with the local paper brightness
  for(let i=0;i<w*h;i++){const l=.299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2];ink[i]=l<thr?1:0}
  return {w,h,ink};
}
function rowsOf(m,x0,y0,x1,y1){const r=new Int32Array(y1-y0);for(let y=y0;y<y1;y++){let n=0;const o=y*m.w;for(let x=x0;x<x1;x++)n+=m.ink[o+x];r[y-y0]=n}return r}
function colsOf(m,x0,y0,x1,y1){const c=new Int32Array(x1-x0);for(let y=y0;y<y1;y++){const o=y*m.w;for(let x=x0;x<x1;x++)c[x-x0]+=m.ink[o+x]}return c}
function trim(m,b){
  const r=rowsOf(m,b.x0,b.y0,b.x1,b.y1);let a=0,z=r.length-1;while(a<=z&&r[a]===0)a++;while(z>=a&&r[z]===0)z--;if(a>z)return null;
  const y0=b.y0+a,y1=b.y0+z+1,c=colsOf(m,b.x0,y0,b.x1,y1);let l=0,rr=c.length-1;while(l<=rr&&c[l]===0)l++;while(rr>=l&&c[rr]===0)rr--;
  return {x0:b.x0+l,x1:b.x0+rr+1,y0,y1};
}
function gaps(arr,min,noise){const out=[];let s=-1;for(let i=0;i<=arr.length;i++){const empty=i<arr.length&&arr[i]<=noise;if(empty&&s<0)s=i;if(!empty&&s>=0){if(i-s>=min&&s>0&&i<arr.length)out.push([s,i]);s=-1}}return out}
// recursive XY cut: rows first (top→bottom), then columns (right→left) — the order Arabic pages are read
// ltr = mini-pages laid out left to right (Word's "pages per sheet", as in the ministry files)
function blocks(m,ltr){
  const minH=Math.max(12,m.h*.04),minV=Math.max(10,m.w*.03),out=[];
  (function cut(b,depth){
    b=trim(m,b);if(!b)return;
    if(depth<6){
      const r=rowsOf(m,b.x0,b.y0,b.x1,b.y1),hg=gaps(r,minH,0);
      if(hg.length){let y=b.y0;for(const [s,e] of hg){cut({x0:b.x0,x1:b.x1,y0:y,y1:b.y0+s},depth+1);y=b.y0+e}cut({x0:b.x0,x1:b.x1,y0:y,y1:b.y1},depth+1);return}
      const c=colsOf(m,b.x0,b.y0,b.x1,b.y1),vg=gaps(c,minV,0);
      if(vg.length){const parts=[];let x=b.x0;for(const [s,e] of vg){parts.push({x0:x,x1:b.x0+s});x=b.x0+e}parts.push({x0:x,x1:b.x1});
        (ltr?parts:parts.reverse()).forEach(p=>cut({x0:p.x0,x1:p.x1,y0:b.y0,y1:b.y1},depth+1));return}
    }
    // drop tiny marks such as page numbers
    if((b.x1-b.x0)<m.w*.06&&(b.y1-b.y0)<m.h*.03)return;
    out.push(b);
  })({x0:0,y0:0,x1:m.w,y1:m.h},0);
  return out;
}
// average line pitch from the row-ink autocorrelation
function linePitch(r,width){
  const n=r.length;if(n<20)return Math.max(8,n);
  // 1) median distance between the starts of text bands
  const t=Math.max(2,(width||100)*.02),starts=[];let prev=false;
  for(let i=0;i<n;i++){const v=r[i]>t;if(v&&!prev)starts.push(i);prev=v}
  const d=[];for(let i=1;i<starts.length;i++)d.push(starts[i]-starts[i-1]);d.sort((a,b)=>a-b);
  const band=d.length>=2?d[d.length>>1]:0;
  // 2) first peak of the normalised autocorrelation
  let mean=0;for(const v of r)mean+=v;mean/=n;const z=Array.from(r,v=>v-mean);let s0=0;for(const v of z)s0+=v*v;s0=s0/n||1;
  const ac=L=>{let s=0;for(let i=0;i+L<n;i++)s+=z[i]*z[i+L];return s/(n-L)/s0};
  let peak=0,dipped=false,a1=ac(3),a2=ac(4);
  for(let L=4;L<Math.min(n/2,400);L++){const a3=ac(L+1);if(a2<0)dipped=true;if(dipped&&a2>=a1&&a2>=a3&&a2>.15){peak=L;break}a1=a2;a2=a3}
  if(band&&peak&&Math.abs(band-peak)/peak<.25)return (band+peak)/2;
  return peak||band||Math.max(8,n/3);
}
// best cut rows: within [lo,hi] the row with least ink (ties → middle of the empty run)
function bestCut(r,lo,hi){
  lo=Math.max(1,Math.floor(lo));hi=Math.min(r.length-1,Math.ceil(hi));if(hi<=lo)return Math.min(r.length,hi);
  let bv=Infinity,bi=hi;for(let i=lo;i<=hi;i++){const v=r[i]+(r[i-1]||0)*.5+(r[i+1]||0)*.5;if(v<bv||(v===bv&&Math.abs(i-(lo+hi)/2)<Math.abs(bi-(lo+hi)/2))){bv=v;bi=i}}
  return bi;
}
window.PdfTools={open,renderPage,renderRegion,pdfSource,imgSource,inkMap,blocks,rowsOf,linePitch,bestCut};
})();
