import { t } from './i18n.js';
import { isPro } from './license.js';

// Backgrounds the user can pick in Settings. The choice (and the user's own
// picture) is kept in localStorage on this PC only.
const KEY='switchly-bg', IMG='switchly-bg-img';
export const BGS=['default','aurora','space','grid','custom'];

const get=k=>{ try{ return localStorage.getItem(k); }catch(e){ return null; } };
const set=(k,v)=>{ try{ if(v==null) localStorage.removeItem(k); else localStorage.setItem(k,v); return true; }catch(e){ return false; } };

export function currentBg(){
  if(!isPro()) return 'default'; // backgrounds are a Pro feature
  const b=get(KEY)||'aurora';
  return BGS.includes(b) && (b!=='custom' || get(IMG)) ? b : 'default';
}

// Fill an element with the artwork of one background type.
export function buildArt(el,type,img){
  el.className=(el.className.split(' ').filter(c=>c && !c.startsWith('art-')).join(' ')+' art art-'+type).trim();
  el.style.removeProperty('--img');
  el.textContent='';
  const add=(cls,css)=>{ const i=document.createElement('i'); i.className=cls; if(css) i.style.cssText=css; el.appendChild(i); };
  if(type==='aurora'){ add('a1'); add('a2'); add('a3'); }
  else if(type==='space'){
    add('neb');
    const n=el.id==='art'?110:40, r=()=>Math.random();
    for(let k=0;k<n;k++) add('st'+(k%3?' st2':''),`left:${(r()*100).toFixed(1)}%;top:${(r()*100).toFixed(1)}%;animation-delay:${(-r()*6).toFixed(1)}s`);
  }
  else if(type==='grid'){ add('sun'); add('hz'); add('floor'); }
  else if(type==='custom' && img){ el.style.setProperty('--img',`url("${img}")`); }
}

export function applyBg(type=currentBg()){
  document.documentElement.dataset.bg=type;
  buildArt(document.getElementById('art'),type,get(IMG));
  paintCurrent();
}

function paintCurrent(){
  const c=document.getElementById('bgcur'); if(!c) return;
  const ty=currentBg();
  buildArt(c,ty,get(IMG)); c.classList.remove('art'); c.style.position='relative';
  c.querySelectorAll('i').forEach(()=>{});
  c.classList.add('art'); c.style.position='relative'; c.style.inset='auto';
}

// shrink the picked picture so it fits comfortably in local storage
function shrink(file){
  return new Promise((res,rej)=>{
    const fr=new FileReader();
    fr.onerror=()=>rej(new Error('read'));
    fr.onload=()=>{
      const im=new Image();
      im.onerror=()=>rej(new Error('image'));
      im.onload=()=>{
        const k=Math.min(1,1920/Math.max(im.width,im.height));
        const c=document.createElement('canvas');
        c.width=Math.max(1,Math.round(im.width*k)); c.height=Math.max(1,Math.round(im.height*k));
        c.getContext('2d').drawImage(im,0,0,c.width,c.height);
        let q=.85, out=c.toDataURL('image/jpeg',q);
        while(out.length>2.5e6 && q>.4){ q-=.15; out=c.toDataURL('image/jpeg',q); }
        res(out);
      };
      im.src=fr.result;
    };
    fr.readAsDataURL(file);
  });
}

export function initBackgrounds(toast){
  const $=s=>document.querySelector(s);
  const grid=$('#bggrid'), file=$('#bgfile');
  const label={default:'bg_default',aurora:'bg_aurora',space:'bg_space',grid:'bg_grid',custom:'bg_custom'};

  function render(){
    grid.textContent='';
    const cur=currentBg();
    for(const ty of BGS){
      if(ty==='custom' && !get(IMG)) continue;
      const b=document.createElement('button'); b.className='bgc'+(ty===cur?' on':''); b.dataset.bg=ty;
      const art=document.createElement('div'); art.className='art'; buildArt(art,ty,get(IMG)); b.appendChild(art);
      const l=document.createElement('span'); l.className='lbl'; l.textContent=t(label[ty]); b.appendChild(l);
      const k=document.createElement('span'); k.className='tick'; k.textContent='✓'; b.appendChild(k);
      b.onclick=()=>{ set(KEY,ty); applyBg(ty); render(); };
      if(ty==='custom'){
        const rm=document.createElement('span'); rm.className='rm'; rm.textContent='✕'; rm.title=t('bg_remove');
        rm.onclick=e=>{ e.stopPropagation(); set(IMG,null); set(KEY,'default'); applyBg('default'); render(); };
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
      const data=await shrink(f);
      if(!set(IMG,data)) throw new Error('store');
      set(KEY,'custom'); applyBg('custom'); render();
    }catch(e){ toast(t('bg_bad'),5000); }
  };

  const open=()=>{ render(); $('#bmodal').classList.add('on'); };
  const close=()=>$('#bmodal').classList.remove('on');
  $('#bgopen').onclick=open; $('#bclose').onclick=close;
  $('#bmodal').addEventListener('pointerdown',e=>{ if(e.target.id==='bmodal') close(); });
  document.addEventListener('keydown',e=>{ if(e.key==='Escape' && $('#bmodal').classList.contains('on')){ e.stopImmediatePropagation(); close(); } },true);
  applyBg();
  return {render};
}
