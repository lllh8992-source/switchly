import { THEMES } from './themes.js';
import { API } from './bridge.js';
import LOGOS from './logos.js';
import { initBackgrounds, applyBg } from './backgrounds.js';
import { drawHome, LAYOUTS, OWNER_LAYOUTS, chosenLayout, setLayout, qsConfig, setQsConfig, noteUsed, accKey } from './home.js';
import { lic, isPro, isOwner, ownerHello, refreshLicense, initLicense, openLicense, paintPlan } from './license.js';
import { ago, t, accCount, friendly, applyStatic, setLang, getLang, LANGS } from './i18n.js';

const $=s=>document.querySelector(s);
const root=document.documentElement;
const state={platforms:[],cur:null,accounts:[],q:'',keep:null,adding:null,home:{}};

function theme(n){ return THEMES[n]||{c1:"#0d1220",c2:"#1b2440",accent:"#7c8cff",glow:"#9aa6ff",glyph:(n||"?")[0]}; }

// Retarget every colour variable. CSS transitions make the page cross-fade.
function applyTheme(n,home){
  // the owner keeps the red look on the home screen and dialogs; a platform's own screen keeps its colours
  const t=isOwner()&&(home||!n)?{c1:"#1c060a",c2:"#52101a",accent:"#ff4d5e",glow:"#ffb3ba"}:n?theme(n):{c1:"#071426",c2:"#0e2f4d",accent:"#4fc3f7",glow:"#9fe3ff"};
  root.style.setProperty('--c1',t.c1); root.style.setProperty('--c2',t.c2);
  root.style.setProperty('--accent',t.accent); root.style.setProperty('--glow',t.glow);
}

// Circular colour wash that expands from the clicked button.
function wash(btn){
  const w=$('#wash'), r=btn.getBoundingClientRect();
  w.style.setProperty('--wx',(r.left+r.width/2)+'px');
  w.style.setProperty('--wy',(r.top+r.height/2)+'px');
  w.classList.remove('go'); void w.offsetWidth; w.classList.add('go');
}

function toast(msg,ms){
  const d=document.createElement('div'); d.className='toast'; d.textContent=msg;
  $('#toasts').appendChild(d); setTimeout(()=>d.remove(),ms||3700);
}

const logoUrl=n=>LOGOS[n]?"url('/img/platform/"+LOGOS[n]+".svg')":'none';

function buildTiles(anim){
  if(state.cur) return; // drawn when we come back home
  const box=$('#tiles');
  const q=$('#pq').value.trim().toLowerCase();
  const vis=state.platforms.filter(p=>p.enabled!==false && p.name.toLowerCase().includes(q));
  if(!vis.length){ box.className=''; box.innerHTML='<div class="none">'+(q?t('plat_nomatch',{q:esc(q)}):t('plat_none'))+'</div>'; return; }
  drawHome({box,plats:vis,accs:state.home,theme,logo:logoUrl,open:choose,swap:homeSwitch,tint:n=>applyTheme(n,true),anim:anim!==false});
}

// accounts of every platform, for the home screen (quick switching)
async function loadHome(){
  await Promise.all(state.platforms.filter(p=>p.enabled!==false).map(async p=>{
    try{ state.home[p.name]=await API.ListAccounts(p.name)||[]; }catch(e){ state.home[p.name]=state.home[p.name]||[]; }
  }));
  const sig=JSON.stringify(state.home)+'|'+state.platforms.map(p=>p.name+p.enabled).join();
  if(!state.cur && (sig!==loadHome._sig || !$('#tiles').children.length)) buildTiles(false);
  loadHome._sig=sig;
  refreshLicense();
}

async function homeSwitch(platform,a){
  if(a.current){ toast(t('signed_in')); return; }
  $('#swtxt').textContent=t('switching',{name:a.name}); $('#swl').textContent=(a.name[0]||'?').toUpperCase();
  applyTheme(platform); $('#sw').classList.add('on');
  const t0=Date.now();
  let err=''; try{ err=await API.Switch(platform,a.id);}catch(e){err=String(e);}
  await new Promise(r=>setTimeout(r,Math.max(0,700-(Date.now()-t0))));
  $('#sw').classList.remove('on'); applyTheme(null);
  if(err){ limitCheck(err); toast(t('failed',{msg:friendly(err)}),9000); } else { noteUsed(platform,a.id); toast(t('t_switched',{name:a.name})); }
  await loadHome();
}

function show(id){
  const h=document.documentElement; h.classList.add('sw'); clearTimeout(show._t); show._t=setTimeout(()=>h.classList.remove('sw'),900);
  document.querySelectorAll('.screen').forEach(x=>x.classList.toggle('on',x.id===id));
}

function goHome(){
  applyTheme(null);               // back to the neutral colours
  state.cur=null; show('home'); if(!$('#tiles').children.length||loadHome._dirty) buildTiles(false); loadHome._dirty=0; loadHome();
}

async function choose(name,btn){
  if(btn) wash(btn);
  state.cur=name; state.q=''; $('#q').value='';
  applyTheme(name);
  $('#title').textContent=name;
  $('#plogo').style.setProperty('--logo',logoUrl(name));
  setTimeout(()=>show('acc'),180);   // let the colour wash start first
  await load();
}

async function load(){
  if(!state.cur) return;
  try{ state.accounts=await API.ListAccounts(state.cur)||[]; }
  catch(e){ state.accounts=[]; toast(t('failed',{msg:friendly(e)})); }
  render();
}

// ---- disc carousel ----
// items = saved accounts + one "add" disc at the end. `idx` is the centred one.
let items=[], idx=0;

function render(){
  const list=state.accounts.filter(a=>a.name.toLowerCase().includes(state.q.toLowerCase()));
  items=list.map(a=>({acc:a}));
  const act=items.findIndex(x=>x.acc&&x.acc.current);
  idx=Math.max(0,Math.min(state.keep!=null?state.keep:(act>=0?act:0),items.length-1));
  state.keep=null;
  $('#sub').textContent=accCount(state.accounts.length);
  const box=$('#discs'); box.innerHTML='';
  items.forEach((it,i)=>{
    const d=document.createElement('button'); d.className='disc'; d.dataset.i=i;
    const hub=esc((it.acc.name[0]||'?').toUpperCase());
    d.innerHTML='<div class="cd"><div class="hub">'+hub+'</div></div><span class="dn">'+esc(it.acc.name)+'</span>'+
      (it.acc.current?'<span class="badge">'+t('active')+'</span>':'')+'<i class="refl"></i>';
    d.onclick=()=>{ if(i!==idx) go(i); };
    box.appendChild(d);
  });
  if(!items.length){
    box.innerHTML='<div id="noacc"><div class="big">'+t('noacc_title')+'</div>'+
      (state.q?t('nomatch',{q:esc(state.q)}):t('noacc_hint'))+'</div>';
  }
  layout(); info();
}

// Placement per style. orb = flat glossy circles, card = tilted cards.
const STYLES={
  orb: {gap:250,step:130,z:60, rot:0, center:1.28,fall:.22},
  card:{gap:300,step:140,z:160,rot:46,center:1.08,fall:.18},
  grid:{static:1}, list:{static:1},
};
let style='orb';   // 'disc' (removed) migrates to orbs automatically
try{ const s=localStorage.getItem('switchly-style'); if(STYLES[s]) style=s; }catch(e){}

function layout(){
  const L=STYLES[style];
  $('#discs').className='m-'+style;
  document.querySelectorAll('#seg button').forEach(b=>b.classList.toggle('on',b.dataset.m===style));
  const stat=!!L.static; $('#stagebox').classList.toggle('static',stat);
  if(stat){
    document.querySelectorAll('.disc').forEach(d=>{ d.style.cssText=''; d.classList.toggle('sel',+d.dataset.i===idx); });
    $('#prev').style.visibility='hidden'; $('#next').style.visibility='hidden';
    const s=document.querySelector('.disc.sel'); if(s&&s.scrollIntoView) s.scrollIntoView({block:'nearest'});
    return;
  }
  document.querySelectorAll('.disc').forEach(d=>{
    d.classList.remove('sel');
    const o=+d.dataset.i-idx, a=Math.abs(o), s=Math.sign(o);
    const x=o===0?0:s*(L.gap+(a-1)*L.step);
    d.style.transform='translateX('+x+'px) translateZ('+(-a*L.z)+'px) rotateY('+(-s*Math.min(a,2)*L.rot)+'deg) scale('+(o===0?L.center:1)+')';
    d.style.zIndex=String(50-a);
    d.style.opacity=a>3?0:String(1-a*L.fall);
    d.style.filter=o===0?'none':'brightness('+(1-Math.min(a,3)*.2)+')';
    d.style.pointerEvents=a>3?'none':'auto';
  });
  $('#prev').style.visibility=idx>0?'visible':'hidden';
  $('#next').style.visibility=idx<items.length-1?'visible':'hidden';
}

function info(){
  const it=items[idx], el=$('#info');
  const adding=state.adding===state.cur;
  const add=adding
    ? '<div class="addhint">'+t('adding_hint',{p:esc(state.cur||'')})+'</div><div class="addrow"><button class="btn" id="isave">'+t('save_account')+'</button> <button class="btn ghost" id="icancel">'+t('cancel')+'</button></div>'
    : '<div class="addrow"><button class="btn addbtn" id="iadd">'+t('add')+'</button></div>';
  if(!it){
    el.innerHTML='<div class="name">&nbsp;</div>'+add;
  }else{
    const a=it.acc;
    const last=a.lastUsed||a.current?t('last_opened')+': '+ago(a.lastUsed,a.current):t('ago_never');
    el.innerHTML='<div class="name">'+esc(a.name)+'</div><div class="note">'+(a.note?esc(a.note):(a.current?t('signed_in'):'&nbsp;'))+'</div><div class="lastu">'+esc(last)+'</div>'+
      '<div class="actions"><button class="btn" id="isw">'+t('switch_btn')+'</button><button class="btn ghost" id="iren">'+t('rename')+'</button><button class="btn ghost danger" id="idel">'+t('remove')+'</button></div>'+
      add+dots();
    const on=(id,f)=>{ const e=$(id); if(e) e.onclick=f; };
    on('#isw',()=>doSwitch(a)); on('#idel',()=>doDelete(a)); on('#iren',()=>doRename(a));
  }
  if(adding){ $('#isave').onclick=ask; $('#icancel').onclick=()=>{ state.adding=null; info(); }; }
  else { const e=$('#iadd'); if(e) e.onclick=beginAdd; }
}
const dots=()=>'<div id="dots">'+items.map((_,i)=>'<i class="'+(i===idx?'on':'')+'"></i>').join('')+'</div>';

function go(i){
  if(!items.length) return;
  i=Math.min(Math.max(i,0),items.length-1); if(i===idx) return;
  idx=i; layout(); info();
}

async function doSwitch(a){
  $('#swtxt').textContent=t('switching',{name:a.name}); $('#swl').textContent=(a.name[0]||'?').toUpperCase(); $('#sw').classList.add('on');
  const t0=Date.now();
  let err=''; try{ err=await API.Switch(state.cur,a.id);}catch(e){err=String(e);}
  const rest=Math.max(0,700-(Date.now()-t0)); await new Promise(r=>setTimeout(r,rest));
  $('#sw').classList.remove('on'); state.keep=idx;
  if(err) toast(t('failed',{msg:friendly(err)})); else { noteUsed(state.cur,a.id); toast(t('t_switched',{name:a.name})); }
  await load();
}

// ---- rename: reuse the name box ----
function askName(title,desc,initial,done){
  const m=$('#modal'), i=$('#mi');
  const old={t:$('#mt').textContent,p:$('#mp').textContent,mo:$('#mo').onclick,mc:$('#mc').onclick,k:i.onkeydown};
  $('#mt').textContent=title; $('#mp').textContent=desc; i.value=initial; m.classList.add('on'); setTimeout(()=>{i.focus();i.select();},60);
  const close=()=>{ m.classList.remove('on'); $('#mt').textContent=old.t; $('#mp').textContent=old.p; $('#mo').onclick=old.mo; $('#mc').onclick=old.mc; i.onkeydown=old.k; };
  const go=async()=>{ const v=i.value.trim(); if(!v){ i.focus(); return; } close(); await done(v); };
  $('#mc').onclick=close; $('#mo').onclick=go; i.onkeydown=e=>{ if(e.key==='Enter') go(); if(e.key==='Escape') close(); };
}
function doRename(a){
  askName(t('rename'),t('rename_title'),a.name,async v=>{
    let err=''; try{ err=await API.Rename(state.cur,a.id,v);}catch(e){err=String(e);}
    if(err) toast(t('failed',{msg:friendly(err)}),7000); else toast(t('t_saved',{name:v}));
    await load();
  });
}

async function doDelete(a){
  if(!confirm(t('confirm_remove',{name:a.name}))) return;
  let err=''; try{ err=await API.Delete(state.cur,a.id);}catch(e){err=String(e);}
  if(err) toast(t('failed',{msg:friendly(err)})); else toast(t('t_removed',{name:a.name}));
  await load();
}

// ---- add account: 1) open the platform's login screen  2) save after signing in ----
async function beginAdd(){
  $('#swtxt').textContent=t('opening',{p:state.cur}); $('#swl').textContent=(state.cur[0]||'?').toUpperCase(); $('#sw').classList.add('on');
  const t0=Date.now();
  let err=''; try{ err=await API.BeginAdd(state.cur);}catch(e){err=String(e);}
  await new Promise(r=>setTimeout(r,Math.max(0,700-(Date.now()-t0))));
  $('#sw').classList.remove('on');
  if(err){ limitCheck(err); toast(t('failed',{msg:friendly(err)}),9000); return; }
  state.adding=state.cur; info();
}

// ---- modal ----
function ask(){
  const m=$('#modal'), i=$('#mi'); i.value=''; m.classList.add('on'); setTimeout(()=>i.focus(),60);
  const close=()=>m.classList.remove('on');
  $('#mc').onclick=close;
  const go=async()=>{
    const v=i.value.trim(); if(!v){i.focus();return;} close();
    let err=''; try{ err=await API.SaveCurrent(state.cur,v);}catch(e){err=String(e);}
    if(err){ limitCheck(err); toast(t('failed',{msg:friendly(err)}),9000); }
    else{ state.adding=null; toast(t('t_saved',{name:v})); }
    await load(); refreshLicense();
  };
  $('#mo').onclick=go; i.onkeydown=e=>{ if(e.key==='Enter')go(); if(e.key==='Escape')close(); };
}

function esc(s){ return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

$('#q').oninput=e=>{state.q=e.target.value; render();};
$('#refresh').onclick=load;

$('#back').onclick=goHome;

// ---- manage platforms ----
function chip(p,on){
  const c=document.createElement('button'); c.className='chip'+(on?' on':'');
  c.innerHTML='<span class="box">'+(on?'✓':'')+'</span><span>'+esc(p.name)+'</span>';
  c.onclick=async()=>{
    let err=''; try{ err=await API.SetPlatformEnabled(p.name,!on);}catch(e){err=String(e);}
    if(err){ toast(t('failed',{msg:friendly(err)})); return; }
    p.enabled=!on; fillManage(); buildTiles(false); loadHome();
  };
  return c;
}
function fillManage(){
  const off=$('#offlist'), on=$('#onlist'); off.innerHTML=''; on.innerHTML='';
  const by=(a,b)=>a.name.localeCompare(b.name);
  state.platforms.filter(p=>p.enabled===false).sort(by).forEach(p=>off.appendChild(chip(p,false)));
  state.platforms.filter(p=>p.enabled!==false).sort(by).forEach(p=>on.appendChild(chip(p,true)));
  if(!off.children.length) off.innerHTML='<span class="chip empty">'+t('ps_alloff')+'</span>';
  if(!on.children.length) on.innerHTML='<span class="chip empty">'+t('ps_allon')+'</span>';
}
$('#manage').onclick=()=>{ fillManage(); $('#pmodal').classList.add('on'); };
const closeManage=()=>$('#pmodal').classList.remove('on');
$('#pclose').onclick=closeManage;
$('#pmodal').addEventListener('pointerdown',e=>{ if(e.target.id==='pmodal') closeManage(); });

// ---- settings: language ----
const LAYICON={
 quick:'<svg viewBox="0 0 100 54"><rect x="4" y="4" width="20" height="9" rx="4.5" fill="currentColor"/><rect x="28" y="4" width="20" height="9" rx="4.5" fill="currentColor" opacity=".6"/><rect x="52" y="4" width="20" height="9" rx="4.5" fill="currentColor" opacity=".6"/><rect x="4" y="20" width="29" height="30" rx="5" fill="currentColor" opacity=".35"/><rect x="36" y="20" width="29" height="30" rx="5" fill="currentColor" opacity=".35"/><rect x="68" y="20" width="29" height="30" rx="5" fill="currentColor" opacity=".35"/></svg>',
 orbit:'<svg viewBox="0 0 100 54"><ellipse cx="50" cy="27" rx="42" ry="22" fill="none" stroke="currentColor" opacity=".4" stroke-dasharray="3 3"/><circle cx="50" cy="27" r="6" fill="currentColor"/><circle cx="14" cy="22" r="6" fill="currentColor" opacity=".6"/><circle cx="86" cy="22" r="6" fill="currentColor" opacity=".6"/><circle cx="50" cy="49" r="5" fill="currentColor" opacity=".6"/><circle cx="26" cy="9" r="3" fill="currentColor"/><circle cx="72" cy="8" r="3" fill="currentColor"/></svg>',
 bento:'<svg viewBox="0 0 100 54"><rect x="3" y="3" width="46" height="48" rx="6" fill="currentColor" opacity=".5"/><rect x="53" y="3" width="44" height="22" rx="6" fill="currentColor" opacity=".35"/><rect x="53" y="29" width="44" height="22" rx="6" fill="currentColor" opacity=".35"/></svg>',
 poster:'<svg viewBox="0 0 100 54"><rect x="3" y="3" width="14" height="48" rx="5" fill="currentColor" opacity=".35"/><rect x="21" y="3" width="34" height="48" rx="5" fill="currentColor" opacity=".6"/><rect x="59" y="3" width="17" height="48" rx="5" fill="currentColor" opacity=".35"/><rect x="80" y="3" width="17" height="48" rx="5" fill="currentColor" opacity=".35"/></svg>',
 shelves:'<svg viewBox="0 0 100 54"><rect x="4" y="6" width="22" height="9" rx="3" fill="currentColor"/><rect x="30" y="4" width="16" height="13" rx="3" fill="currentColor" opacity=".5"/><rect x="50" y="4" width="16" height="13" rx="3" fill="currentColor" opacity=".5"/><rect x="70" y="4" width="16" height="13" rx="3" fill="currentColor" opacity=".3"/><rect x="4" y="24" width="22" height="9" rx="3" fill="currentColor"/><rect x="30" y="22" width="16" height="13" rx="3" fill="currentColor" opacity=".5"/><rect x="50" y="22" width="16" height="13" rx="3" fill="currentColor" opacity=".3"/><rect x="4" y="42" width="22" height="9" rx="3" fill="currentColor"/><rect x="30" y="40" width="16" height="12" rx="3" fill="currentColor" opacity=".5"/></svg>',
 dock:'<svg viewBox="0 0 100 54"><rect x="14" y="6" width="22" height="26" rx="5" fill="currentColor" opacity=".45"/><rect x="39" y="3" width="22" height="30" rx="5" fill="currentColor"/><rect x="64" y="6" width="22" height="26" rx="5" fill="currentColor" opacity=".45"/><rect x="18" y="42" width="9" height="9" rx="3" fill="currentColor" opacity=".5"/><rect x="31" y="40" width="11" height="11" rx="3" fill="currentColor" opacity=".7"/><rect x="46" y="38" width="14" height="14" rx="4" fill="currentColor"/><rect x="64" y="40" width="11" height="11" rx="3" fill="currentColor" opacity=".7"/><rect x="79" y="42" width="9" height="9" rx="3" fill="currentColor" opacity=".5"/></svg>',
 hex:'<svg viewBox="0 0 100 54"><g fill="currentColor"><path d="M22 4l10 6v12l-10 6-10-6V10z" opacity=".55"/><path d="M42 4l10 6v12l-10 6-10-6V10z"/><path d="M62 4l10 6v12l-10 6-10-6V10z" opacity=".55"/><path d="M32 26l10 6v12l-10 6-10-6V32z"/><path d="M52 26l10 6v12l-10 6-10-6V32z" opacity=".55"/><path d="M72 26l10 6v12l-10 6-10-6V32z" opacity=".35"/></g></svg>',
 spotlight:'<svg viewBox="0 0 100 54"><rect x="10" y="4" width="80" height="14" rx="7" fill="currentColor" opacity=".7"/><circle cx="20" cy="11" r="3.5" fill="none" stroke="#000" stroke-width="1.6" opacity=".5"/><rect x="14" y="22" width="72" height="8" rx="4" fill="currentColor"/><rect x="14" y="33" width="72" height="8" rx="4" fill="currentColor" opacity=".45"/><rect x="14" y="44" width="72" height="7" rx="3.5" fill="currentColor" opacity=".25"/></svg>',
 ribbon:'<svg viewBox="0 0 100 54"><rect x="4" y="3" width="10" height="48" rx="5" fill="currentColor" opacity=".35"/><rect x="17" y="3" width="10" height="48" rx="5" fill="currentColor" opacity=".35"/><rect x="30" y="3" width="38" height="48" rx="6" fill="currentColor"/><rect x="71" y="3" width="10" height="48" rx="5" fill="currentColor" opacity=".35"/><rect x="84" y="3" width="10" height="48" rx="5" fill="currentColor" opacity=".35"/></svg>',
 cover:'<svg viewBox="0 0 100 54"><rect x="4" y="12" width="18" height="30" rx="4" fill="currentColor" opacity=".3" transform="skewY(-8)"/><rect x="26" y="8" width="18" height="34" rx="4" fill="currentColor" opacity=".5"/><rect x="38" y="3" width="24" height="42" rx="5" fill="currentColor"/><rect x="56" y="8" width="18" height="34" rx="4" fill="currentColor" opacity=".5"/><rect x="78" y="12" width="18" height="30" rx="4" fill="currentColor" opacity=".3" transform="skewY(8)"/></svg>',
 elements:'<svg viewBox="0 0 100 54"><rect x="6" y="4" width="20" height="20" rx="3" fill="currentColor"/><rect x="30" y="4" width="20" height="20" rx="3" fill="currentColor" opacity=".55"/><rect x="54" y="4" width="20" height="20" rx="3" fill="currentColor" opacity=".55"/><rect x="78" y="4" width="16" height="20" rx="3" fill="currentColor" opacity=".3"/><rect x="6" y="28" width="20" height="20" rx="3" fill="currentColor" opacity=".55"/><rect x="30" y="28" width="20" height="20" rx="3" fill="currentColor" opacity=".3"/></svg>',
 board:'<svg viewBox="0 0 100 54"><rect x="4" y="4" width="92" height="9" rx="2" fill="currentColor"/><rect x="4" y="17" width="92" height="7" rx="2" fill="currentColor" opacity=".5"/><rect x="4" y="27" width="92" height="7" rx="2" fill="currentColor" opacity=".5"/><rect x="4" y="37" width="92" height="7" rx="2" fill="currentColor" opacity=".35"/></svg>',
 stars:'<svg viewBox="0 0 100 54"><line x1="14" y1="40" x2="38" y2="16" stroke="currentColor" opacity=".5"/><line x1="38" y1="16" x2="64" y2="34" stroke="currentColor" opacity=".5"/><line x1="64" y1="34" x2="88" y2="12" stroke="currentColor" opacity=".5"/><circle cx="14" cy="40" r="5" fill="currentColor"/><circle cx="38" cy="16" r="7" fill="currentColor"/><circle cx="64" cy="34" r="5" fill="currentColor" opacity=".8"/><circle cx="88" cy="12" r="4" fill="currentColor" opacity=".6"/></svg>',
 wallet:'<svg viewBox="0 0 100 54"><rect x="8" y="3" width="84" height="18" rx="7" fill="currentColor" opacity=".3"/><rect x="8" y="11" width="84" height="18" rx="7" fill="currentColor" opacity=".55"/><rect x="8" y="19" width="84" height="18" rx="7" fill="currentColor" opacity=".8"/><rect x="8" y="27" width="84" height="24" rx="7" fill="currentColor"/></svg>',
 terminal:'<svg viewBox="0 0 100 54"><rect x="4" y="3" width="92" height="48" rx="6" fill="currentColor" opacity=".16"/><path d="M12 16l8 6-8 6" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round"/><rect x="26" y="26" width="30" height="4" rx="2" fill="currentColor"/><rect x="12" y="36" width="60" height="3" rx="1.5" fill="currentColor" opacity=".45"/><rect x="12" y="43" width="44" height="3" rx="1.5" fill="currentColor" opacity=".3"/></svg>',
 royal:'<svg viewBox="0 0 100 54"><rect x="4" y="3" width="92" height="20" rx="7" fill="currentColor"/><path d="M16 16l4-8 5 5 5-7 5 7 5-5 4 8z" fill="#000" opacity=".35"/><rect x="4" y="28" width="28" height="23" rx="6" fill="currentColor" opacity=".5"/><rect x="36" y="28" width="28" height="23" rx="6" fill="currentColor" opacity=".5"/><rect x="68" y="28" width="28" height="23" rx="6" fill="currentColor" opacity=".5"/></svg>',
 sidebar:'<svg viewBox="0 0 100 54"><rect x="3" y="3" width="14" height="48" rx="6" fill="currentColor" opacity=".55"/><rect x="21" y="3" width="76" height="48" rx="6" fill="currentColor" opacity=".18"/><rect x="27" y="22" width="18" height="20" rx="4" fill="currentColor" opacity=".5"/><rect x="49" y="22" width="18" height="20" rx="4" fill="currentColor" opacity=".5"/><rect x="71" y="22" width="18" height="20" rx="4" fill="currentColor" opacity=".35"/><rect x="27" y="9" width="30" height="6" rx="3" fill="currentColor"/></svg>',
 halo:'<svg viewBox="0 0 100 54"><circle cx="50" cy="22" r="14" fill="currentColor"/><circle cx="50" cy="22" r="21" fill="none" stroke="currentColor" opacity=".4" stroke-dasharray="3 3"/><circle cx="26" cy="30" r="4" fill="currentColor" opacity=".6"/><circle cx="74" cy="30" r="4" fill="currentColor" opacity=".6"/><circle cx="50" cy="1.5" r="3" fill="currentColor" opacity=".6"/><rect x="26" y="46" width="8" height="6" rx="2" fill="currentColor" opacity=".4"/><rect x="38" y="46" width="8" height="6" rx="2" fill="currentColor" opacity=".7"/><rect x="50" y="46" width="8" height="6" rx="2" fill="currentColor" opacity=".4"/><rect x="62" y="46" width="8" height="6" rx="2" fill="currentColor" opacity=".4"/></svg>',
 classic:'<svg viewBox="0 0 100 54"><rect x="4" y="5" width="21" height="21" rx="3" fill="currentColor" opacity=".4"/><rect x="29" y="5" width="21" height="21" rx="3" fill="currentColor" opacity=".4"/><rect x="54" y="5" width="21" height="21" rx="3" fill="currentColor" opacity=".4"/><rect x="79" y="5" width="17" height="21" rx="3" fill="currentColor" opacity=".4"/><rect x="4" y="30" width="21" height="21" rx="3" fill="currentColor" opacity=".4"/><rect x="29" y="30" width="21" height="21" rx="3" fill="currentColor" opacity=".4"/></svg>'};
function fillLayouts(){
  const g=$('#laygrid'); g.innerHTML='';
  LAYOUTS.filter(k=>!OWNER_LAYOUTS.includes(k)||isOwner()).forEach(k=>{
    const c=document.createElement('button'); c.className='layc'+(k===chosenLayout()?' on':'');
    c.innerHTML=LAYICON[k]+t('lay_n_'+k);
    c.onclick=()=>{ setLayout(k); fillLayouts(); buildTiles(); };
    g.appendChild(c);
  });
}
const limitCheck=err=>{ if(String(err).startsWith('limit|')) setTimeout(openLicense,600); };

// ---- quick switch settings ----
// ---- animation level: Lite turns off the constant background motion (best for older PCs) ----
const perfMode=()=>{ try{ const v=localStorage.getItem('switchly-perf'); if(v) return v; }catch(e){} return (navigator.hardwareConcurrency||8)<=4?'lite':'full'; };
function applyPerf(){ document.documentElement.classList.toggle('lite',perfMode()==='lite'); }
function fillPerf(){
  const box=$('#perf'); if(!box) return; box.textContent='';
  [['full','perf_full'],['lite','perf_lite']].forEach(([k,lbl])=>{
    const c=document.createElement('button'); c.className='chip'+(perfMode()===k?' on':''); c.textContent=t(lbl);
    c.onclick=()=>{ try{ localStorage.setItem('switchly-perf',k); }catch(e){} applyPerf(); fillPerf(); };
    box.appendChild(c);
  });
}
applyPerf();
function fillQs(){
  const cfg=qsConfig(), box=$('#qsmode'); box.innerHTML='';
  [['recent','qs_recent'],['pick','qs_pick']].forEach(([m,k])=>{
    const c=document.createElement('button'); c.className='chip'+(cfg.mode===m?' on':''); c.textContent=t(k);
    c.onclick=()=>{ setQsConfig({...cfg,mode:m}); fillQs(); buildTiles(false); }; box.appendChild(c);
  });
  $('#qspick').style.display=cfg.mode==='pick'?'':'none';
}
function openQsPick(){
  const list=$('#qlist'); list.innerHTML='';
  const cfg=qsConfig(); let any=false;
  state.platforms.filter(p=>p.enabled!==false).forEach(p=>{
    const accs=state.home[p.name]||[]; if(!accs.length) return; any=true;
    const g=document.createElement('div'); g.className='qpg'; g.innerHTML='<h4>'+esc(p.name)+'</h4>';
    const row=document.createElement('div'); row.className='chs';
    accs.forEach(a=>{
      const k=accKey(p.name,a.id), c=document.createElement('span'); c.className='ch'+(cfg.pins.includes(k)?' on':'');
      c.innerHTML='<i class="av">'+esc((a.name[0]||'?').toUpperCase())+'</i><em>'+esc(a.name)+'</em>';
      c.onclick=()=>{ const cur=qsConfig(); const on=cur.pins.includes(k);
        setQsConfig({...cur,pins:on?cur.pins.filter(x=>x!==k):[...cur.pins,k]}); c.classList.toggle('on',!on); buildTiles(false); };
      row.appendChild(c);
    });
    g.appendChild(row); list.appendChild(g);
  });
  if(!any) list.innerHTML='<p class="about">'+esc(t('qs_none'))+'</p>';
  $('#qmodal').classList.add('on');
}
$('#qspick').onclick=openQsPick;
$('#qclose').onclick=()=>$('#qmodal').classList.remove('on');
$('#qmodal').addEventListener('pointerdown',e=>{ if(e.target.id==='qmodal') $('#qmodal').classList.remove('on'); });
$('#supgrade').onclick=openLicense;
['#lockLay','#lockBg'].forEach(id=>$(id).addEventListener('click',e=>{ if($(id).classList.contains('locked')){ e.stopPropagation(); openLicense(); } }));

function fillSettings(){
  fillPerf();
  fillLayouts(); fillQs(); paintPlan();
  const box=$('#langs'); box.innerHTML='';
  Object.entries(LANGS).forEach(([k,name])=>{
    const c=document.createElement('button'); c.className='chip'+(k===getLang()?' on':'');
    c.textContent=name;
    c.onclick=()=>{ setLang(k); refreshLang(); fillSettings(); };
    box.appendChild(c);
  });
}
function refreshLang(){
  applyStatic(); buildTiles(); fillSettings(); refreshLicense();
  if(state.cur){ render(); }
  if($('#pmodal').classList.contains('on')) fillManage();
}
const upd={};
async function showVersion(){ try{ $('#ver').textContent=t('upd_version',{v:await API.AppVersion()}); }catch(e){ $('#ver').textContent=''; } }
const fe=e=>{ const s=String(e||''); const i=s.indexOf('|'); return i<0?friendly(s):friendly(s.slice(0,i)+'||'+s.slice(i+1).replace(/\|/g,'/')); };
const mb=n=>(n/1048576).toFixed(1);
let pollT=null;
$('#updcheck').onclick=async()=>{
  clearInterval(pollT);
  $('#updmsg').textContent=t('upd_checking'); $('#updnow').style.display='none';
  let r; try{ r=await API.CheckUpdate(); }catch(e){ $('#updmsg').textContent=fe('network|'+e); return; }
  if(r.error){ $('#updmsg').textContent=fe(r.error); return; }
  if(r.available){ $('#updmsg').textContent=t('upd_found',{v:r.latest}); upd.mode='download'; $('#updnow').textContent=t('upd_download'); $('#updnow').style.display='block'; }
  else $('#updmsg').textContent=t('upd_latest',{v:r.current});
};
$('#updnow').onclick=async()=>{
  $('#updnow').style.display='none';
  if(upd.mode==='download'){
    let err=''; try{ err=await API.StartDownload(); }catch(e){ err=String(e); }
    if(err){ $('#updmsg').textContent=fe(err); return; }
    $('#updmsg').innerHTML='<div class="bar2"><i id="upbar"></i></div><span id="uptxt"></span>';
    pollT=setInterval(async()=>{
      let d; try{ d=await API.DownloadStatus(); }catch(e){ return; }
      if(d.error){ clearInterval(pollT); $('#updmsg').textContent=fe(d.error); return; }
      const pct=d.total>0?Math.min(100,d.downloaded*100/d.total):0;
      if($('#upbar')){ $('#upbar').style.width=pct+'%'; $('#uptxt').textContent=t('upd_progress',{a:mb(d.downloaded),b:mb(d.total)}); }
      if(d.finished){ clearInterval(pollT); $('#updmsg').textContent=t('upd_ready'); upd.mode='apply'; $('#updnow').textContent=t('upd_now'); $('#updnow').style.display='block'; }
    },250);
  }else{
    $('#updmsg').textContent=t('upd_restarting');
    let err=''; try{ err=await API.ApplyUpdate(); }catch(e){ err=String(e); }
    if(err) $('#updmsg').textContent=fe(err);
  }
};
// Automatic update: look for a newer release on GitHub, download it right away,
// then offer a one-click restart. Nothing is replaced until the user agrees.
async function autoUpdate(){
  let r; try{ r=await API.CheckUpdate(); }catch(e){ return; }
  if(!r||r.error||!r.available) return;
  const m=$('#umodal'); $('#utext').textContent=t('upd_new_text',{v:r.latest,c:r.current});
  $('#ubarw').style.display='none'; $('#uprog').textContent='';
  const go=$('#ugo'), later=$('#ulater'); go.disabled=false; go.textContent=t('upd_now'); later.style.display='';
  m.classList.add('on');
  later.onclick=()=>m.classList.remove('on');
  let started=false;
  go.onclick=async()=>{
    if(started) return; started=true; go.disabled=true; later.style.display='none';
    $('#ubarw').style.display=''; go.textContent=t('upd_auto',{v:r.latest});
    let err=''; try{ err=await API.StartDownload(); }catch(e){ err=String(e); }
    if(err){ m.classList.remove('on'); toast(fe(err),9000); return; }
    const iv=setInterval(async()=>{
      let d; try{ d=await API.DownloadStatus(); }catch(e){ return; }
      if(d.error){ clearInterval(iv); m.classList.remove('on'); toast(fe(d.error),9000); return; }
      const pct=d.total>0?Math.min(100,d.downloaded*100/d.total):0;
      $('#ubar').style.width=pct+'%'; $('#uprog').textContent=t('upd_progress',{a:mb(d.downloaded),b:mb(d.total)});
      if(d.finished){
        clearInterval(iv); $('#ubar').style.width='100%'; $('#uprog').textContent=t('upd_bar_ready',{v:r.latest});
        go.disabled=false; go.textContent=t('upd_restart');
        go.onclick=async()=>{ go.disabled=true; $('#uprog').textContent=t('upd_restarting');
          let e2=''; try{ e2=await API.ApplyUpdate(); }catch(e){ e2=String(e); }
          if(e2){ m.classList.remove('on'); toast(fe(e2),9000); } };
      }
    },300);
  };
}
const openSettings=()=>{ showVersion(); $('#updmsg').textContent=''; $('#updnow').style.display='none'; fillSettings(); $('#smodal').classList.add('on'); };
const closeSettings=()=>$('#smodal').classList.remove('on');
$('#gear').onclick=openSettings; $('#gear2').onclick=openSettings;
$('#sclose').onclick=closeSettings;
$('#smodal').addEventListener('pointerdown',e=>{ if(e.target.id==='smodal') closeSettings(); });

document.querySelectorAll('#seg button').forEach(b=>b.onclick=()=>{
  style=b.dataset.m; try{localStorage.setItem('switchly-style',style);}catch(e){}
  layout();
});
$('#prev').onclick=()=>go(idx-1); $('#next').onclick=()=>go(idx+1);
let wheelT=0;
$('#stagebox').addEventListener('wheel',e=>{ const n=Date.now(); if(n-wheelT<260) return; wheelT=n;
  go(idx+((e.deltaY||e.deltaX)>0?1:-1)); },{passive:true});
let dragX=null;
$('#stagebox').addEventListener('pointerdown',e=>{dragX=e.clientX;});
window.addEventListener('pointerup',e=>{ if(dragX==null) return; const dx=e.clientX-dragX; dragX=null;
  if(Math.abs(dx)>60) go(idx+(dx<0?1:-1)); });
$('#pq').oninput=()=>buildTiles(false);
document.addEventListener('keydown',e=>{
  if(e.key==='Escape' && $('#smodal').classList.contains('on')){ closeSettings(); return; }
  if(e.key==='Escape' && $('#pmodal').classList.contains('on')){ closeManage(); return; }
  if(state.cur && !$('#modal').classList.contains('on') && document.activeElement.tagName!=='INPUT'){
    if(e.key==='ArrowRight') go(idx+1); if(e.key==='ArrowLeft') go(idx-1);
    if(e.key==='Enter' && items[idx]) doSwitch(items[idx].acc);
  } if(e.key==='Escape' && state.cur && !$('#modal').classList.contains('on')) goHome(); });

(async function init(){
  state.platforms=await API.ListPlatforms()||[];
  const first=['Steam','Riot Games','Discord','WhatsApp (Microsoft Store)','Epic Games','BattleNet','Roblox','EA Desktop'];
  state.platforms.sort((a,b)=>{const x=first.indexOf(a.name),y=first.indexOf(b.name);
    return (x<0?99:x)-(y<0?99:y)||a.name.localeCompare(b.name);});
  applyStatic(); applyTheme(null); await refreshLicense(); await loadHome(); buildTiles(); initBackgrounds(toast);
  initLicense(unlocked=>{ applyTheme(null); applyBg(); buildTiles(false); fillSettings(); refreshLicense().then(()=>fillSettings()); });
  paintPlan(); applyTheme(null); if(isOwner()) setTimeout(()=>ownerHello(false),600);
  const sp=$('#sparks'); for(let i=0;i<10;i++){ const d=document.createElement('i'); d.style.cssText='left:'+(4+Math.random()*92)+'%;animation-duration:'+(11+Math.random()*10)+'s;animation-delay:'+(-Math.random()*16)+'s'; sp.appendChild(d); }
  try{ const v=await API.JustUpdated(); if(v) toast(t('upd_done',{v}),9000); }catch(e){}
  setTimeout(autoUpdate,2500);
})();

// when Switchly is minimised or in the background, stop every animation (saves CPU/GPU)
(()=>{ const f=()=>document.documentElement.classList.toggle('idle',document.hidden||!document.hasFocus());
  document.addEventListener('visibilitychange',f); addEventListener('blur',f); addEventListener('focus',f); f(); })();
