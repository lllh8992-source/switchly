import { t, accCount } from './i18n.js';

// Home-screen layouts. Each one draws the same data (platforms and the accounts
// saved for them) differently. The choice is kept in localStorage.
export const LAYOUTS=['quick','orbit','bento','poster','classic'];
const KEY='switchly-layout';
export function currentLayout(){
  try{ const l=localStorage.getItem(KEY); if(LAYOUTS.includes(l)) return l; }catch(e){}
  return 'quick';
}
export function setLayout(l){ try{ localStorage.setItem(KEY,l); }catch(e){} }

const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// ctx: { box, plats, accs:{name:[acc]}, theme, logo, open(name,el), swap(plat,acc), anim }
export function drawHome(ctx){
  const L=currentLayout(), box=ctx.box;
  box.className='lay-'+L+(ctx.anim?'':' still');
  box.innerHTML='';
  if(!ctx.plats.length) return false;
  ({quick,orbit,bento,poster,classic}[L])(ctx);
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
  if(all.length){
    const q=document.createElement('div'); q.className='qs';
    q.innerHTML='<div class="qh">'+t('lay_quick')+'</div>';
    const row=document.createElement('div'); row.className='qrow';
    all.forEach(({p,a},i)=>{
      const th=ctx.theme(p.name), c=document.createElement('button');
      c.className='qc'+(a.current?' on':''); c.style.cssText='--pa:'+th.accent+';--pc1:'+th.c1+';--pc2:'+th.c2+';--i:'+i;
      c.innerHTML='<i class="av">'+av(a)+'</i><span><b>'+esc(a.name)+'</b><small>'+esc(dn(p.name))+(a.current?' · '+t('active'):'')+'</small></span>';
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
  const r=document.createElement('div'); r.className='prow';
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
  const n=ctx.plats.length;
  ctx.plats.forEach((p,i)=>{
    const th=ctx.theme(p.name), ang=(i/n)*Math.PI*2-Math.PI/2;
    const x=50+Math.cos(ang)*39, y=50+Math.sin(ang)*35;
    const pl=document.createElement('div'); pl.className='pl'; pl.dataset.p=p.name;
    pl.style.cssText='left:'+x+'%;top:'+y+'%;--pa:'+th.accent+';--pc1:'+th.c1+';--pc2:'+th.c2+';--pg:'+th.glow+';--i:'+i+';--d:'+(18+i*3)+'s';
    const list=A(ctx,p), cur=list.find(a=>a.current);
    pl.innerHTML='<div class="moons">'+list.slice(0,6).map((a,k)=>
      '<button class="mn'+(a.current?' on':'')+'" style="--k:'+(k/Math.min(list.length,6)*360)+'deg" title="'+esc(a.name)+'" data-k="'+k+'"><span>'+av(a)+'</span></button>').join('')+'</div>'+
      '<button class="ball"><i class="logo-mask" style="--logo:'+ctx.logo(p.name)+'"></i></button>'+
      '<div class="pl-n">'+esc(dn(p.name))+'</div><div class="pl-s">'+(cur?esc(cur.name)+' · '+t('active'):accCount(list.length))+'</div>';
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
