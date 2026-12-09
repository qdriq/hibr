/* حِبر — printing. Android / computers: straight to the printer over Bluetooth ("tiny" protocol of X6-type printers).
   iPhone: Apple lets no website use Bluetooth, so the print is saved to Photos and printed from the Tiny Print app.
   Packet: 51 78 | cmd | 00 | len lo | len hi | payload | crc8(payload) | FF */
(function () {
'use strict';
const H=window.Hibr,{$}=H;
const SERVICES=[0xae30,0xff00,'0000ff00-c243-40b9-ac41-a10ba3ad5d1a',0xaf30];
const WRITE_IDS=['0000ae01-0000-1000-8000-00805f9b34fb','0000ff02-0000-1000-8000-00805f9b34fb','0000ff02-c243-40b9-ac41-a10ba3ad5d1a'];
const NOTIFY_IDS=['0000ae02-0000-1000-8000-00805f9b34fb','0000ff01-0000-1000-8000-00805f9b34fb','0000ff03-0000-1000-8000-00805f9b34fb','0000ff01-c243-40b9-ac41-a10ba3ad5d1a','0000ff03-c243-40b9-ac41-a10ba3ad5d1a'];
const PAUSE='5178ae0101001070ff',RESUME='5178ae0101000000ff',ENERGY=[6000,7500,9000,10500,12000];

/* packets */
const CRC8=(()=>{const t=new Uint8Array(256);for(let i=0;i<256;i++){let c=i;for(let k=0;k<8;k++)c=c&0x80?((c<<1)^0x07)&255:(c<<1)&255;t[i]=c}return t})();
function crc8(b){let c=0;for(let i=0;i<b.length;i++)c=CRC8[(c^b[i])&255];return c}
function packet(cmd,payload){const p=payload instanceof Uint8Array?payload:Uint8Array.from(payload),o=new Uint8Array(p.length+8);
  o.set([0x51,0x78,cmd&255,0,p.length&255,(p.length>>8)&255]);o.set(p,6);o[6+p.length]=crc8(p);o[7+p.length]=0xff;return o}
function runs(color,count,out){while(count>127){out.push((color<<7)|127);count-=127}if(count>0)out.push((color<<7)|count)}
function rleLine(px){const out=[];let prev=px[0],n=1,black=prev?1:0;
  for(let i=1;i<px.length;i++){const v=px[i];if(v)black=1;if(v===prev)n++;else{runs(prev,n,out);prev=v;n=1}}
  if(black)runs(prev,n,out);if(!out.length)runs(prev,n,out);return out}
function packLsb(px){const o=new Uint8Array(Math.ceil(px.length/8));for(let i=0;i<px.length;i++)if(px[i])o[i>>3]|=1<<(i&7);return o}
function encodeJob(canvas,level){
  const w=canvas.width,h=canvas.height,d=canvas.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data;
  const lv=Math.max(1,Math.min(5,level||3)),speed=10,parts=[];
  parts.push(packet(0xa4,[0x30+lv]),packet(0xaf,[ENERGY[lv-1]&255,ENERGY[lv-1]>>8]),packet(0xbe,[0]),packet(0xbd,[speed]));
  const row=new Uint8Array(w),wb=Math.ceil(w/8);
  for(let y=0;y<h;y++){for(let x=0;x<w;x++)row[x]=d[(y*w+x)*4]<128?1:0;const r=rleLine(row);
    parts.push(r.length<=wb?packet(0xbf,r):packet(0xa2,packLsb(row)));if((y+1)%200===0)parts.push(packet(0xbd,[speed]))}
  parts.push(packet(0xbd,[12]),packet(0xa1,[0x30,0]),packet(0xa1,[0x30,0]),packet(0xbd,[12]),packet(0xa3,[0]));
  const len=parts.reduce((s,p)=>s+p.length,0),out=new Uint8Array(len);let o=0;for(const p of parts){out.set(p,o);o+=p.length}return out;
}

/* connection */
let dev=null,wr=null,paused=false,busy=false,cancel=false,chunk=120,pending=null;
const btAvailable=()=>!H.isIOS&&!!(navigator.bluetooth&&navigator.bluetooth.requestDevice);
const connected=()=>!!(dev&&dev.gatt&&dev.gatt.connected&&wr);
const hex=v=>[...new Uint8Array(v.buffer,v.byteOffset,v.byteLength)].map(b=>b.toString(16).padStart(2,'0')).join('');
function setStatus(){
  $('#prnDot').classList.toggle('on',connected());
  $('#prnName').textContent=connected()?(dev.name||'متصلة'):btAvailable()?'وصّل الطابعة':H.isIOS?'كيف أطبع؟':'الطابعة';
}
async function connect(){
  if(!btAvailable())return false;
  try{
    dev=await navigator.bluetooth.requestDevice({acceptAllDevices:true,optionalServices:SERVICES});
    dev.addEventListener('gattserverdisconnected',()=>{wr=null;setStatus()});
    H.toast('يتصل بالطابعة…');
    const srv=await dev.gatt.connect();let services=[];try{services=await srv.getPrimaryServices()}catch(e){}
    let note=null;wr=null;
    for(const s of services){let chars=[];try{chars=await s.getCharacteristics()}catch(e){continue}
      for(const c of chars){const id=String(c.uuid).toLowerCase();
        if(!wr&&(WRITE_IDS.includes(id)||(c.properties.writeWithoutResponse&&/^0000(ae|ff)/.test(id))))wr=c;
        if(!note&&(NOTIFY_IDS.includes(id)||(c.properties.notify&&/^0000(ae|ff)/.test(id))))note=c}
      if(wr)break}
    if(!wr)throw Object.assign(new Error('nochar'),{name:'NoChar'});
    if(note){try{await note.startNotifications();note.addEventListener('characteristicvaluechanged',e=>{const v=hex(e.target.value);if(v===PAUSE)paused=true;else if(v===RESUME)paused=false})}catch(e){}}
    chunk=/x6h/i.test(dev.name||'')?180:120;setStatus();H.toast('اتصلت بـ '+(dev.name||'الطابعة'));return true;
  }catch(e){
    wr=null;setStatus();
    if(e&&e.name==='NotFoundError')return false;
    if(e&&e.name==='NoChar')H.toast('هذا مو طابعة. اختار الطابعة (مثل X6)',3500);
    else if(e&&(e.name==='SecurityError'||e.name==='NotAllowedError'))H.toast('المتصفح منع البلوتوث هني. احفظها صورة بدال',3500);
    else H.toast('ما قدرت أتصل. تأكد إن الطابعة شغالة وقريبة',3500);
    return false;
  }
}
$('#prnChip').addEventListener('click',async()=>{
  if(connected()){dev.gatt.disconnect();dev=null;wr=null;setStatus();H.toast('انفصلت الطابعة');return}
  if(btAvailable()){await connect();return}
  $('#infoTxt').textContent=H.isIOS?'بالآيفون: جهّز اللي تبيه واضغط «اطبع»، بعدها «احفظ بالصور»، وافتح تطبيق Tiny Print واختار الصورة واطبع. Apple ما تخلي المواقع تكلم الطابعة على طول.'
    :'هالمتصفح ما يقدر يكلم الطابعة. افتح الموقع من Chrome بالأندرويد أو الكمبيوتر عشان يطبع على طول، أو احفظ الصورة واطبعها من تطبيق الطابعة.';
  $('#infoSheet').hidden=false;
});
$('#infoClose').addEventListener('click',()=>{$('#infoSheet').hidden=true});

/* streaming */
function progress(f,label){$('#prnBar').style.width=Math.round(f*100)+'%';if(label)$('#prnLabel').textContent=label}
async function stream(bytes){
  const nr=!!wr.writeValueWithoutResponse;let sent=0,n=0;
  for(let o=0;o<bytes.length;o+=chunk){
    if(cancel)return false;while(paused&&!cancel)await H.sleep(30);
    const part=bytes.slice(o,o+chunk);if(nr)await wr.writeValueWithoutResponse(part);else await wr.writeValue(part);
    sent+=part.length;if(++n%8===0)progress(sent/bytes.length,'يطبع… '+H.arNum(Math.round(sent/bytes.length*100))+'٪');
    await H.sleep(4);
  }
  return true;
}
async function printNow(frames){
  busy=true;cancel=false;paused=false;$('#prnProg').hidden=false;progress(0,'يجهّز…');
  try{
    const strip=frames.length>1?H.joinFrames(frames):frames[0];
    const done=await stream(encodeJob(strip,H.level()));
    if(!done){try{const t=new Uint8Array([...packet(0xa1,[0x30,0]),...packet(0xa3,[0])]);await (wr.writeValueWithoutResponse?wr.writeValueWithoutResponse(t):wr.writeValue(t))}catch(e){}H.toast('وقفت الطباعة')}
    else{progress(1,'خلصت');H.toast('انطبعت')}
  }catch(e){H.toast('انقطع الاتصال بالطابعة. وصّلها مرة ثانية',3500);wr=null;setStatus()}
  finally{busy=false;await H.sleep(500);$('#prnProg').hidden=true}
}
$('#prnCancel').addEventListener('click',()=>{cancel=true;$('#prnLabel').textContent='يوقف…'});

/* iPhone (and any browser without Bluetooth): save to Photos, then Tiny Print */
let files=[];
async function prepare(frames,name,split){
  const imgs=split?frames:H.longImages(frames);files=[];
  for(let i=0;i<imgs.length;i++){files.push({name:`${H.safeName(name)}${imgs.length>1?'-'+(i+1):''}.png`,blob:await H.canvasBlob(imgs[i])})}
  const u=URL.createObjectURL(files[0].blob);$('#iosImg').src=u;
  $('#iosSave').textContent=files.length>1?`احفظ ${H.arNum(files.length)} صور بالصور`:'احفظ بالصور';
  $('#iosSaveNote').textContent=H.isIOS?(files.length>1?'من القائمة اختار «حفظ الصور».':'من القائمة اختار «حفظ الصورة».'):'تنحفظ بالتنزيلات.';
}
async function openSave(frames,name){
  pending={frames,name};$('#iosSplit').checked=false;$('#iosSplitRow').hidden=frames.length<2;
  $('#iosT').textContent='جاهزة للطباعة';await prepare(frames,name,false);$('#iosSheet').hidden=false;$('#iosSave').focus();
}
$('#iosSplit').addEventListener('change',async e=>{if(pending)await prepare(pending.frames,pending.name,e.target.checked)});
$('#iosSave').addEventListener('click',async()=>{
  if(!files.length)return;const r=await H.saveImages(files);
  if(r!=='cancel'){$('#iosT').textContent='انحفظت ✓';H.toast(H.isIOS?'الحين افتح Tiny Print واطبعها':'انحفظت',3500)}
});
$('#iosClose').addEventListener('click',()=>{$('#iosSheet').hidden=true;pending=null});

/* bluetooth available but not connected */
$('#btConnect').addEventListener('click',async()=>{const p=pending;if(await connect()){$('#btSheet').hidden=true;pending=null;if(p)printNow(p.frames)}});
$('#btSaveInstead').addEventListener('click',()=>{const p=pending;$('#btSheet').hidden=true;if(p)openSave(p.frames,p.name)});
$('#btClose').addEventListener('click',()=>{$('#btSheet').hidden=true;pending=null});

/* iPhone, the quick way: copy the picture, then the «حبر» shortcut saves it to Photos and opens Tiny Print */
const SC_NAME='حبر',SC_LINK=window.HIBR_SHORTCUT||'',TP_STORE='https://apps.apple.com/app/id1585952175';
const canAuto=()=>H.isIOS&&!!(window.ClipboardItem&&navigator.clipboard&&navigator.clipboard.write);
const autoOn=()=>canAuto()&&H.ls.get('hibr.auto',false)===true;
function autoPrint(framesP,name){
  const blobP=Promise.resolve(framesP).then(fs=>H.canvasBlob(fs.length>1?H.joinFrames(fs):fs[0]));
  let item;try{item=new ClipboardItem({'image/png':blobP})}catch(e){return false}
  navigator.clipboard.write([item]).then(()=>{H.toast('يفتح Tiny Print…');location.href='shortcuts://run-shortcut?name='+encodeURIComponent(SC_NAME)})
    .catch(async()=>{H.toast('ما قدرت أنسخ الصورة. احفظها بالصور',3500);openSave(await framesP,name)});
  return true;
}
function openAuto(){
  $('#scAdd').hidden=!SC_LINK;if(SC_LINK)$('#scAdd').href=SC_LINK;$('#scBuild').open=!SC_LINK;
  $('#autoSheet').hidden=false;
}
$('#tpStore').href=TP_STORE;
$('#autoGo').addEventListener('click',()=>{H.ls.set('hibr.auto',true);H.ls.set('hibr.autoAsked',true);$('#autoSheet').hidden=true;
  const p=pending;pending=null;setHow();if(p)autoPrint(p.frames,p.name);else H.toast('تمام. من الحين «اطبع» يفتح Tiny Print',3500)});
$('#autoNo').addEventListener('click',async()=>{H.ls.set('hibr.auto',false);H.ls.set('hibr.autoAsked',true);$('#autoSheet').hidden=true;
  const p=pending;pending=null;setHow();if(p)openSave(await p.frames,p.name)});
$('#autoClose').addEventListener('click',()=>{$('#autoSheet').hidden=true;pending=null});
$('#iosAuto').addEventListener('click',()=>{const p=pending;$('#iosSheet').hidden=true;pending=p;openAuto()});
$('#howIosSetup').addEventListener('click',()=>{pending=null;openAuto()});
function setHow(){
  const on=autoOn();$('#howIosAuto').hidden=!on;$('#howIosSave').hidden=on;$('#iosAuto').hidden=!canAuto();
  $('#howIosSetup').textContent=on?'غيّر طريقة الطباعة':'خلّ «اطبع» يفتح Tiny Print بروحه';
}

/* frames: black/white canvases 384 wide (or a promise of them) */
async function print(frames,opts){
  opts=opts||{};
  if(busy){H.toast('فيه طباعة شغالة. انتظرها أو ألغها');return}
  if(!connected()&&!btAvailable()&&canAuto()){
    // must stay inside the tap, so no await before this
    if(autoOn()){autoPrint(frames,opts.name);return}
    if(!H.ls.get('hibr.autoAsked',false)){pending={frames:Promise.resolve(frames),name:opts.name};openAuto();return}
  }
  frames=await frames;
  if(!frames||!frames.length){H.toast('ما فيه شي ينطبع');return}
  if(connected())return printNow(frames);
  if(btAvailable()){pending={frames,name:opts.name};$('#btSheet').hidden=false;$('#btConnect').focus();return}
  return openSave(frames,opts.name);
}

$('#howIos').hidden=!H.isIOS;$('#howBt').hidden=!btAvailable();setHow();
setStatus();
window.Printer={print,connect,encodeJob,packet,crc8,rleLine,btAvailable};
})();
