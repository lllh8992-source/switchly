import { t } from './i18n.js';
import { isPro, isOwner } from './license.js';

// Backgrounds. The free plan has one ("default"); Pro can pick any of these,
// or use its own picture or video. Everything stays on this PC.
const KEY='switchly-bg', MEDIA='switchly-bg-media';
export const BGS=['default','aurora','space','grid','rain','lava','waves','fireflies','ripples','galaxy','mesh','embers','crown','media'];
const OWNER_BG=['embers','crown']; // only the owner key unlocks these
const label={default:'bg_default',aurora:'bg_aurora',space:'bg_space',grid:'bg_grid',rain:'bg_rain',lava:'bg_lava',waves:'bg_waves',fireflies:'bg_fireflies',ripples:'bg_ripples',embers:'bg_embers',galaxy:'bg_galaxy',mesh:'bg_mesh',crown:'bg_crown',media:'bg_media'};

const get=k=>{ try{ return localStorage.getItem(k); }catch(e){ return null; } };
const set=(k,v)=>{ try{ if(v==null) localStorage.removeItem(k); else localStorage.setItem(k,v); return true; }catch(e){ return false; } };

// ---- the user's own file lives in IndexedDB (videos are too big for localStorage) ----
const db=()=>new Promise((res,rej)=>{ const r=indexedDB.open('switchly',1); r.onupgradeneeded=()=>r.result.createObjectStore('kv'); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); });
async function idb(mode,fn){ const d=await db(); return new Promise((res,rej)=>{ const tx=d.transaction('kv',mode), rq=fn(tx.objectStore('kv')); tx.oncomplete=()=>res(rq.result); tx.onerror=()=>rej(tx.error); }); }
const mediaGet=()=>idb('readonly',s=>s.get('bg'));
const mediaSet=b=>idb('readwrite',s=>s.put(b,'bg'));
const mediaDel=()=>idb('readwrite',s=>s.delete('bg'));
let mediaURL=null;
async function mediaSource(){ if(mediaURL) return mediaURL; const b=await mediaGet(); if(!b) return null; mediaURL=URL.createObjectURL(b); return mediaURL; }

export function currentBg(){
  if(!isPro()) return 'default'; // more backgrounds are a Pro feature
  const b=get(KEY)||'aurora';
  if(OWNER_BG.includes(b) && !isOwner()) return 'aurora';
  return BGS.includes(b) && (b!=='media' || get(MEDIA)) ? b : 'default';
}

// ---- digital rain (canvas) ----
function rain(el,live){
  const c=document.createElement('canvas'); el.appendChild(c);
  const w=c.width=live?Math.ceil(innerWidth/2):160, h=c.height=live?Math.ceil(innerHeight/2):100;
  c.style.cssText='position:absolute;inset:0;width:100%;height:100%';
  const x=c.getContext('2d'), size=live?14:10, cols=Math.ceil(w/size), drops=Array.from({length:cols},()=>Math.random()*h/size);
  const rs=getComputedStyle(document.documentElement); let col='#4fc3f7', ct=0;
  const chars='01アイウエオカキクケコサシスセソ';
  const draw=()=>{
    x.fillStyle='rgba(5,10,18,.14)'; x.fillRect(0,0,w,h);
    if(!ct--){ ct=10; col=(rs.getPropertyValue('--accent')||'#4fc3f7').trim(); }
    x.fillStyle=col; x.font=size+'px monospace';
    drops.forEach((d,i)=>{ x.fillText(chars[Math.random()*chars.length|0],i*size,d*size); drops[i]=d*size>h&&Math.random()>.975?0:d+1; });
  };
  if(!live){ for(let i=0;i<40;i++) draw(); return; }
  let last=0, raf; const loop=ts=>{ if(ts-last>60&&!document.hidden){ last=ts; draw(); } raf=requestAnimationFrame(loop); };
  raf=requestAnimationFrame(loop); el._stop=()=>cancelAnimationFrame(raf);
}

// Fill an element with the artwork of one background type.
export function buildArt(el,type,src,kind){
  if(el._stop){ el._stop(); el._stop=null; }
  el.className=(el.className.split(' ').filter(c=>c && !c.startsWith('art-')).join(' ')+' art art-'+type).trim();
  el.style.removeProperty('--img'); el.textContent='';
  const add=(cls,css)=>{ const i=document.createElement('i'); i.className=cls; if(css) i.style.cssText=css; el.appendChild(i); };
  if(type==='aurora'){ add('a1'); add('a2'); add('a3'); }
  else if(type==='space'){
    add('neb');
    const n=el.id==='art'?90:36, r=Math.random;
    for(let k=0;k<n;k++) add('st'+(k%3?' st2':''),`left:${(r()*100).toFixed(1)}%;top:${(r()*100).toFixed(1)}%;animation-delay:${(-r()*6).toFixed(1)}s`);
  }
  else if(type==='grid'){ add('sun'); add('hz'); add('floor'); }
  else if(type==='rain'){ rain(el,el.id==='art'); }
  else if(type==='lava'){ add('l1'); add('l2'); add('l3'); add('l4'); }
  else if(type==='waves'){ add('w1'); add('w2'); add('w3'); }
  else if(type==='fireflies'){ const n=el.id==='art'?22:10, r=Math.random; for(let k=0;k<n;k++) add('ff',`left:${(r()*100).toFixed(1)}%;top:${(r()*100).toFixed(1)}%;--s:${(.6+r()*1.1).toFixed(2)};--dx:${(r()*160-80).toFixed(0)}px;--dy:${(r()*160-80).toFixed(0)}px;animation-duration:${(9+r()*9).toFixed(1)}s,${(2.5+r()*3).toFixed(1)}s;animation-delay:${(-r()*12).toFixed(1)}s,${(-r()*4).toFixed(1)}s`); }
  else if(type==='galaxy'){ add('gx1'); add('gx2'); add('gx3'); const n=el.id==='art'?40:16, r=Math.random; for(let k=0;k<n;k++) add('gs',`left:${(r()*100).toFixed(1)}%;top:${(r()*100).toFixed(1)}%;animation-delay:${(-r()*6).toFixed(1)}s;--z:${(1+r()*2).toFixed(1)}px`); }
  else if(type==='mesh'){ add('ms1'); add('ms2'); add('ms3'); add('ms4'); }
  else if(type==='embers'){ add('em0'); const n=el.id==='art'?16:8, r=Math.random; for(let k=0;k<n;k++) add('em',`left:${(r()*100).toFixed(1)}%;--s:${(.5+r()*1.2).toFixed(2)};--dx:${(r()*120-60).toFixed(0)}px;animation-duration:${(6+r()*7).toFixed(1)}s;animation-delay:${(-r()*12).toFixed(1)}s`); }
  else if(type==='crown'){ add('cr1'); add('cr2'); const n=el.id==='art'?18:8, r=Math.random; for(let k=0;k<n;k++) add('cs',`left:${(r()*100).toFixed(1)}%;top:${(r()*100).toFixed(1)}%;animation-delay:${(-r()*5).toFixed(1)}s`); }
  else if(type==='ripples'){ add('rp'); add('rp rp2'); add('rp rp3'); add('rp rp4'); }
  else if(type==='media' && src){
    if(kind==='video'){
      const v=document.createElement('video'); v.src=src; v.muted=true; v.loop=true; v.playsInline=true; v.preload='auto';
      v.className='mv'; if(el.id==='art'){ v.autoplay=true; v.play().catch(()=>{}); } else v.addEventListener('loadeddata',()=>{ try{ v.currentTime=.1; }catch(e){} });
      el.appendChild(v);
    } else el.style.setProperty('--img',`url("${src}")`);
  }
}

let token=0;
export async function applyBg(type=currentBg()){
  const my=++token;
  document.documentElement.dataset.bg=type;
  let src=null; if(type==='media'){ try{ src=await mediaSource(); }catch(e){} }
  if(my!==token) return;
  buildArt(document.getElementById('art'),src?'media':(type==='media'?'default':type),src,get(MEDIA));
  paintCurrent();
}
document.addEventListener('visibilitychange',()=>{ const v=document.querySelector('#art video'); if(v){ document.hidden?v.pause():v.play().catch(()=>{}); } });

async function paintCurrent(){
  const c=document.getElementById('bgcur'); if(!c) return;
  const ty=currentBg(); let src=null; if(ty==='media'){ try{ src=await mediaSource(); }catch(e){} }
  buildArt(c,ty,src,get(MEDIA)); c.style.position='relative'; c.style.inset='auto';
}

// shrink a picture so it is light to keep
function shrink(file){
  return new Promise((res,rej)=>{
    const url=URL.createObjectURL(file), im=new Image();
    im.onerror=()=>rej(new Error('image'));
    im.onload=()=>{
      const k=Math.min(1,2200/Math.max(im.width,im.height));
      const c=document.createElement('canvas'); c.width=Math.max(1,Math.round(im.width*k)); c.height=Math.max(1,Math.round(im.height*k));
      c.getContext('2d').drawImage(im,0,0,c.width,c.height); URL.revokeObjectURL(url);
      c.toBlob(b=>b?res(b):rej(new Error('blob')),'image/jpeg',.88);
    };
    im.src=url;
  });
}

export function initBackgrounds(toast){
  const $=s=>document.querySelector(s);
  const grid=$('#bggrid'), file=$('#bgfile');
  file.accept='image/*,video/mp4,video/webm';

  async function render(){
    grid.textContent='';
    const cur=currentBg(), hasMedia=!!get(MEDIA);
    let src=null; if(hasMedia){ try{ src=await mediaSource(); }catch(e){} }
    for(const ty of BGS){
      if(ty==='media' && !hasMedia) continue;
      if(OWNER_BG.includes(ty) && !isOwner()) continue;
      const b=document.createElement('button'); b.className='bgc'+(ty===cur?' on':''); b.dataset.bg=ty;
      const art=document.createElement('div'); art.className='art'; buildArt(art,ty,src,get(MEDIA)); b.appendChild(art);
      const l=document.createElement('span'); l.className='lbl'; l.textContent=t(label[ty]); b.appendChild(l);
      const k=document.createElement('span'); k.className='tick'; k.textContent='✓'; b.appendChild(k);
      b.onclick=()=>{ set(KEY,ty); applyBg(ty); render(); };
      if(ty==='media'){
        const rm=document.createElement('span'); rm.className='rm'; rm.textContent='✕'; rm.title=t('bg_remove');
        rm.onclick=async e=>{ e.stopPropagation(); try{ await mediaDel(); }catch(x){} if(mediaURL){ URL.revokeObjectURL(mediaURL); mediaURL=null; }
          set(MEDIA,null); set(KEY,'default'); applyBg('default'); render(); };
        b.appendChild(rm);
      }
      grid.appendChild(b);
    }
    const add=document.createElement('button'); add.className='bgc add'; add.title=t('bg_add'); add.textContent='+';
    add.onclick=()=>file.click(); grid.appendChild(add);
  }

  file.onchange=async()=>{
    const f=file.files[0]; file.value=''; if(!f) return;
    try{
      const isVideo=/^video\/(mp4|webm)$/.test(f.type), isImg=f.type.startsWith('image/');
      if(!isVideo && !isImg) throw new Error('type');
      if(isVideo && f.size>400*1048576) throw new Error('big');
      const blob=isVideo?f:await shrink(f);
      await mediaSet(blob);
      if(mediaURL){ URL.revokeObjectURL(mediaURL); mediaURL=null; }
      set(MEDIA,isVideo?'video':'image'); set(KEY,'media'); await applyBg('media'); render();
    }catch(e){ toast(t('bg_media_bad'),6000); }
  };

  const open=()=>{ render(); $('#bmodal').classList.add('on'); };
  const close=()=>$('#bmodal').classList.remove('on');
  $('#bgopen').onclick=open; $('#bclose').onclick=close;
  $('#bmodal').addEventListener('pointerdown',e=>{ if(e.target.id==='bmodal') close(); });
  document.addEventListener('keydown',e=>{ if(e.key==='Escape' && $('#bmodal').classList.contains('on')){ e.stopImmediatePropagation(); close(); } },true);
  applyBg();
  return {render};
}
