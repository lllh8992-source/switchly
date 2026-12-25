import { t, accCount, ago } from './i18n.js';
import { isPro, isOwner } from './license.js';

// Home-screen layouts. Each one draws the same data (platforms and the accounts
// saved for them) differently. The choice is kept in localStorage.
export const LAYOUTS=['quick','orbit','bento','poster','sidebar','halo','shelves','dock','hex','spotlight','wallet','ribbon','cover','elements','board','stars','terminal','royal','classic'];
export const OWNER_LAYOUTS=['terminal','royal']; // only the owner key unlocks these
const KEY='switchly-layout';
// the layout the user chose; the free plan always gets Quick switch
export function chosenLayout(){
  try{ const l=localStorage.getItem(KEY); if(LAYOUTS.includes(l)) return l; }catch(e){}
  return 'quick';
}
export function currentLayout(){ if(!isPro()) return 'classic'; const l=chosenLayout(); return OWNER_LAYOUTS.includes(l)&&!isOwner()?'quick':l; } // the free plan gets the Classic screen

// ---- quick switch: which accounts appear in the top row ----
const QSK='switchly-qs', RK='switchly-recent';
const jget=(k,d)=>{ try{ return JSON.parse(localStorage.getItem(k))??d; }catch(e){ return d; } };
const jset=(k,v)=>{ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(e){} };
export const qsConfig=()=>Object.assign({mode:'recent',pins:[]},jget(QSK,{}));
export const setQsConfig=c=>jset(QSK,c);
export const accKey=(p,id)=>p+'|'+id;
export function noteUsed(p,id){ const k=accKey(p,id); jset(RK,[k,...jget(RK,[]).filter(x=>x!==k)].slice(0,20)); }
function noteSeenCurrent(all){ // accounts that are signed in but never used from Switchly yet
  const r=jget(RK,[]); let ch=false;
  all.filter(x=>x.a.current).forEach(x=>{ const k=accKey(x.p.name,x.a.id); if(!r.includes(k)){ r.push(k); ch=true; } });
  if(ch) jset(RK,r.slice(0,20));
}
function qsPick(all){
  const cfg=qsConfig(), by=new Map(all.map(x=>[accKey(x.p.name,x.a.id),x]));
  if(cfg.mode==='pick') return cfg.pins.map(k=>by.get(k)).filter(Boolean);
  noteSeenCurrent(all);
  return jget(RK,[]).map(k=>by.get(k)).filter(Boolean).slice(0,2);
}
export function setLayout(l){ try{ localStorage.setItem(KEY,l); }catch(e){} }

const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// ctx: { box, plats, accs:{name:[acc]}, theme, logo, open(name,el), swap(plat,acc), anim }
export function drawHome(ctx){
  const L=currentLayout(), box=ctx.box;
  box.className='lay-'+L+(ctx.anim?'':' still');
  document.documentElement.dataset.layout=L;
  box.innerHTML='';
  if(!ctx.plats.length) return false;
  if(ctx.tint) ctx.tint(L==='sidebar'||L==='halo'||L==='dock'?pickSel(ctx):null);
  ({quick,orbit,bento,poster,sidebar,halo,shelves,dock,hex,spotlight,wallet,ribbon,cover,elements,board,stars,terminal,royal,classic}[L])(ctx);
  return true;
}

const A=(ctx,p)=>ctx.accs[p.name]||[];
const dn=n=>String(n).replace(/\s*\(.*\)\s*$/,'');
const av=a=>esc((a.name[0]||'?').toUpperCase());

function chips(ctx,p,max){
  const list=A(ctx,p), out=document.createElement('div'); out.className='chs';
  list.slice(0,max||4).forEach(a=>{
    const c=document.createElement('span'); c.className='ch'+(a.current?' on':''); c.tabIndex=0; c.setAttribute('role','button');
    c.title=a.name;
    c.innerHTML='<i class="av">'+av(a)+'</i><em>'+esc(a.name)+'</em>';
    const go=e=>{ e.stopPropagation(); ctx.swap(p.name,a); };
    c.onclick=go; c.onkeydown=e=>{ if(e.key==='Enter') go(e); };
    out.appendChild(c);
  });
  if(list.length>(max||4)){ const m=document.createElement('span'); m.className='ch more'; m.textContent='+'+(list.length-(max||4)); out.appendChild(m); }
  if(!list.length){ const c=document.createElement('span'); c.className='ch add'; c.textContent=t('lay_add'); out.appendChild(c); }
  return out;
}

function card(ctx,p,i,cls){
  const th=ctx.theme(p.name), b=document.createElement('div');
  b.className='gc '+(cls||''); b.tabIndex=0; b.setAttribute('role','button'); b.dataset.p=p.name;
  b.style.cssText='--i:'+i+';--pa:'+th.accent+';--pc1:'+th.c1+';--pc2:'+th.c2+';--pg:'+th.glow;
  const n=A(ctx,p), cur=n.find(a=>a.current);
  b.innerHTML='<i class="wm logo-mask" style="--logo:'+ctx.logo(p.name)+'"></i>'+
    '<i class="lg logo-mask" style="--logo:'+ctx.logo(p.name)+'"></i>'+
    '<div class="nm">'+esc(dn(p.name))+'</div>'+
    '<div class="sb">'+accCount(n.length)+(cur?' · '+t('lay_signed',{n:esc(cur.name)}):'')+'</div>';
  b.appendChild(chips(ctx,p,cls&&cls.includes('big')?6:3));
  b.onclick=()=>ctx.open(p.name,b);
  b.onkeydown=e=>{ if(e.key==='Enter') ctx.open(p.name,b); };
  return b;
}

// ---- quick switch row + glowing cards ----
function quick(ctx){
  const all=[];
  ctx.plats.forEach(p=>A(ctx,p).forEach(a=>all.push({p,a})));
  const pick=qsPick(all);
  if(pick.length){
    const q=document.createElement('div'); q.className='qs';
    q.innerHTML='<div class="qh">'+t('lay_quick')+'</div>';
    const row=document.createElement('div'); row.className='qrow';
    pick.forEach(({p,a},i)=>{
      const th=ctx.theme(p.name), c=document.createElement('button');
      c.className='qc'+(a.current?' on':''); c.style.cssText='--pa:'+th.accent+';--pc1:'+th.c1+';--pc2:'+th.c2+';--i:'+i;
      c.innerHTML='<span class="qav"><i class="av">'+av(a)+'</i><span class="qlogo"><i class="logo-mask" style="--logo:'+ctx.logo(p.name)+'"></i></span></span>'+
        '<span class="qt"><b>'+esc(a.name)+'</b><small>'+esc(dn(p.name))+'</small><em>'+esc(ago(a.lastUsed,a.current))+'</em></span>';
      c.onclick=()=>ctx.swap(p.name,a); row.appendChild(c);
    });
    q.appendChild(row); ctx.box.appendChild(q);
  }
  const h=document.createElement('div'); h.className='qh ph'; h.textContent=t('lay_platforms'); ctx.box.appendChild(h);
  const g=document.createElement('div'); g.className='qgrid';
  ctx.plats.forEach((p,i)=>g.appendChild(card(ctx,p,i,'glow')));
  ctx.box.appendChild(g);
}

// ---- bento: the platform you use most is big ----
function bento(ctx){
  const g=document.createElement('div'); g.className='bgrid';
  const order=[...ctx.plats].sort((a,b)=>(A(ctx,b).some(x=>x.current)-A(ctx,a).some(x=>x.current))||(A(ctx,b).length-A(ctx,a).length));
  order.forEach((p,i)=>g.appendChild(card(ctx,p,i,i===0&&order.length>2?'glass big':'glass')));
  ctx.box.appendChild(g);
}

// ---- posters: the hovered one grows ----
function poster(ctx){
  const r=document.createElement('div'); r.className='prow'+(ctx.plats.length<=6?' few':'');
  ctx.plats.forEach((p,i)=>{
    const th=ctx.theme(p.name), c=document.createElement('div');
    c.className='pc'; c.tabIndex=0; c.setAttribute('role','button');
    c.style.cssText='--i:'+i+';--pa:'+th.accent+';--pc1:'+th.c1+';--pc2:'+th.c2+';--pg:'+th.glow;
    const n=A(ctx,p);
    c.innerHTML='<i class="wm logo-mask" style="--logo:'+ctx.logo(p.name)+'"></i><i class="lg logo-mask" style="--logo:'+ctx.logo(p.name)+'"></i>'+
      '<div class="pn">'+esc(dn(p.name))+'</div><div class="ps">'+accCount(n.length)+'</div>';
    const ex=document.createElement('div'); ex.className='pex';
    ex.appendChild(chips(ctx,p,3));
    const o=document.createElement('button'); o.className='pbtn'; o.textContent=t('lay_open'); o.onclick=e=>{ e.stopPropagation(); ctx.open(p.name,c); };
    ex.appendChild(o); c.appendChild(ex);
    c.onclick=()=>ctx.open(p.name,c);
    r.appendChild(c);
  });
  ctx.box.appendChild(r);
}

// ---- orbit: platforms are planets, accounts are moons ----
function orbit(ctx){
  const sky=document.createElement('div'); sky.className='sky';
  sky.innerHTML='<i class="ring r1"></i><i class="ring r2"></i><img class="core" src="/icon.png" alt="">';
  const n=ctx.plats.length, many=n>8;
  if(many) sky.classList.add('many');
  // few platforms: one ring. many: an outer and an inner ring, smaller planets
  const inner=many?Math.floor(n*0.38):0, outer=n-inner;
  const sc=n<=7?1:n<=11?.78:.62;
  ctx.plats.forEach((p,i)=>{
    const th=ctx.theme(p.name), ring=many&&i>=outer?1:0;
    const k=ring?i-outer:i, cnt=ring?inner:outer;
    const ang=(k/cnt)*Math.PI*2-Math.PI/2+(ring?Math.PI/cnt:0);
    const rx=ring?22:40, ry=ring?18:30;
    const x=50+Math.cos(ang)*rx, y=46+Math.sin(ang)*ry;
    const pl=document.createElement('div'); pl.className='pl'; pl.dataset.p=p.name;
    pl.style.cssText='left:'+x+'%;top:'+y+'%;--pa:'+th.accent+';--pc1:'+th.c1+';--pc2:'+th.c2+';--pg:'+th.glow+';--i:'+i+';--d:'+(18+(i%6)*3)+'s;--sc:'+sc;
    const list=A(ctx,p), cur=list.find(a=>a.current);
    pl.innerHTML='<div class="pi"><div class="moons">'+list.slice(0,5).map((a,j)=>
      '<button class="mn'+(a.current?' on':'')+'" style="--k:'+(j/Math.min(list.length,5)*360)+'deg" title="'+esc(a.name)+'" data-k="'+j+'"><span>'+av(a)+'</span></button>').join('')+'</div>'+
      '<button class="ball" title="'+esc(p.name)+'"><i class="logo-mask" style="--logo:'+ctx.logo(p.name)+'"></i></button>'+
      '<div class="pl-n">'+esc(dn(p.name))+'</div><div class="pl-s">'+(cur?esc(cur.name)+' · '+t('active'):accCount(list.length))+'</div></div>';
    pl.querySelector('.ball').onclick=()=>ctx.open(p.name,pl.querySelector('.ball'));
    pl.querySelectorAll('.mn').forEach(m=>m.onclick=e=>{ e.stopPropagation(); ctx.swap(p.name,list[+m.dataset.k]); });
    sky.appendChild(pl);
  });
  ctx.box.appendChild(sky);
}

// ---- classic tiles (the first design) ----
function classic(ctx){
  ctx.plats.forEach((p,i)=>{
    const th=ctx.theme(p.name), b=document.createElement('button');
    b.className='tile'; b.dataset.p=p.name; b.style.setProperty('--i',i); b.style.setProperty('--pa',th.accent);
    b.innerHTML='<i class="logo-mask" style="--logo:'+ctx.logo(p.name)+'"></i>'+
      '<span class="tname'+(p.name.length>14?' long':'')+'">'+esc(p.name)+'</span>'+
      (p.installed?'<i class="dotbadge" title="'+t('installed')+'"></i>':'');
    b.onclick=()=>ctx.open(p.name,b);
    ctx.box.appendChild(b);
  });
}

// ---- sidebar: a rail of platforms, the chosen one fills the page ----
let sel=null;
function pickSel(ctx){
  if(!sel||!ctx.plats.find(p=>p.name===sel)){
    const c=ctx.plats.find(p=>A(ctx,p).some(a=>a.current));
    sel=(c||ctx.plats[0]).name;
  }
  return sel;
}
function vars(th){ return '--pa:'+th.accent+';--pc1:'+th.c1+';--pc2:'+th.c2+';--pg:'+th.glow; }
function accCard(ctx,p,a,i){
  const c=document.createElement('button'); c.className='ac'+(a.current?' on':''); c.style.setProperty('--i',i);
  c.innerHTML='<i class="av big">'+av(a)+'</i><b>'+esc(a.name)+'</b><small>'+esc(ago(a.lastUsed,a.current))+'</small>'+(a.current?'<span class="bdg">'+esc(t('active'))+'</span>':'');
  c.onclick=()=>ctx.swap(p.name,a); return c;
}
function sidebar(ctx){
  const w=document.createElement('div'); w.className='sbw';
  const rail=document.createElement('nav'); rail.className='rail';
  const main=document.createElement('section'); main.className='smain';
  const draw=()=>{
    const p=ctx.plats.find(x=>x.name===sel), th=ctx.theme(p.name);
    w.style.cssText=vars(th); if(ctx.tint) ctx.tint(p.name);
    rail.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.p===sel));
    const list=A(ctx,p);
    main.innerHTML='<div class="mh"><i class="logo-mask" style="--logo:'+ctx.logo(p.name)+'"></i><div><h2>'+esc(dn(p.name))+'</h2><p>'+accCount(list.length)+'</p></div></div>';
    const g=document.createElement('div'); g.className='ag';
    list.forEach((a,i)=>g.appendChild(accCard(ctx,p,a,i)));
    const add=document.createElement('button'); add.className='ac add'; add.innerHTML='<i class="av big">+</i><b>'+esc(t('lay_add').replace('+ ',''))+'</b>';
    add.onclick=()=>ctx.open(p.name,add); g.appendChild(add);
    main.appendChild(g);
    const open=document.createElement('button'); open.className='btn ghost sopen'; open.textContent=t('lay_open'); open.onclick=()=>ctx.open(p.name,open);
    main.appendChild(open);
  };
  ctx.plats.forEach(p=>{
    const b=document.createElement('button'); b.dataset.p=p.name; b.title=p.name; b.style.cssText=vars(ctx.theme(p.name));
    b.innerHTML='<i class="logo-mask" style="--logo:'+ctx.logo(p.name)+'"></i>';
    b.onclick=()=>{ sel=p.name; draw(); }; rail.appendChild(b);
  });
  w.append(rail,main); ctx.box.appendChild(w); draw();
}

// ---- halo: one big orb, its accounts circle around it, a dock below ----
function halo(ctx){
  const w=document.createElement('div'); w.className='halow';
  const stage=document.createElement('div'); stage.className='hstage';
  const dock=document.createElement('div'); dock.className='hdock';
  const draw=()=>{
    const p=ctx.plats.find(x=>x.name===sel), th=ctx.theme(p.name), list=A(ctx,p).slice(0,8);
    w.style.cssText=vars(th); if(ctx.tint) ctx.tint(p.name);
    dock.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.p===sel));
    stage.innerHTML='<div class="hring"></div><button class="hball"><i class="logo-mask" style="--logo:'+ctx.logo(p.name)+'"></i></button>'+
      '<div class="hmoons">'+list.map((a,k)=>'<button class="hm'+(a.current?' on':'')+'" style="--k:'+(k/list.length*360)+'deg" title="'+esc(a.name)+'" data-k="'+k+'"><span>'+av(a)+'</span><em>'+esc(a.name)+'</em></button>').join('')+'</div>'+
      '<div class="hname"><h2>'+esc(dn(p.name))+'</h2><p>'+accCount(A(ctx,p).length)+'</p><button class="btn ghost">'+esc(t('lay_open'))+'</button></div>';
    stage.querySelector('.hball').onclick=()=>ctx.open(p.name,stage.querySelector('.hball'));
    stage.querySelector('.hname .btn').onclick=()=>ctx.open(p.name,stage.querySelector('.hname .btn'));
    stage.querySelectorAll('.hm').forEach(m=>m.onclick=()=>ctx.swap(p.name,list[+m.dataset.k]));
  };
  ctx.plats.forEach(p=>{
    const b=document.createElement('button'); b.dataset.p=p.name; b.title=p.name; b.style.cssText=vars(ctx.theme(p.name));
    b.innerHTML='<i class="logo-mask" style="--logo:'+ctx.logo(p.name)+'"></i>';
    b.onclick=()=>{ sel=p.name; draw(); }; dock.appendChild(b);
  });
  w.append(stage,dock); ctx.box.appendChild(w); draw();
}

// ---- shelves: one row per platform, its accounts sliding sideways (good with many accounts) ----
function shelves(ctx){
  const w=document.createElement('div'); w.className='shw';
  ctx.plats.forEach((p,r)=>{
    const th=ctx.theme(p.name), list=A(ctx,p), row=document.createElement('section');
    row.className='shr'; row.style.cssText=vars(th)+';--i:'+r;
    row.innerHTML='<header><button class="shh"><i class="logo-mask" style="--logo:'+ctx.logo(p.name)+'"></i><b>'+esc(dn(p.name))+'</b><small>'+accCount(list.length)+'</small></button></header>';
    const strip=document.createElement('div'); strip.className='shs';
    list.forEach((a,i)=>strip.appendChild(accCard(ctx,p,a,i)));
    const add=document.createElement('button'); add.className='ac add'; add.innerHTML='<i class="av big">+</i><b>'+esc(t('lay_add').replace('+ ',''))+'</b>';
    add.onclick=()=>ctx.open(p.name,add); strip.appendChild(add);
    row.querySelector('.shh').onclick=()=>ctx.open(p.name,row.querySelector('.shh'));
    row.appendChild(strip); w.appendChild(row);
  });
  ctx.box.appendChild(w);
}

// ---- dock: accounts as big cards in the middle, a magnifying dock of platforms below ----
function dock(ctx){
  const w=document.createElement('div'); w.className='dkw';
  const stage=document.createElement('div'); stage.className='dks';
  const bar=document.createElement('div'); bar.className='dkbar';
  const draw=()=>{
    const p=ctx.plats.find(x=>x.name===sel), th=ctx.theme(p.name), list=A(ctx,p);
    w.style.cssText=vars(th); if(ctx.tint) ctx.tint(p.name);
    bar.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.p===sel));
    stage.innerHTML='<h2>'+esc(dn(p.name))+'</h2><p>'+accCount(list.length)+'</p>';
    const row=document.createElement('div'); row.className='dkr';
    list.forEach((a,i)=>row.appendChild(accCard(ctx,p,a,i)));
    const add=document.createElement('button'); add.className='ac add'; add.innerHTML='<i class="av big">+</i><b>'+esc(t('lay_add').replace('+ ',''))+'</b>';
    add.onclick=()=>ctx.open(p.name,add); row.appendChild(add);
    stage.appendChild(row);
    const o=document.createElement('button'); o.className='btn ghost sopen'; o.textContent=t('lay_open'); o.onclick=()=>ctx.open(p.name,o); stage.appendChild(o);
  };
  ctx.plats.forEach(p=>{
    const b=document.createElement('button'); b.dataset.p=p.name; b.title=p.name; b.style.cssText=vars(ctx.theme(p.name));
    b.innerHTML='<i class="logo-mask" style="--logo:'+ctx.logo(p.name)+'"></i>';
    b.onclick=()=>{ sel=p.name; draw(); }; bar.appendChild(b);
  });
  w.append(stage,bar); ctx.box.appendChild(w); draw();
}

// ---- terminal (owner): a console listing every platform and account ----
function terminal(ctx){
  const w=document.createElement('div'); w.className='tmw';
  w.innerHTML='<div class="tmh"><i></i><i></i><i></i><span>switchly@owner:~$ accounts --all</span></div>';
  const body=document.createElement('div'); body.className='tmb';
  ctx.plats.forEach((p,r)=>{
    const th=ctx.theme(p.name), list=A(ctx,p), row=document.createElement('div');
    row.className='tmr'; row.style.cssText=vars(th)+';--i:'+r;
    const n=document.createElement('button'); n.className='tmn'; n.innerHTML='<i class="logo-mask" style="--logo:'+ctx.logo(p.name)+'"></i>'+esc(dn(p.name).toLowerCase().replace(/\s+/g,'-'))+' <small>('+list.length+')</small>';
    n.onclick=()=>ctx.open(p.name,n); row.appendChild(n);
    const l=document.createElement('div'); l.className='tml';
    list.forEach(a=>{ const b=document.createElement('button'); b.className='tma'+(a.current?' on':'');
      b.innerHTML=(a.current?'<b>●</b> ':'')+esc(a.name)+' <small>'+esc(ago(a.lastUsed,a.current))+'</small>'; b.onclick=()=>ctx.swap(p.name,a); l.appendChild(b); });
    const add=document.createElement('button'); add.className='tma add'; add.textContent='+ new'; add.onclick=()=>ctx.open(p.name,add); l.appendChild(add);
    row.appendChild(l); body.appendChild(row);
  });
  w.appendChild(body); ctx.box.appendChild(w);
}

// ---- royal (owner): your active account as a golden banner, platforms as glass cards ----
function royal(ctx){
  let cur=null, cp=null;
  ctx.plats.forEach(p=>A(ctx,p).forEach(a=>{ if(a.current&&!cur){ cur=a; cp=p; } }));
  const hero=document.createElement('div'); hero.className='ryh';
  hero.innerHTML='<i class="ryc">&#9819;</i><div><small>'+esc(cur?t('lay_signed',{n:''}).replace(/\s*$/,''):t('lay_platforms'))+'</small><h2>'+esc(cur?cur.name:'Switchly')+'</h2><em>'+esc(cur?dn(cp.name):'')+'</em></div>';
  ctx.box.appendChild(hero);
  const g=document.createElement('div'); g.className='bgrid ryg';
  ctx.plats.forEach((p,i)=>g.appendChild(card(ctx,p,i,'glass')));
  ctx.box.appendChild(g);
}

// ---- hex: a honeycomb of platforms ----
function hex(ctx){
  const w=document.createElement('div'); w.className='hxw';
  const per=Math.max(2,Math.min(6,Math.floor((ctx.box.clientWidth||900)/168)));
  let i=0,row=0;
  while(i<ctx.plats.length){
    const n=row%2?per-1:per, r=document.createElement('div'); r.className='hxr';
    ctx.plats.slice(i,i+n).forEach((p,k)=>{
      const th=ctx.theme(p.name), list=A(ctx,p), cur=list.find(a=>a.current);
      const b=document.createElement('button'); b.className='hx'+(cur?' live':''); b.style.cssText=vars(th)+';--i:'+(i+k);
      b.innerHTML='<span class="hxi"><i class="logo-mask" style="--logo:'+ctx.logo(p.name)+'"></i><b>'+esc(dn(p.name))+'</b><small>'+(cur?esc(cur.name):accCount(list.length))+'</small></span>';
      b.onclick=()=>ctx.open(p.name,b); r.appendChild(b);
    });
    w.appendChild(r); i+=n; row++;
  }
  ctx.box.appendChild(w);
}

// ---- spotlight: type a name, press Enter, you are switched ----
function spotlight(ctx){
  const all=[]; ctx.plats.forEach(p=>A(ctx,p).forEach(a=>all.push({p,a})));
  all.sort((x,y)=>(y.a.current-x.a.current)||((y.a.lastUsed||0)-(x.a.lastUsed||0)));
  const w=document.createElement('div'); w.className='spw';
  w.innerHTML='<div class="spb"><i class="spi">&#9906;</i><input id="spq" autocomplete="off" spellcheck="false" placeholder="'+esc(t('sp_ph'))+'"></div><div class="spl"></div><div class="spc"></div>';
  const list=w.querySelector('.spl'), q=w.querySelector('#spq'), chips=w.querySelector('.spc');
  let sel=0, shown=[];
  const draw=()=>{
    const s=q.value.trim().toLowerCase();
    shown=(s?all.filter(x=>(x.a.name+' '+x.p.name).toLowerCase().includes(s)):all).slice(0,8);
    sel=Math.min(sel,Math.max(0,shown.length-1)); list.innerHTML='';
    if(!shown.length){ list.innerHTML='<div class="spe">'+esc(t('sp_none'))+'</div>'; return; }
    shown.forEach((x,k)=>{
      const th=ctx.theme(x.p.name), b=document.createElement('button'); b.className='spr'+(k===sel?' on':''); b.style.cssText=vars(th);
      b.innerHTML='<i class="av">'+av(x.a)+'</i><span><b>'+esc(x.a.name)+'</b><small>'+esc(dn(x.p.name))+' · '+esc(ago(x.a.lastUsed,x.a.current))+'</small></span>'+(x.a.current?'<em>'+esct('active')+'</em>':'<kbd>&#8629;</kbd>');
      b.onclick=()=>ctx.swap(x.p.name,x.a); b.onmouseenter=()=>{ sel=k; list.querySelectorAll('.spr').forEach((e,j)=>e.classList.toggle('on',j===k)); };
      list.appendChild(b);
    });
  };
  q.oninput=()=>{ sel=0; draw(); };
  q.onkeydown=e=>{
    if(e.key==='ArrowDown'){ sel=Math.min(sel+1,shown.length-1); draw(); e.preventDefault(); }
    else if(e.key==='ArrowUp'){ sel=Math.max(sel-1,0); draw(); e.preventDefault(); }
    else if(e.key==='Enter'&&shown[sel]) ctx.swap(shown[sel].p.name,shown[sel].a);
  };
  ctx.plats.forEach(p=>{ const th=ctx.theme(p.name), c=document.createElement('button'); c.className='spch'; c.style.cssText=vars(th);
    c.innerHTML='<i class="logo-mask" style="--logo:'+ctx.logo(p.name)+'"></i>'+esc(dn(p.name)); c.onclick=()=>ctx.open(p.name,c); chips.appendChild(c); });
  ctx.box.appendChild(w); draw(); setTimeout(()=>{ try{ q.focus(); }catch(e){} },80);
}

// ---- wallet: platforms are stacked cards, tap one to open its accounts ----
function wallet(ctx){
  const w=document.createElement('div'); w.className='wlw';
  ctx.plats.forEach((p,i)=>{
    const th=ctx.theme(p.name), list=A(ctx,p), c=document.createElement('div');
    c.className='wl'; c.style.cssText=vars(th)+';--i:'+i+';z-index:'+(i+1);
    c.innerHTML='<div class="wlh"><i class="logo-mask" style="--logo:'+ctx.logo(p.name)+'"></i><b>'+esc(dn(p.name))+'</b><small>'+accCount(list.length)+'</small></div>';
    const body=document.createElement('div'); body.className='wla';
    list.forEach((a,k)=>{ const b=document.createElement('button'); b.className='wlc'+(a.current?' on':''); b.innerHTML='<i class="av">'+av(a)+'</i><b>'+esc(a.name)+'</b><small>'+esc(ago(a.lastUsed,a.current))+'</small>'; b.onclick=e=>{ e.stopPropagation(); ctx.swap(p.name,a); }; body.appendChild(b); });
    const add=document.createElement('button'); add.className='wlc add'; add.innerHTML='<i class="av">+</i><b>'+esc(t('lay_add').replace('+ ',''))+'</b>'; add.onclick=e=>{ e.stopPropagation(); ctx.open(p.name,add); }; body.appendChild(add);
    const all=document.createElement('button'); all.className='wlo'; all.textContent=t('lay_open'); all.onclick=e=>{ e.stopPropagation(); ctx.open(p.name,all); }; body.appendChild(all);
    c.appendChild(body);
    c.onclick=()=>{ const was=c.classList.contains('open'); w.querySelectorAll('.wl.open').forEach(x=>x.classList.remove('open')); if(!was) c.classList.add('open'); };
    w.appendChild(c);
  });
  ctx.box.appendChild(w);
}


// ---- ribbon: tall strips, the one you point at opens up and shows its accounts ----
function ribbon(ctx){
  const w=document.createElement('div'); w.className='rbw';
  let cur=Math.max(0,ctx.plats.findIndex(p=>A(ctx,p).some(a=>a.current)));
  const strips=[];
  ctx.plats.forEach((p,i)=>{
    const th=ctx.theme(p.name), list=A(ctx,p), live=list.find(a=>a.current);
    const s=document.createElement('div'); s.className='rb'+(i===cur?' on':''); s.style.cssText=vars(th)+';--i:'+i; s.tabIndex=0;
    s.innerHTML='<i class="rbl logo-mask" style="--logo:'+ctx.logo(p.name)+'"></i><span class="rbv">'+esc(dn(p.name))+'</span>'+
      '<div class="rbc"><b>'+esc(dn(p.name))+'</b><small>'+(live?esc(live.name)+' · '+t('active'):accCount(list.length))+'</small></div>';
    s.querySelector('.rbc').appendChild(chips(ctx,p,5));
    const open=document.createElement('button'); open.className='rbo'; open.textContent=t('lay_open'); open.onclick=e=>{e.stopPropagation();ctx.open(p.name,open)}; s.querySelector('.rbc').appendChild(open);
    const act=()=>{ strips.forEach((x,j)=>x.classList.toggle('on',j===i)); };
    s.onmouseenter=act; s.onfocus=act; s.onclick=()=>{ if(s.classList.contains('on')) return; act(); };
    strips.push(s); w.appendChild(s);
  });
  ctx.box.appendChild(w);
}

// ---- cover flow: swipe through big platform cards ----
function cover(ctx){
  const w=document.createElement('div'); w.className='cvw';
  let c=Math.max(0,ctx.plats.findIndex(p=>A(ctx,p).some(a=>a.current)));
  const st=document.createElement('div'); st.className='cvs'; w.appendChild(st);
  const info=document.createElement('div'); info.className='cvi'; w.appendChild(info);
  const items=ctx.plats.map((p,i)=>{
    const th=ctx.theme(p.name), b=document.createElement('button'); b.className='cv'; b.style.cssText=vars(th);
    b.innerHTML='<i class="logo-mask" style="--logo:'+ctx.logo(p.name)+'"></i><span>'+esc(dn(p.name))+'</span>';
    b.onclick=()=>{ if(i===c) ctx.open(p.name,b); else{ c=i; paint(); } };
    st.appendChild(b); return b;
  });
  const arrows=[['cvp','\u2039',-1],['cvn','\u203a',1]].map(([k,ch,d])=>{ const a=document.createElement('button'); a.className='cva '+k; a.textContent=ch; a.onclick=()=>{ c=Math.max(0,Math.min(items.length-1,c+d)); paint(); }; w.appendChild(a); return a; });
  function paint(){
    items.forEach((b,i)=>{ const o=i-c, ab=Math.abs(o);
      b.style.transform='translateX(calc(-50% + '+(o*175)+'px)) translateZ('+(-ab*140)+'px) rotateY('+(o===0?0:(o>0?-48:48))+'deg) scale('+(o===0?1:.86)+')';
      b.style.zIndex=100-ab; b.style.opacity=ab>3?0:1-ab*.18; b.style.pointerEvents=ab>3?'none':'auto'; b.classList.toggle('mid',o===0); });
    const p=ctx.plats[c], list=A(ctx,p), live=list.find(a=>a.current), th=ctx.theme(p.name);
    info.style.cssText=vars(th); info.innerHTML='<h3>'+esc(dn(p.name))+'</h3><small>'+(live?esc(live.name)+' · '+t('active'):accCount(list.length))+'</small>';
    info.appendChild(chips(ctx,p,6));
  }
  w.addEventListener('wheel',e=>{ e.preventDefault(); if(w._t&&Date.now()-w._t<200) return; w._t=Date.now(); c=Math.max(0,Math.min(items.length-1,c+(e.deltaY>0||e.deltaX>0?1:-1))); paint(); },{passive:false});
  ctx.box.appendChild(w); paint();
}


// ---- elements: every platform is a cell of a periodic table ----
function elements(ctx){
  const w=document.createElement('div'); w.className='elw';
  const sym=n=>{ const c=dn(n).replace(/[^A-Za-z]/g,''); return (c[0]||'?').toUpperCase()+(c[1]||'').toLowerCase(); };
  ctx.plats.forEach((p,i)=>{
    const th=ctx.theme(p.name), list=A(ctx,p), cur=list.find(a=>a.current);
    const b=document.createElement('button'); b.className='el'+(cur?' live':''); b.style.cssText=vars(th)+';--i:'+i; b.title=p.name;
    b.innerHTML='<em>'+(i+1)+'</em><i class="logo-mask" style="--logo:'+ctx.logo(p.name)+'"></i><strong>'+sym(p.name)+'</strong><span>'+esc(dn(p.name))+'</span><small>'+list.length+'</small>'+(cur?'<u></u>':'');
    b.onclick=()=>ctx.open(p.name,b); w.appendChild(b);
  });
  ctx.box.appendChild(w);
}

// ---- board: an airport departures board of every account ----
function board(ctx){
  const rows=[]; ctx.plats.forEach(p=>{ const l=A(ctx,p); if(l.length) l.forEach(a=>rows.push({p,a})); else rows.push({p,a:null}); });
  rows.sort((x,y)=>((y.a&&y.a.current)|0)-((x.a&&x.a.current)|0)||((y.a?y.a.lastUsed:0)||0)-((x.a?x.a.lastUsed:0)||0));
  const w=document.createElement('div'); w.className='bdw';
  w.innerHTML='<div class="bdh"><span>'+esc(t('lay_n_board'))+'</span><span class="bdt"></span></div><div class="bdr bdc"><b>PLATFORM</b><b>ACCOUNT</b><b>LAST</b><b>STATUS</b></div>';
  const clock=w.querySelector('.bdt'); const tick=()=>{ if(clock.isConnected) clock.textContent=new Date().toTimeString().slice(0,5); }; tick();
  const list=document.createElement('div'); list.className='bdl';
  rows.forEach(({p,a},i)=>{
    const th=ctx.theme(p.name), r=document.createElement('button'); r.className='bdr'+(a&&a.current?' on':''); r.style.cssText=vars(th)+';--i:'+i;
    r.innerHTML='<span class="bp"><i class="logo-mask" style="--logo:'+ctx.logo(p.name)+'"></i>'+esc(dn(p.name))+'</span><span class="ba">'+(a?esc(a.name):'—')+'</span><span class="bl">'+(a?esc(ago(a.lastUsed,a.current)):'')+'</span><span class="bs">'+(a?(a.current?'ACTIVE':'READY'):'EMPTY')+'</span>';
    r.onclick=()=>a?ctx.swap(p.name,a):ctx.open(p.name,r); list.appendChild(r);
  });
  w.appendChild(list); ctx.box.appendChild(w);
}

// ---- stars: a constellation, platforms are stars joined by lines ----
function stars(ctx){
  const n=ctx.plats.length, w=document.createElement('div'); w.className='stw';
  const pts=ctx.plats.map((p,i)=>{ const a=i*2.399963, r=Math.sqrt((i+.6)/n); return {x:50+Math.cos(a)*r*40+Math.sin(i*5.1)*3, y:46+Math.sin(a)*r*34+Math.cos(i*3.7)*3}; });
  const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg'); svg.setAttribute('viewBox','0 0 100 100'); svg.setAttribute('preserveAspectRatio','none'); svg.setAttribute('class','stl');
  const used=new Set();
  pts.forEach((a,i)=>{ const near=pts.map((b,j)=>({j,d:(a.x-b.x)**2+(a.y-b.y)**2})).filter(o=>o.j!==i).sort((u,v)=>u.d-v.d).slice(0,2);
    near.forEach(o=>{ const k=Math.min(i,o.j)+'-'+Math.max(i,o.j); if(used.has(k)) return; used.add(k);
      const l=document.createElementNS(ns,'line'); l.setAttribute('x1',a.x); l.setAttribute('y1',a.y); l.setAttribute('x2',pts[o.j].x); l.setAttribute('y2',pts[o.j].y); svg.appendChild(l); }); });
  w.appendChild(svg);
  ctx.plats.forEach((p,i)=>{
    const th=ctx.theme(p.name), list=A(ctx,p), cur=list.find(a=>a.current);
    const s=document.createElement('div'); s.className='st'+(cur?' live':''); s.style.cssText=vars(th)+';left:'+pts[i].x+'%;top:'+pts[i].y+'%;--i:'+i;
    s.innerHTML='<button class="sb2" title="'+esc(p.name)+'"><i class="logo-mask" style="--logo:'+ctx.logo(p.name)+'"></i></button><div class="sn">'+esc(dn(p.name))+'</div><div class="sc"></div>';
    s.querySelector('.sb2').onclick=()=>ctx.open(p.name,s.querySelector('.sb2'));
    s.querySelector('.sc').appendChild(chips(ctx,p,4));
    w.appendChild(s);
  });
  ctx.box.appendChild(w);
}
