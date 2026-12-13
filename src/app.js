import { DEFAULT_CATS } from './data/cats.js';
import { denoiseBuffer } from './audio.js';
import { ease, back } from './renderer.js';
import { getSupportedMimeType, getExportSettings, validateExportBlob } from './export.js';

const $=id=>document.getElementById(id),cv=$('cv'),g=cv.getContext('2d');
let W=720,H=1280;
const EXPRESSIONS={neutral:{label:'Neutral',emoji:'😺'},happy:{label:'Happy',emoji:'😸'},surprised:{label:'Surprised',emoji:'😮'},sleepy:{label:'Sleepy',emoji:'😴'},excited:{label:'Excited',emoji:'🤩'},curious:{label:'Curious',emoji:'🤔'}};
function applyResolution(){const r=getExportSettings($('resolution').value);W=r.width;H=r.height;cv.width=W;cv.height=H;redraw();}
const THEMES=[
 {a:'#FF8A1F',b:'#E5446D',t:'#fff',s:'rgba(16,21,39,.35)'},
 {a:'#0FA3A3',b:'#101527',t:'#fff',s:'rgba(0,0,0,.3)'},
 {a:'#E5446D',b:'#2a1240',t:'#fff',s:'rgba(0,0,0,.3)'},
 {a:'#EEF1F7',b:'#C9D0E0',t:'#101527',s:'rgba(255,255,255,.5)'},
 {a:'#542E91',b:'#E14E79',t:'#fff',s:'rgba(0,0,0,.28)'},
 {a:'#153B50',b:'#36A3A0',t:'#fff',s:'rgba(0,0,0,.28)'},
 {a:'#F6C453',b:'#F08A5D',t:'#241B2F',s:'rgba(255,255,255,.35)'},
 {a:'#17223B',b:'#263859',t:'#F7F7F7',s:'rgba(0,0,0,.3)'}];
const FONT=s=>`800 ${s}px system-ui,"Segoe UI",Roboto,sans-serif`;
const S={raf:0,playing:false,amp:0,voiceUrl:null,cats:[],voices:[],stop:null};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));


// ---------- project autosave ----------
const PROJECT_KEY='reelmaker.project.v2';
function saveProject(){
  const project={};
  ['sceneText','vmode','voice','theme','anim','dur','handle','resolution','textPosition','showHandle','voiceonly'].forEach(id=>{
    const el=$(id);if(!el)return;
    project[id]=el.type==='checkbox'?el.checked:el.value;
  });
  try{localStorage.setItem(PROJECT_KEY,JSON.stringify(project))}
  catch(e){$('status').textContent='Project settings could not be saved. Your current export can still continue.'}
}
function restoreProject(){
  try{
    const p=JSON.parse(localStorage.getItem(PROJECT_KEY)||'{}');
    Object.entries(p).forEach(([id,value])=>{
      const el=$(id);if(!el)return;
      if(el.type==='checkbox')el.checked=!!value;
      else if(value!=null)el.value=String(value);
    });
  }catch(e){}
  modeUI();voUI();
}

/* ---------- cat photos ---------- */
const isNative=()=>!!(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform());
function addCat(src,mouth,mx,name,user,expression='neutral'){
  const img=new Image();img.onload=()=>redraw();img.src=src;
  S.cats.push({img,src,mouth,mx,name,on:true,user:!!user,expression:EXPRESSIONS[expression]?expression:'neutral'});renderThumbs();
}
function saveUser(){
  try{localStorage.setItem('reelmaker.cats',JSON.stringify(S.cats.filter(c=>c.user).map(c=>({src:c.src,mouth:c.mouth,mx:c.mx,name:c.name,expression:c.expression}))))}
  catch(e){$('status').textContent='This photo works now but couldn’t be saved for next time (storage full).'}
  try{localStorage.setItem('reelmaker.expressions',JSON.stringify(Object.fromEntries(S.cats.filter(c=>!c.user).map(c=>[c.name,c.expression]))))}catch(e){}
}
function renderThumbs(){
  const box=$('thumbs');box.innerHTML='';
  S.cats.forEach(c=>{
    const w=document.createElement('div');w.className='thw';
    const b=document.createElement('button');b.type='button';b.className='th';b.title=c.name;
    b.setAttribute('aria-pressed',c.on);b.setAttribute('aria-label',c.name);
    const im=new Image();im.src=c.src;im.alt='';b.appendChild(im);
    b.onclick=()=>{c.on=!c.on;b.setAttribute('aria-pressed',c.on);redraw()};w.appendChild(b);
    const ex=document.createElement('select');ex.className='expression-select';ex.setAttribute('aria-label','Expression for '+c.name);
    Object.entries(EXPRESSIONS).forEach(([value,item])=>{const op=document.createElement('option');op.value=value;op.textContent=item.label;ex.appendChild(op)});
    ex.value=c.expression||'neutral';ex.onchange=()=>{c.expression=ex.value;saveUser();redraw()};w.appendChild(ex);
    if(c.user){const x=document.createElement('button');x.type='button';x.className='rm';x.textContent='×';x.setAttribute('aria-label','Remove '+c.name);
      x.onclick=()=>{S.cats.splice(S.cats.indexOf(c),1);saveUser();renderThumbs();redraw()};w.appendChild(x)}
    box.appendChild(w);
  });
}
let savedExpressions={};try{savedExpressions=JSON.parse(localStorage.getItem('reelmaker.expressions')||'{}')}catch(e){}
DEFAULT_CATS.forEach(c=>addCat(c.src,c.mouth,c.mx,c.name,false,savedExpressions[c.name]||c.expression||'neutral'));
try{JSON.parse(localStorage.getItem('reelmaker.cats')||'[]').forEach(c=>addCat(c.src,c.mouth,c.mx,c.name,true,c.expression||'neutral'))}catch(e){}

/* ---------- crop tool ---------- */
const CR={img:null,cx:0,cy:0,zoom:1,mode:'move',mouth:null,queue:[],name:'',drag:null},cc=$('cropcv'),cg=cc.getContext('2d'),CZ=480;
const kOf=()=>CZ/Math.min(CR.img.naturalWidth,CR.img.naturalHeight)*CR.zoom;
function cropClamp(){const h=CZ/(2*kOf());CR.cx=Math.min(CR.img.naturalWidth-h,Math.max(h,CR.cx));CR.cy=Math.min(CR.img.naturalHeight-h,Math.max(h,CR.cy))}
function cropDraw(){
  const k=kOf(),h=CZ/(2*k);cg.fillStyle='#000';cg.fillRect(0,0,CZ,CZ);
  cg.drawImage(CR.img,CR.cx-h,CR.cy-h,2*h,2*h,0,0,CZ,CZ);
  if(CR.mouth){const x=(CR.mouth.ix-(CR.cx-h))*k,y=(CR.mouth.iy-(CR.cy-h))*k;
    cg.fillStyle='#e5446d';cg.strokeStyle='#fff';cg.lineWidth=4;cg.beginPath();cg.arc(x,y,14,0,7);cg.fill();cg.stroke()}
}
function setMode(m){
  CR.mode=m;$('mmove').setAttribute('aria-pressed',m==='move');$('mmouth').setAttribute('aria-pressed',m==='mouth');
  $('crophint').textContent=m==='move'?'Drag to move the photo. Use the slider to zoom.':'Tap or drag on the cat’s mouth. A pink dot shows where it will open.';
}
function cropNext(){
  const f=CR.queue.shift();if(!f)return;
  const url=URL.createObjectURL(f),im=new Image();
  im.onload=()=>{CR.img=im;CR.name=f.name.replace(/\.[^.]+$/,'');CR.zoom=1;CR.cx=im.naturalWidth/2;CR.cy=im.naturalHeight/2;CR.mouth=null;
    $('zoom').value=1;setMode('move');cropClamp();cropDraw();if(!$('crop').open)$('crop').showModal()};
  im.onerror=()=>{$('status').textContent='That file isn’t a photo I can open.';cropNext()};
  im.src=url;
}
const cpos=e=>{const r=cc.getBoundingClientRect();return{x:(e.clientX-r.left)*CZ/r.width,y:(e.clientY-r.top)*CZ/r.height}};
function placeMouth(p){const k=kOf(),h=CZ/(2*k);CR.mouth={ix:CR.cx-h+p.x/k,iy:CR.cy-h+p.y/k};cropDraw()}
cc.onpointerdown=e=>{cc.setPointerCapture(e.pointerId);const p=cpos(e);CR.drag=p;if(CR.mode==='mouth')placeMouth(p)};
cc.onpointermove=e=>{
  if(!CR.drag)return;const p=cpos(e);
  if(CR.mode==='mouth')placeMouth(p);
  else{const k=kOf();CR.cx-=(p.x-CR.drag.x)/k;CR.cy-=(p.y-CR.drag.y)/k;CR.drag=p;cropClamp();cropDraw()}
};
cc.onpointerup=cc.onpointercancel=()=>{CR.drag=null};
$('zoom').oninput=e=>{CR.zoom=+e.target.value;cropClamp();cropDraw()};
$('mmove').onclick=()=>setMode('move');$('mmouth').onclick=()=>setMode('mouth');
$('clearmouth').onclick=()=>{CR.mouth=null;cropDraw()};
$('cropcancel').onclick=()=>{$('crop').close();cropNext()};
$('crop').addEventListener('cancel',()=>{setTimeout(cropNext,0)});
$('cropok').onclick=()=>{
  const o=document.createElement('canvas');o.width=o.height=520;
  const k=kOf(),h=CZ/(2*k);o.getContext('2d').drawImage(CR.img,CR.cx-h,CR.cy-h,2*h,2*h,0,0,520,520);
  let m=null,mx=.5;
  if(CR.mouth){const x=(CR.mouth.ix-(CR.cx-h))*k/CZ,y=(CR.mouth.iy-(CR.cy-h))*k/CZ;if(x>0&&x<1&&y>0&&y<1){m=y;mx=x}}
  addCat(o.toDataURL('image/jpeg',.82),m,mx,CR.name||'My photo',true);saveUser();
  $('crop').close();cropNext();
};
$('addphoto').onclick=()=>$('catfile').click();
$('catfile').onchange=e=>{CR.queue=[...e.target.files];e.target.value='';cropNext()};
function catFor(i){
  const on=S.cats.filter(c=>c.on&&c.img.complete&&c.img.naturalWidth);
  return on.length?on[i%on.length]:null;
}

/* ---------- drawing ---------- */
function scenes(){const el=$('sceneText');return String((el&&el.value)||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean)}
function layout(text,size){
  g.font=FONT(size);
  const maxW=W-120,words=text.split(/\s+/),lines=[[]];let w=0;
  for(const wd of words){
    const ww=g.measureText(wd+' ').width;
    if(w+ww>maxW&&lines[lines.length-1].length){lines.push([]);w=0}
    lines[lines.length-1].push({wd,ww});w+=ww;
  }
  return lines;
}
function fit(text,maxH){
  let size=88;
  for(;size>32;size-=4){if(layout(text,size).length*size*1.22<maxH)break}
  return {size,L:layout(text,size)};
}
function drawCat(c,el,t,amp){
  if(!c)return;
  const Z=470,cy=H*.71,pop=back(el/.45),sw=Math.min(c.img.naturalWidth,c.img.naturalHeight);
  const sx=(c.img.naturalWidth-sw)/2,sy=(c.img.naturalHeight-sw)*(c.mouth?.5:.3);
  g.save();
  g.translate(W/2,cy-Math.abs(Math.sin(t*5))*amp*14);
  g.rotate(Math.sin(t*2.4)*.025+Math.sin(t*9)*amp*.04);
  const k=Math.max(.001,pop)*(1+amp*.05+Math.sin(t*2)*.008);g.scale(k,k);
  g.shadowColor='rgba(0,0,0,.35)';g.shadowBlur=36;g.shadowOffsetY=14;
  g.fillStyle='#fff';g.beginPath();g.roundRect(-Z/2-14,-Z/2-14,Z+28,Z+28,52);g.fill();
  g.shadowColor='transparent';
  g.beginPath();g.roundRect(-Z/2,-Z/2,Z,Z,40);g.clip();
  g.drawImage(c.img,sx,sy,sw,sw,-Z/2,-Z/2,Z,Z);
  const mood=EXPRESSIONS[c.expression]||EXPRESSIONS.neutral;
  g.save();g.fillStyle='rgba(16,21,39,.82)';g.beginPath();g.arc(Z*.34,-Z*.34,37,0,Math.PI*2);g.fill();
  g.font='44px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(mood.emoji,Z*.34,-Z*.34);g.restore();
  if(c.mouth&&amp>.05){
    const mx=-Z/2+c.mx*Z,my=-Z/2+c.mouth*Z,w=Z*(.03+amp*.025),h=Z*amp*.075;
    g.fillStyle='#3b0f1a';g.beginPath();g.ellipse(mx,my+h*.4,w,h,0,0,7);g.fill();
    g.fillStyle='#e8737f';g.beginPath();g.ellipse(mx,my+h*.8,w*.6,h*.45,0,0,7);g.fill();
  }
  g.restore();
}
function draw(i,el,est,t,list,amp){
  const th=THEMES[$('theme').value],anim=$('anim').value,line=String(list[i]||'');
  const p=Math.min(1,el/est);
  const gr=g.createLinearGradient(0,0,W*Math.cos(t*.3)*.5+W*.5,H);
  gr.addColorStop(0,th.a);gr.addColorStop(1,th.b);g.fillStyle=gr;g.fillRect(0,0,W,H);
  g.fillStyle=th.s;
  for(let k=0;k<3;k++){g.beginPath();g.arc(W*(.2+.3*k)+Math.sin(t*.6+k)*60,H*(.25+.25*k)+Math.cos(t*.5+k)*80,150+k*30,0,7);g.fill()}
  const {size,L}=fit(line,H*.34),lh=size*1.22,pos=$('textPosition')?.value||'center';
  const anchor=pos==='top'?H*.16:pos==='bottom'?H*.48:H*.27,y0=anchor-(L.length*lh)/2+size*.9;
  const nW=L.reduce((n,l)=>n+l.length,0),vis=Math.floor(Math.min(1,p/.7)*line.length);
  g.textBaseline='alphabetic';g.textAlign='left';g.fillStyle=th.t;g.font=FONT(size);
  let wi=0,ci=0;const sY=(1-ease(p/.25))*80,sA=ease(p/.2);
  L.forEach((ln,li)=>{
    let x=(W-ln.reduce((s,o)=>s+o.ww,0))/2;
    ln.forEach(o=>{
      const y=y0+li*lh;
      if(anim==='pop'){
        const k=back((p-wi/nW*.55)/.18);
        if(k>0){g.save();g.translate(x+o.ww/2,y-size*.3);g.scale(k,k);g.globalAlpha=Math.min(1,k*2);g.fillText(o.wd,-o.ww/2,size*.3);g.restore()}
      }else if(anim==='slide'){g.save();g.globalAlpha=sA;g.fillText(o.wd,x,y+sY);g.restore()}
      else g.fillText(o.wd.slice(0,Math.max(0,Math.min(o.wd.length+1,vis-ci))),x,y);
      x+=o.ww;wi++;ci+=o.wd.length+1;
    });
  });
  drawCat(catFor(i),el,t,amp);
  g.fillStyle='rgba(255,255,255,.35)';g.fillRect(40,56,W-80,8);
  g.fillStyle=th.t;g.fillRect(40,56,(W-80)*Math.min(1,(i+p)/list.length),8);
  g.font='700 30px system-ui,sans-serif';g.textAlign='center';g.globalAlpha=.85;
  if($('showHandle')?.checked){g.fillText($('handle').value,W/2,H-60)}g.globalAlpha=1;
}
function redraw(){if(!S.cats.length)$('thumbs').textContent='No cat photos loaded yet. Use “Add more cat photos” below.';if(!S.playing)draw(0,.9,3,.9,scenes().length?scenes():[' '],0)}

/* ---------- voices ---------- */
const hasWebTTS=!!(window.speechSynthesis&&window.SpeechSynthesisUtterance);
const nativeTTS=()=>(isNative()&&window.Capacitor.Plugins&&window.Capacitor.Plugins.TextToSpeech)||null;
const nativeFile=()=>(isNative()&&window.Capacitor.Plugins&&window.Capacitor.Plugins.TtsFile)||null;
const ttsAvailable=()=>!!(nativeFile()||nativeTTS()||hasWebTTS);
const cleanVoice=()=>!!nativeFile();
const VO=()=>$('voiceonly').checked;

async function loadVoices(){
  const list=[['English (India)','en-IN'],['Hindi','hi-IN'],['English (US)','en-US']].map(([l,c])=>({label:'Automatic: '+l,lang:c}));
  try{
    const nf=nativeFile(),n=nativeTTS();
    if(nf){
      const r=await nf.getVoices(),vs=(r.voices||[]).filter(v=>/^(en|hi)/i.test(v.lang)).sort((a,b)=>(/-IN$/i.test(b.lang)?1:0)-(/-IN$/i.test(a.lang)?1:0));
      vs.forEach(v=>list.push({label:v.name+' ('+v.lang+')',lang:v.lang,name:v.name}));
    }else if(n){const r=await n.getSupportedVoices();(r.voices||[]).forEach((v,k)=>list.push({label:v.name+' ('+v.lang+')',lang:v.lang,idx:k}))}
    else if(hasWebTTS){speechSynthesis.getVoices().forEach(v=>list.push({label:v.name+' ('+v.lang+')',lang:v.lang,web:v}))}
  }catch(e){}
  const cur=$('voice').value;S.voices=list;
  $('voice').innerHTML=list.map((x,k)=>`<option value="${k}">${x.label}</option>`).join('');
  if(cur&&list[+cur])$('voice').value=cur;
}
loadVoices();setTimeout(loadVoices,1500);setTimeout(loadVoices,4000);
if(hasWebTTS)speechSynthesis.onvoiceschanged=loadVoices;
function modeUI(){
  const m=$('vmode').value;
  $('voicewrap').hidden=m!=='tts';$('recvoice').hidden=m!=='mic';$('voicefilewrap').hidden=m!=='mic';
  $('vhint').textContent=m==='tts'?'Scene length follows the voice. Choose an en-IN or hi-IN voice for Indian accents.':m==='mic'?'Press Record, then read each line as it appears. The cat opens its mouth to your voice.':'';
}
function voUI(){
  const on=VO();$('music').disabled=on;
  $('vohint').textContent=on?'Background music is ignored, and your recorded voice is cleaned up.':'Background music and your voice are mixed as they are.';
}
$('voiceonly').onchange=voUI;voUI();
$('vmode').onchange=modeUI;modeUI();

/* ---------- timeline ---------- */
async function play(o={}){
  if(S.stop)S.stop();
  const list=scenes();if(!list.length)return;
  let mode=o.silent?'none':$('vmode').value;const vsel=S.voices[$('voice').value]||S.voices[0]||{lang:'en-IN'};const dur=Math.max(1.5,+$('dur').value||3);
  if(mode==='tts'&&!ttsAvailable()){mode='none';$('status').textContent='No computer voice found on this device, so this plays without sound. Use “My own voice” or upload a voice file.'}
  let est=list.map(s=>mode==='tts'?Math.max(2,s.split(/\s+/).length*.42):dur);
  let i=0,t0=performance.now(),g0=t0,fin=false,ttsEnd=0,speaking=false,pulse=0,an,buf,ael,mel,ctx=o.ctx;
  S.playing=true;S.amp=0;
  let abufs=null,cur=null,micBuf=null;
  if(mode==='tts'&&cleanVoice()){
    S.playing=false;
    if(S.preparing){return}
    S.preparing=true;
    try{
      ctx=ctx||S.actx||(S.actx=new AudioContext());await ctx.resume();
      abufs=[];
      for(let k=0;k<list.length;k++){
        $('status').textContent='Preparing voice… '+(k+1)+' of '+list.length;
        const r=await nativeFile().synthesize({text:list[k],lang:vsel.lang,voiceName:vsel.name||'',rate:1});
        abufs.push(await ctx.decodeAudioData(Uint8Array.from(atob(r.data),c=>c.charCodeAt(0)).buffer));
      }
      mode='ttsfile';est=abufs.map(b=>Math.max(1.8,b.duration+.45));
      $('status').textContent=o.ctx?'Recording…':'Playing preview…';
    }catch(e){
      abufs=null;$('status').textContent='Couldn’t prepare the clean voice ('+((e&&e.message)||e)+'). Using the basic voice instead.';
    }finally{S.preparing=false}
    S.playing=true;
  }
  if(mode==='ttsfile'){
    an=ctx.createAnalyser();an.fftSize=512;buf=new Uint8Array(an.fftSize);
    if(o.dest)an.connect(o.dest);else an.connect(ctx.destination);
  }
  const startBuf=k=>{
    if(!abufs)return;
    try{if(cur)cur.stop()}catch(e){}
    cur=ctx.createBufferSource();cur.buffer=abufs[k];cur.connect(an);cur.start();
  };
  const speak=txt=>{
    const v=S.voices[$('voice').value]||S.voices[0]||{lang:'en-IN'},n=nativeTTS();
    speaking=true;ttsEnd=0;
    const done=()=>{speaking=false;ttsEnd=performance.now()};
    const fail=e=>{$('status').textContent='Voice problem: '+((e&&e.message)||e||'unknown');done()};
    if(n){
      const q={text:txt,lang:v.lang,rate:1,pitch:1,volume:1};if(v.idx!=null)q.voice=v.idx;
      n.speak(q).then(done,fail);
    }else{
      const u=new SpeechSynthesisUtterance(txt);if(v.web)u.voice=v.web;u.lang=v.lang;u.rate=1.02;
      u.onstart=()=>{speaking=true;ttsEnd=0};u.onboundary=()=>{pulse=1};u.onend=done;u.onerror=done;
      speechSynthesis.cancel();speechSynthesis.speak(u);
    }
  };
  if(mode==='mic'&&S.voiceUrl&&!o.recordVoice){
    try{
      ctx=ctx||S.actx||(S.actx=new AudioContext());await ctx.resume();
      $('status').textContent=VO()?'Cleaning your voice…':'Loading your voice…';
      let vb=await ctx.decodeAudioData(await (await fetch(S.voiceUrl)).arrayBuffer());
      if(VO())vb=await denoiseBuffer(vb,ctx);
      micBuf=vb;an=ctx.createAnalyser();an.fftSize=512;buf=new Uint8Array(an.fftSize);
      if(o.dest)an.connect(o.dest);else an.connect(ctx.destination);
      $('status').textContent=o.ctx?'Recording…':'Playing preview…';
    }catch(e){micBuf=null;an=null;$('status').textContent='Couldn’t play the voice file: '+e.message}
  }
  const mf=VO()?null:$('music').files[0];
  if(mf&&!o.ctx){mel=new Audio(URL.createObjectURL(mf));mel.loop=true;mel.volume=.35;mel.play().catch(()=>{})}
  const finish=()=>{
    if(fin)return;fin=true;S.playing=false;S.stop=null;cancelAnimationFrame(S.raf);
    try{const n=nativeTTS();if(n)n.stop().catch(()=>{});else if(hasWebTTS)speechSynthesis.cancel()}catch(e){}
    try{if(cur)cur.stop()}catch(e){}
    if(ael)ael.pause();if(mel)mel.pause();
    draw(list.length-1,est[est.length-1],est[est.length-1],(performance.now()-g0)/1000,list,0);
    if(o.onEnd)setTimeout(o.onEnd,400);
  };
  S.stop=()=>{if(o.onAbort)o.onAbort();finish()};
  t0=g0=performance.now();
  if(micBuf){try{cur=ctx.createBufferSource();cur.buffer=micBuf;cur.connect(an);cur.start()}catch(e){$('status').textContent='Voice problem: '+e.message}}
  try{if(mode==='ttsfile')startBuf(0);else if(mode==='tts')speak(list[0])}catch(e){$('status').textContent='Voice problem: '+e.message}
  const tick0=now=>{
    if(fin)return;
    const el=(now-t0)/1000,t=(now-g0)/1000;let target=0;
    if(mode==='tts'){pulse=Math.max(0,pulse-.05);const wv=.6+.4*Math.abs(Math.sin(Math.floor(t*3.7)*12.9898));target=speaking?(.12+.88*Math.abs(Math.sin(t*14)))*wv*(.8+.2*pulse):0}
    else if(an){an.getByteTimeDomainData(buf);let s=0;for(const v of buf){const d=(v-128)/128;s+=d*d}target=Math.min(1,Math.sqrt(s/buf.length)*5)}
    S.amp+=(target-S.amp)*.6;
    const adv=mode==='tts'?((ttsEnd&&now-ttsEnd>350&&el>1.2)||el>est[i]*2+2):el>=est[i];
    if(adv){i++;if(i>=list.length){finish();return}t0=now;ttsEnd=0;if(mode==='ttsfile')startBuf(i);else if(mode==='tts')speak(list[i])}
    draw(i,(now-t0)/1000,est[i],t,list,S.amp);
    S.raf=requestAnimationFrame(tick);
  };
  const tick=now=>{try{tick0(now)}catch(e){$('status').textContent='Preview problem: '+e.message;finish()}};
  S.raf=requestAnimationFrame(tick);
}

$('play').onclick=()=>{$('out').innerHTML='';$('status').textContent='Playing preview…';play({onEnd:()=>{$('status').textContent='Preview finished.'}})};

/* ---------- record my voice ---------- */
$('recvoice').onclick=async()=>{
  const st=$('status'),btn=$('recvoice');
  if(!navigator.mediaDevices||!window.MediaRecorder){st.textContent='Microphone recording isn’t available here.';return}
  let ms;
  try{ms=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}})}
  catch(e){st.textContent='Microphone blocked. Allow it in the address bar, then try again.';return}
  btn.disabled=true;
  for(let k=3;k>0;k--){st.textContent='Get ready… '+k;await sleep(900)}
  st.textContent='Recording. Read each line as it appears.';
  const r=new MediaRecorder(ms),ch=[];
  r.ondataavailable=e=>e.data.size&&ch.push(e.data);
  r.onstop=()=>{
    ms.getTracks().forEach(t=>t.stop());
    if(S.voiceUrl)URL.revokeObjectURL(S.voiceUrl);
    S.voiceUrl=URL.createObjectURL(new Blob(ch,{type:r.mimeType||'audio/webm'}));
    btn.disabled=false;st.textContent='Voice saved. Press Preview to hear it with the cat.';
  };
  r.start();
  play({recordVoice:true,silent:true,onEnd:()=>setTimeout(()=>r.stop(),300),onAbort:()=>{btn.disabled=false;r.state!=='inactive'&&r.stop()}});
};

$('voicefile').onchange=e=>{
  const f=e.target.files[0];if(!f)return;
  if(S.voiceUrl)URL.revokeObjectURL(S.voiceUrl);S.voiceUrl=URL.createObjectURL(f);
  const a=new Audio(S.voiceUrl);
  a.onloadedmetadata=()=>{const n=scenes().length||1;$('dur').value=Math.max(1.5,Math.min(8,+(a.duration/n).toFixed(1)));$('status').textContent='Voice file loaded. Scene length set to '+$('dur').value+' seconds to fit it. Press Preview.'};
};

async function blobToBase64(blob){
  return await new Promise((resolve,reject)=>{
    const fr=new FileReader();
    fr.onload=()=>resolve(String(fr.result).split(',')[1]||'');
    fr.onerror=()=>reject(new Error('Could not read the exported video.'));
    fr.readAsDataURL(blob);
  });
}
async function saveNativeToDevice(blob,ext){
  const plugin=window.Capacitor?.Plugins?.ReelExport;
  if(!plugin?.saveToGallery)throw new Error('Device gallery saving is unavailable in this build. Install the latest APK.');
  const data=await blobToBase64(blob);
  const result=await plugin.saveToGallery({data,fileName:'reel-'+Date.now()+'.'+ext,mimeType:blob.type||('video/'+ext)});
  return result?.uri||'';
}
async function shareNative(blob,ext){
  const {Filesystem,Share}=window.Capacitor.Plugins;
  const data=await blobToBase64(blob);
  const res=await Filesystem.writeFile({path:'reel-'+Date.now()+'.'+ext,data,directory:'CACHE'});
  await Share.share({title:'My reel',text:'Created with Reel Maker',url:res.uri,dialogTitle:'Share your reel'});
}

/* ---------- export ---------- */
window.addEventListener('error',e=>{$('status').textContent='Error: '+e.message});
$('rec').onclick=async()=>{
  const st=$('status'),btn=$('rec'),out=$('out'),mode=$('vmode').value;
  out.innerHTML='';
  if(btn.disabled)return;
  if(scenes().length>24){st.textContent='For a stable export, use 24 scenes or fewer. Split longer reels into two exports.';return}
  if(!window.MediaRecorder||!cv.captureStream){st.textContent=isNative()?'Video export isn’t available on this device. Update “Android System WebView” and “Google Chrome” in the Play Store, then try again.':'This browser can’t export video. Open the app in Chrome or Edge.';return}
  if(mode==='mic'&&!S.voiceUrl){st.textContent='Record your voice first, then export.';return}
  if(mode==='tts'&&!ttsAvailable()){st.textContent='No computer voice found on this device. Turn on Google Text-to-Speech in Android Settings, or pick “My own voice”.';return}
  if(VO()&&mode==='tts'&&!cleanVoice()&&!(navigator.mediaDevices&&navigator.mediaDevices.getDisplayMedia)){
    st.textContent='Voice only needs the Android app’s clean voice. Install the newest APK, or choose “My own voice”.';return}
  btn.disabled=true;
  try{
    const exportSettings=getExportSettings($('resolution').value);
    W=exportSettings.width;H=exportSettings.height;cv.width=W;cv.height=H;redraw();
    const stream=cv.captureStream(24),mf=VO()?null:$('music').files[0];let ctx,dest;
    if(mode==='tts'&&!cleanVoice()){
      const md=navigator.mediaDevices;
      if(md&&md.getDisplayMedia){
        st.textContent='In the popup choose “This tab” and tick “Share tab audio”, so the voice gets recorded.';
        const ds=await md.getDisplayMedia({video:true,audio:true,preferCurrentTab:true});
        ds.getVideoTracks().forEach(t=>t.stop());
        const at=ds.getAudioTracks();
        if(at.length)at.forEach(t=>stream.addTrack(t));
        else st.textContent='No tab audio was shared, so this video will be silent. Try again and tick “Share tab audio”.';
      }else if(md&&md.getUserMedia){
        st.textContent='Recording the voice through the microphone. Turn the volume up and keep the room quiet.';
        const ms=await md.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
        ms.getAudioTracks().forEach(t=>stream.addTrack(t));
      }else throw new Error('This page can’t use the microphone. Host it on GitHub Pages (https) and try again.');
    }else if(mode==='mic'||mode==='tts'||mf){
      ctx=new AudioContext();await ctx.resume();dest=ctx.createMediaStreamDestination();
      if(mf){const me=new Audio(URL.createObjectURL(mf));me.loop=true;const s=ctx.createMediaElementSource(me),gn=ctx.createGain();gn.gain.value=mode!=='none'?.25:.6;s.connect(gn);gn.connect(dest);me.play().catch(()=>{});S.me=me}
      dest.stream.getAudioTracks().forEach(t=>stream.addTrack(t));
    }
    const mime=getSupportedMimeType(MediaRecorder);
    const isMp4=mime.includes('mp4');
    const srcNote=(VO()?'Voice only is on. ':'')+(mode==='tts'?(cleanVoice()?'Voice: clean, no microphone. ':'Voice: recorded through the microphone, so it may pick up noise. '):mode==='mic'?'Voice: your recording'+(VO()?' (noise removed). ':'. '):'No voice. ');
    st.textContent=srcNote+'Export optimized for Android stability at 24 fps. '+(isMp4?'Recording as H.264 MP4, ready for Instagram. ':(isNative()?'This device can’t make Instagram-ready MP4, so this will be WebM. ':'This browser can’t make Instagram-ready MP4, so this will be WebM. '))+(isNative()?'Keep the app open on this screen.':'Keep this tab open and visible.');
    const rec=new MediaRecorder(stream,{...(mime?{mimeType:mime}:{}),videoBitsPerSecond:exportSettings.videoBitsPerSecond,audioBitsPerSecond:exportSettings.audioBitsPerSecond}),chunks=[];
    rec.ondataavailable=e=>e.data&&e.data.size&&chunks.push(e.data);
    rec.onerror=e=>{st.textContent='Recording failed: '+(e.error&&e.error.message||'unknown error');btn.disabled=false};
    rec.onstop=()=>{
      if(S.me){S.me.pause();S.me=null}if(ctx)ctx.close();
      stream.getTracks().forEach(t=>t.stop());
      const type=rec.mimeType||mime||'video/webm',ext=type.includes('mp4')?'mp4':'webm';
      const blob=new Blob(chunks,{type:type.split(';')[0]|| (ext==='mp4'?'video/mp4':'video/webm')});
      const check=validateExportBlob(blob);
      if(!check.ok){st.textContent='Export failed validation: '+check.reason+'. Try a lower resolution or another browser.';btn.disabled=false;return}
      const url=URL.createObjectURL(blob);
      out.innerHTML='<video controls playsinline src="'+url+'" style="width:100%;max-width:240px;border-radius:12px;margin-top:12px"></video><p><a id="dl" href="'+url+'" download="reel.'+ext+'">Download reel.'+ext+'</a></p>';
      if(isNative()){
        const localBtn=document.createElement('button');localBtn.type='button';localBtn.className='go';localBtn.textContent='Save to device';
        localBtn.onclick=async()=>{localBtn.disabled=true;try{await saveNativeToDevice(blob,ext);st.textContent='Saved to your device: Movies / Reel Maker.'}catch(e){st.textContent='Couldn’t save to device: '+e.message}finally{localBtn.disabled=false}};
        const shareBtn=document.createElement('button');shareBtn.type='button';shareBtn.className='mic';shareBtn.textContent='Share reel';
        shareBtn.onclick=async()=>{shareBtn.disabled=true;try{await shareNative(blob,ext);st.textContent='Share sheet opened.'}catch(e){st.textContent='Couldn’t share: '+e.message}finally{shareBtn.disabled=false}};
        out.append(localBtn,shareBtn);$('dl').hidden=true;
      }else{
        const shareBtn=document.createElement('button');shareBtn.type='button';shareBtn.className='mic';shareBtn.textContent='Share reel';
        shareBtn.onclick=async()=>{
          try{const file=new File([blob],'reel.'+ext,{type:blob.type});if(navigator.canShare&&navigator.canShare({files:[file]}))await navigator.share({files:[file],title:'My reel'});else st.textContent='Sharing files is not supported here. Use Download reel.'+ext+' instead.'}
          catch(e){if(e.name!=='AbortError')st.textContent='Couldn’t share: '+e.message}
        };
        out.appendChild(shareBtn);try{$('dl').click()}catch(e){}
      }
      btn.disabled=false;
      st.textContent=isNative()?'Your reel is ready. Choose Save to device or Share reel.':'Your reel is ready. Download it or use Share reel.'+(ext==='webm'?' Exported as WebM because MP4 encoding is unavailable on this device.':'');
    };
    rec.start(250);
    play({ctx,dest,onEnd:()=>setTimeout(()=>rec.stop(),400),onAbort:()=>{if(rec.state!=='inactive')rec.stop()}});
  }catch(err){
    st.textContent='Export failed: '+err.message;btn.disabled=false;
  }
};

$('resolution').addEventListener('change',applyResolution);
['sceneText','theme','anim','handle'].forEach(id=>['input','change','keyup'].forEach(ev=>$(id).addEventListener(ev,()=>{if(S.playing&&!S.raf)S.playing=false;redraw()})));
restoreProject();
['sceneText','vmode','voice','theme','anim','dur','handle','resolution','textPosition','showHandle','voiceonly'].forEach(id=>{
  const el=$(id);if(!el)return;
  ['input','change'].forEach(ev=>el.addEventListener(ev,saveProject));
});
window.addEventListener('pagehide',saveProject);
applyResolution();
if('serviceWorker'in navigator&&!isNative())navigator.serviceWorker.register('sw.js').catch(()=>{});
