import { t, friendly } from './i18n.js';
import { API } from './bridge.js';

// The plan the user is on. Everything "Pro" asks this module.
export const lic={tier:'free',name:'',machine:'',limit:5,used:0};
export const isPro=()=>lic.tier!=='free';
export const isOwner=()=>lic.tier==='owner';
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
  else if(lic.tier==='owner') b.innerHTML='<i class="crown"></i><span>OWNER</span>';
  else if(lic.tier==='admin') b.innerHTML='<i class="crown"></i><span>ADMIN · '+esc(lic.name)+'</span>';
  else b.innerHTML='<i class="crown"></i><span>PRO</span>';
}

export function copy(text,btn){
  const done=()=>{ const o=btn.dataset.o||btn.textContent; btn.dataset.o=o; btn.textContent=t('lic_copied'); setTimeout(()=>btn.textContent=o,1400); };
  const fallback=()=>{ const ta=document.createElement('textarea'); ta.value=text; document.body.appendChild(ta); ta.select(); try{document.execCommand('copy');}catch(e){} ta.remove(); done(); };
  try{ navigator.clipboard.writeText(text).then(done,fallback); }catch(e){ fallback(); }
}

export function openLicense(){
  $('#lmc').textContent=lic.machine; $('#lkey').value=''; $('#lerr').textContent='';
  $('#lmodal').classList.add('on');
  setTimeout(()=>$('#lkey').focus(),300);
}
const closeLicense=()=>$('#lmodal').classList.remove('on');

function burst(u,n,hues){
  for(let i=0;i<n;i++){
    const d=document.createElement('i'); d.className='spark';
    const a=Math.random()*Math.PI*2, r=140+Math.random()*340;
    d.style.cssText='--dx:'+Math.cos(a)*r+'px;--dy:'+Math.sin(a)*r+'px;--h:'+(hues[0]+Math.random()*hues[1])+';animation-delay:'+(Math.random()*.25)+'s';
    u.appendChild(d);
  }
}
export function celebrate(){
  if(lic.tier==='owner') return ownerHello(true);
  const u=$('#unlock'); u.className='';
  u.innerHTML='<div class="ucard"><i class="crown big"></i><h2>'+esc(t('lic_unlocked'))+'</h2><p>'+esc(t('lic_unlocked_sub'))+'</p></div>';
  burst(u,46,[36,30]); u.classList.add('on'); setTimeout(()=>u.classList.remove('on'),3200);
}
// the red "Hello Boss" welcome
export function ownerHello(full){
  const u=$('#unlock'); u.className='owner';
  const msg=t(Math.random()<.5?'hello1':'hello2');
  u.innerHTML='<div class="ucard"><i class="crown big"></i><h2 class="type"></h2><p>'+esc(t('hello_sub'))+'</p></div>';
  const h=u.querySelector('.type'); let i=0;
  const tm=setInterval(()=>{ h.textContent=msg.slice(0,++i); if(i>=msg.length) clearInterval(tm); },55);
  if(full) burst(u,70,[345,30]);
  u.classList.add('on'); setTimeout(()=>u.classList.remove('on'),full?3600:2200);
}

function fmtTime(s){ return esc(s||''); }

// ---------- admin panel (owner and admins make customer keys here) ----------
async function renderHistory(){
  let h=[]; try{ h=await API.AdminHistory()||[]; }catch(e){}
  const box=$('#ahist'); box.textContent='';
  h.slice(0,40).forEach(x=>{
    const r=document.createElement('div'); r.className='hrow';
    r.innerHTML='<div><b>'+esc(x.machine)+'</b><small>'+fmtTime(x.date)+'</small></div>';
    const c=document.createElement('button'); c.className='btn ghost sm'; c.textContent=t('lic_copy'); c.onclick=()=>copy(x.key,c);
    r.appendChild(c); box.appendChild(r);
  });
}
function openAdmin(){
  $('#amodal').classList.add('on'); $('#amc').value=''; $('#aout').textContent=''; $('#aerr').textContent='';
  $('#acopy').style.display='none'; $('#aexp').style.display=isAdmin()?'':'none'; $('#aexpbox').style.display='none';
  renderHistory();
}

// ---------- owner panel ----------
let ownTab='admins';
function ownerTabs(){
  document.querySelectorAll('#otabs .chip').forEach(c=>c.classList.toggle('on',c.dataset.tab===ownTab));
  document.querySelectorAll('.otab').forEach(x=>x.style.display=x.dataset.tab===ownTab?'':'none');
}
async function renderAdmins(){
  let list=[]; try{ list=await API.OwnerAdmins()||[]; }catch(e){}
  let srv=false, blk=[]; try{ srv=await API.ServerOn(); if(srv) blk=await API.OwnerBlocked()||[]; }catch(e){}
  const box=$('#oadmins'); box.textContent='';
  if(srv){
    const sy=document.createElement('button'); sy.className='btn ghost sm'; sy.style.marginBottom='10px'; sy.textContent=t('own_sync');
    sy.onclick=async()=>{ sy.disabled=true; sy.textContent='…'; try{ await API.OwnerSync(); }catch(e){} renderAdmins(); };
    box.appendChild(sy);
  }
  const total=list.reduce((n,a)=>n+(a.sales||[]).length,0);
  box.insertAdjacentHTML('beforeend','<div class="ostats"><div><b>'+list.length+'</b><small>'+esc(t('own_st_admins'))+'</small></div><div><b>'+total+'</b><small>'+esc(t('own_st_keys'))+'</small></div><div><b>'+blk.filter(x=>list.some(a=>a.id===x)).length+'</b><small>'+esc(t('own_st_blocked'))+'</small></div></div>');
  if(!list.length){ box.insertAdjacentHTML('beforeend','<p class="about">'+esc(t('own_none'))+'</p>'); return; }
  list.forEach(a=>{
    const sales=a.sales||[], card=document.createElement('div'); card.className='acard';
    card.innerHTML='<div class="ahead"><div class="aname"><i class="oav">'+esc((a.name||'?')[0].toUpperCase())+'</i><span><b>'+esc(a.name)+'</b><small>'+esc(a.id)+'</small></span><u class="ost '+(blk.includes(a.id)?'bad">'+esc(t('own_st_off')):'ok">'+esc(t('own_st_on')))+'</u></div>'+
      '<div class="astat"><span class="big">'+sales.length+'</span><small>'+esc(t('own_sold',{n:sales.length}).replace(String(sales.length),'').trim()||'')+'</small></div></div>'+
      '<div class="ameta">'+(sales.length?esc(t('own_last',{d:sales[0].date})):esc(t('own_nosales')))+'</div>';
    const row=document.createElement('div'); row.className='row2';
    const k=document.createElement('button'); k.className='btn ghost sm'; k.textContent=t('own_showkey')+' · '+t('lic_copy'); k.onclick=()=>copy(a.key,k);
    const tg=document.createElement('button'); tg.className='btn ghost sm'; tg.textContent='▾'; tg.style.flex='0 0 44px';
    const rm=document.createElement('button'); rm.className='btn ghost sm danger'; rm.textContent=t('own_remove');
    rm.onclick=async()=>{ if(!confirm(t('own_confirm_rm',{n:a.name}))) return; rm.disabled=true; let e=''; try{ e=await API.OwnerRemoveAdmin(a.id); }catch(x){ e=String(x); } if(e) alert(friendly(e)); renderAdmins(); };
    row.append(k,tg);
    if(srv){
      const isB=blk.includes(a.id);
      if(isB) card.classList.add('blocked');
      const bb=document.createElement('button'); bb.className='btn ghost sm'+(isB?'':' danger'); bb.textContent=t(isB?'own_unblock':'own_block');
      bb.onclick=async()=>{ bb.disabled=true; let e=''; try{ e=await API.OwnerBlock(a.id,!isB); }catch(x){ e=String(x); } if(e){ alert(friendly(e)); } renderAdmins(); };
      row.append(bb);
    }
    row.append(rm); card.appendChild(row);
    const tbl=document.createElement('div'); tbl.className='stbl'; tbl.style.display='none';
    tbl.innerHTML=sales.map(x=>'<div class="srow"><b>'+esc(x.machine)+'</b><small>'+fmtTime(x.date)+'</small></div>').join('')||'';
    tg.onclick=()=>{ tbl.style.display=tbl.style.display==='none'?'':'none'; tg.textContent=tbl.style.display==='none'?'▾':'▴'; };
    card.appendChild(tbl); box.appendChild(card);
  });
}
function openOwner(){
  $('#omodal').classList.add('on'); $('#oname').value=''; $('#oerr').textContent=''; $('#okeyout').textContent=''; $('#okcopy').style.display='none';
  $('#oimp').value=''; $('#oimsg').textContent=''; ownTab='admins'; ownerTabs(); renderAdmins();
  $('#omc').value=''; $('#oout').textContent=''; $('#oerr2').textContent=''; $('#occopy').style.display='none'; renderOwnHist();
}
async function renderOwnHist(){
  let h=[]; try{ h=await API.AdminHistory()||[]; }catch(e){}
  const box=$('#ohist'); box.textContent='';
  h.slice(0,40).forEach(x=>{
    const r=document.createElement('div'); r.className='hrow';
    r.innerHTML='<div><b>'+esc(x.machine)+'</b><small>'+fmtTime(x.date)+'</small></div>';
    const c=document.createElement('button'); c.className='btn ghost sm'; c.textContent=t('lic_copy'); c.onclick=()=>copy(x.key,c);
    r.appendChild(c); box.appendChild(r);
  });
}

export function openPanel(){ if(isOwner()) openOwner(); else if(isAdmin()) openAdmin(); }

export function initLicense(changed){
  onChange=changed;
  $('#planpill').onclick=()=>{ if(lic.tier==='free') openLicense(); else openPanel(); };
  $('#lclose').onclick=closeLicense;
  $('#lmodal').addEventListener('pointerdown',e=>{ if(e.target.id==='lmodal') closeLicense(); });
  $('#lmcopy').onclick=e=>copy(lic.machine,e.currentTarget);
  $('#lgo').onclick=async()=>{
    const k=$('#lkey').value.trim(); if(!k) return;
    let err=''; try{ err=await API.Activate(k); }catch(e){ err=String(e); }
    if(err){ $('#lerr').textContent=friendly(err); return; }
    closeLicense(); await refreshLicense(); onChange(true); celebrate();
  };
  // admin panel
  $('#aclose').onclick=()=>$('#amodal').classList.remove('on');
  $('#agen').onclick=async()=>{
    $('#aerr').textContent=''; $('#aout').textContent='';
    let r; try{ r=await API.AdminGenerate($('#amc').value.trim()); }catch(e){ r={error:String(e)}; }
    if(r.error){ $('#aerr').textContent=friendly(r.error); if(r.error.startsWith('revoked')){ await refreshLicense(); onChange&&onChange(); } return; }
    $('#aout').textContent=r.key; $('#acopy').style.display=''; $('#acopy').onclick=e=>copy(r.key,e.currentTarget);
    renderHistory();
  };
  $('#aexp').onclick=async()=>{
    let r=''; try{ r=await API.AdminExportReport(); }catch(e){}
    $('#aexpbox').style.display=''; $('#aexptxt').value=r; $('#aexptxt').select(); copy(r,$('#aexp'));
  };
  // owner panel
  $('#oclose').onclick=()=>$('#omodal').classList.remove('on');
  document.querySelectorAll('#otabs .chip').forEach(c=>c.onclick=()=>{ ownTab=c.dataset.tab; ownerTabs(); });
  $('#ocreate').onclick=async()=>{
    $('#oerr').textContent=''; $('#okeyout').textContent='';
    let r; try{ r=await API.OwnerCreateAdmin($('#oname').value.trim()); }catch(e){ r={error:String(e)}; }
    if(r.error){ $('#oerr').textContent=friendly(r.error); return; }
    $('#okeyout').textContent=r.key; $('#okcopy').style.display=''; $('#okcopy').onclick=e=>copy(r.key,e.currentTarget);
    $('#oname').value=''; renderAdmins();
  };
  $('#oimport').onclick=async()=>{
    let r; try{ r=await API.OwnerImportReport($('#oimp').value.trim()); }catch(e){ r={error:String(e)}; }
    if(r.error){ $('#oimsg').className='err'; $('#oimsg').textContent=friendly(r.error); return; }
    $('#oimsg').className='ok'; $('#oimsg').textContent=t('own_imported',{n:r.added,a:r.admin}); $('#oimp').value=''; renderAdmins();
  };
  $('#ogen').onclick=async()=>{
    $('#oerr2').textContent=''; $('#oout').textContent='';
    let r; try{ r=await API.AdminGenerate($('#omc').value.trim()); }catch(e){ r={error:String(e)}; }
    if(r.error){ $('#oerr2').textContent=friendly(r.error); return; }
    $('#oout').textContent=r.key; $('#occopy').style.display=''; $('#occopy').onclick=e=>copy(r.key,e.currentTarget); renderOwnHist();
  };
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape') return;
    for(const id of ['#omodal','#amodal','#lmodal']) if($(id).classList.contains('on')){ $(id).classList.remove('on'); e.stopImmediatePropagation(); return; }
  },true);
  $('#sopenadmin').onclick=()=>{ $('#smodal').classList.remove('on'); openPanel(); };
  $('#sdeact').onclick=async()=>{ await API.Deactivate(); await refreshLicense(); onChange(false); };
}

// Fill the "Plan" row in Settings.
export function paintPlan(){
  const el=$('#splan'); if(!el) return;
  const txt=lic.tier==='free'?t('lic_free_plan',{a:lic.used,b:lic.limit}):lic.tier==='pro'?t('lic_pro_plan'):lic.tier==='owner'?t('lic_owner_plan'):t('lic_admin_named',{n:lic.name});
  el.innerHTML='<div class="plan '+lic.tier+'"><i class="crown"></i><span>'+esc(txt)+'</span></div>';
  $('#supgrade').style.display=lic.tier==='free'?'':'none';
  $('#sopenadmin').style.display=(isOwner()||isAdmin())?'':'none';
  $('#sdeact').style.display=lic.tier==='free'?'none':'';
  document.querySelectorAll('.prolock').forEach(x=>x.classList.toggle('locked',!isPro()));
}
