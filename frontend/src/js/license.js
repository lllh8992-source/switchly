import { t, friendly } from './i18n.js';
import { API } from './bridge.js';

// The plan the user is on. Everything "Pro" asks this module.
export const lic={tier:'free',machine:'',limit:5,used:0};
export const isPro=()=>lic.tier==='pro'||lic.tier==='admin';
export const isAdmin=()=>lic.tier==='admin';
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let onChange=()=>{};

export async function refreshLicense(){
  try{ Object.assign(lic,await API.LicenseStatus()); }catch(e){}
  document.documentElement.dataset.tier=lic.tier;
  paintPill();
  return lic;
}

function paintPill(){
  const b=$('#planpill'); if(!b) return;
  b.className='pill '+lic.tier;
  if(lic.tier==='free') b.innerHTML='<span>'+esc(t('lic_free_plan',{a:lic.used,b:lic.limit}))+'</span><b>'+esc(t('lic_upgrade'))+'</b>';
  else b.innerHTML='<i class="crown"></i><span>'+(lic.tier==='admin'?'ADMIN':'PRO')+'</span>';
}

function copy(text,btn){
  const done=()=>{ const o=btn.textContent; btn.textContent=t('lic_copied'); setTimeout(()=>btn.textContent=o,1400); };
  try{ navigator.clipboard.writeText(text).then(done,()=>fallback()); }catch(e){ fallback(); }
  function fallback(){ const ta=document.createElement('textarea'); ta.value=text; document.body.appendChild(ta); ta.select(); try{document.execCommand('copy');}catch(e){} ta.remove(); done(); }
}

export function openLicense(){
  $('#lmc').textContent=lic.machine; $('#lkey').value=''; $('#lerr').textContent='';
  $('#lmodal').classList.add('on');
  setTimeout(()=>$('#lkey').focus(),300);
}
const closeLicense=()=>$('#lmodal').classList.remove('on');

export function celebrate(){
  const u=$('#unlock'); u.innerHTML='<div class="ucard"><i class="crown big"></i><h2>'+esc(t('lic_unlocked'))+'</h2><p>'+esc(t('lic_unlocked_sub'))+'</p></div>';
  for(let i=0;i<46;i++){
    const d=document.createElement('i'); d.className='spark';
    const a=Math.random()*Math.PI*2, r=140+Math.random()*320;
    d.style.cssText='--dx:'+Math.cos(a)*r+'px;--dy:'+Math.sin(a)*r+'px;--h:'+(36+Math.random()*30)+';animation-delay:'+(Math.random()*.25)+'s';
    u.appendChild(d);
  }
  u.classList.add('on'); setTimeout(()=>u.classList.remove('on'),3200);
}

async function openAdmin(){
  $('#amodal').classList.add('on'); $('#amc').value=''; $('#aout').textContent=''; $('#aerr').textContent='';
  renderHistory();
}
async function renderHistory(){
  let h=[]; try{ h=await API.AdminHistory()||[]; }catch(e){}
  const box=$('#ahist'); box.textContent='';
  h.slice(0,30).forEach(x=>{
    const r=document.createElement('div'); r.className='hrow';
    r.innerHTML='<div><b>'+esc(x.machine)+'</b><small>'+esc(x.date)+'</small></div>';
    const c=document.createElement('button'); c.className='btn ghost sm'; c.textContent=t('lic_copy'); c.onclick=()=>copy(x.key,c);
    r.appendChild(c); box.appendChild(r);
  });
}

export function initLicense(changed){
  onChange=changed;
  $('#planpill').onclick=()=>{ if(lic.tier==='free') openLicense(); else if(isAdmin()) openAdmin(); };
  $('#lclose').onclick=closeLicense;
  $('#lmodal').addEventListener('pointerdown',e=>{ if(e.target.id==='lmodal') closeLicense(); });
  $('#lmcopy').onclick=e=>copy(lic.machine,e.currentTarget);
  $('#lgo').onclick=async()=>{
    const k=$('#lkey').value.trim(); if(!k) return;
    let err=''; try{ err=await API.Activate(k); }catch(e){ err=String(e); }
    if(err){ $('#lerr').textContent=friendly(err); return; }
    closeLicense(); await refreshLicense(); onChange(true); celebrate();
  };
  $('#aclose').onclick=()=>$('#amodal').classList.remove('on');
  $('#agen').onclick=async()=>{
    $('#aerr').textContent=''; $('#aout').textContent='';
    let r; try{ r=await API.AdminGenerate($('#amc').value.trim()); }catch(e){ r={error:String(e)}; }
    if(r.error){ $('#aerr').textContent=friendly(r.error); return; }
    $('#aout').textContent=r.key; $('#acopy').style.display=''; $('#acopy').onclick=e=>copy(r.key,e.currentTarget);
    renderHistory();
  };
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape') return;
    for(const id of ['#amodal','#lmodal']) if($(id).classList.contains('on')){ $(id).classList.remove('on'); e.stopImmediatePropagation(); return; }
  },true);
  $('#sopenadmin').onclick=()=>{ $('#smodal').classList.remove('on'); openAdmin(); };
  $('#sdeact').onclick=async()=>{ await API.Deactivate(); await refreshLicense(); onChange(false); };
}

// Fill the "Plan" row in Settings.
export function paintPlan(){
  const el=$('#splan'); if(!el) return;
  const txt=lic.tier==='free'?t('lic_free_plan',{a:lic.used,b:lic.limit}):lic.tier==='pro'?t('lic_pro_plan'):t('lic_admin_plan');
  el.innerHTML='<div class="plan '+lic.tier+'"><i class="crown"></i><span>'+esc(txt)+'</span></div>';
  $('#supgrade').style.display=lic.tier==='free'?'':'none';
  $('#sopenadmin').style.display=lic.tier==='admin'?'':'none';
  $('#sdeact').style.display=lic.tier==='free'?'none':'';
  document.querySelectorAll('.prolock').forEach(x=>x.classList.toggle('locked',!isPro()));
}
