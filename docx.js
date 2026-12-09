/* حِبر — read the exact words of a Word (.docx) sermon: paragraphs, centred titles, bold words */
(function () {
'use strict';
async function inflate(bytes){
  if(typeof DecompressionStream==='undefined')throw new Error('nodecompress');
  const s=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
async function unzipOne(buf,want){
  const b=new Uint8Array(buf),v=new DataView(buf);
  let e=b.length-22;while(e>=0&&v.getUint32(e,true)!==0x06054b50)e--;if(e<0)throw new Error('notzip');
  const n=v.getUint16(e+10,true);let p=v.getUint32(e+16,true);const dec=new TextDecoder();
  for(let i=0;i<n;i++){
    const method=v.getUint16(p+10,true),csize=v.getUint32(p+20,true),nl=v.getUint16(p+28,true),xl=v.getUint16(p+30,true),cl=v.getUint16(p+32,true),off=v.getUint32(p+42,true);
    const name=dec.decode(b.subarray(p+46,p+46+nl));
    if(name===want){const ln=v.getUint16(off+26,true),lx=v.getUint16(off+28,true),start=off+30+ln+lx,data=b.subarray(start,start+csize);
      return method===0?data:inflate(data)}
    p+=46+nl+xl+cl;
  }
  throw new Error('nodoc');
}
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
// → text in حِبر's simple markup: blank line between paragraphs, "# " for centred titles, **bold**
async function read(buf){
  const xml=new TextDecoder().decode(await unzipOne(buf,'word/document.xml'));
  const doc=new DOMParser().parseFromString(xml,'application/xml'),out=[];
  for(const p of doc.getElementsByTagNameNS(W,'p')){
    const jc=p.getElementsByTagNameNS(W,'jc')[0],center=jc&&/center/.test(jc.getAttributeNS(W,'val')||jc.getAttribute('w:val')||'');
    let s='',bold=false;
    const walk=node=>{for(const n of node.childNodes){
      if(n.namespaceURI!==W){continue}
      if(n.localName==='r'){
        const rp=n.getElementsByTagNameNS(W,'rPr')[0],bEl=rp&&(rp.getElementsByTagNameNS(W,'b')[0]||rp.getElementsByTagNameNS(W,'bCs')[0]);
        const isB=!!bEl&&!/^(0|false)$/.test(bEl.getAttributeNS(W,'val')||bEl.getAttribute('w:val')||'');
        let t='';for(const c of n.childNodes){if(c.namespaceURI!==W)continue;if(c.localName==='t')t+=c.textContent;else if(c.localName==='tab'||c.localName==='br')t+=' '}
        if(!t)continue;
        if(isB&&!bold&&t.trim()){s+='**';bold=true}else if(!isB&&bold){s=s.replace(/\s*$/,m=>'**'+m);bold=false}
        s+=t;
      }else if(n.localName==='hyperlink'||n.localName==='smartTag'||n.localName==='ins'||n.localName==='sdt'||n.localName==='sdtContent'||n.localName==='fldSimple')walk(n);
    }};
    walk(p);if(bold)s=s.replace(/\s*$/,m=>'**'+m);
    s=s.replace(/\*\*\s*\*\*/g,'').trim();
    if(!s)continue;
    out.push(center&&s.length<90&&!/^\*\*.*\*\*$/.test(s)?'# '+s.replace(/\*\*/g,''):center?'# '+s.replace(/\*\*/g,''):s);
  }
  return out.join('\n\n');
}
window.Docx={read};
})();
