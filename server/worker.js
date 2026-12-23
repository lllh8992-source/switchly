// Switchly control server: a tiny Cloudflare Worker.
// - lets the OWNER block / unblock an admin instantly (from the web panel or the app)
// - receives the admins' signed sales reports live
// Secrets: none. The owner key never leaves your browser/app; requests are signed with it.

const OWNER_PUB = "c710c8a819e4f59ddb91d3aa10c440b9da260b44e854c5f35a76a16bc2e09bb4";

const hex = h => Uint8Array.from(h.match(/../g).map(x => parseInt(x, 16)));
const b64u = s => { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
const enc = new TextEncoder();

async function verify(pub, sig, msg) {
  let key;
  try { key = await crypto.subtle.importKey("raw", pub, { name: "Ed25519" }, false, ["verify"]); return await crypto.subtle.verify({ name: "Ed25519" }, key, sig, msg); }
  catch (e) {
    key = await crypto.subtle.importKey("raw", pub, { name: "NODE-ED25519", namedCurve: "NODE-ED25519" }, false, ["verify"]);
    return crypto.subtle.verify("NODE-ED25519", key, sig, msg);
  }
}

const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { "content-type": "application/json", "cache-control": "no-store" } });

async function isOwner(req, path, body) {
  const ts = req.headers.get("X-TS"), sig = req.headers.get("X-Sig");
  if (!ts || !sig || Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  try { return await verify(hex(OWNER_PUB), b64u(sig), enc.encode(`${ts}|${req.method}|${path}|${body}`)); } catch { return false; }
}

const idHex = b => [...b].map(x => x.toString(16).padStart(2, "0")).join("").toUpperCase();

// check an admin's report: owner signed the certificate, admin signed the sales
async function checkReport(text) {
  text = text.trim();
  if (!text.startsWith("SWR-") || text.length > 300000) return null;
  try {
    const r = JSON.parse(new TextDecoder().decode(b64u(text.slice(4))));
    const cert = b64u(r.c), body = b64u(r.e), sig = b64u(r.s);
    if (cert.length !== 100) return null;
    const msg = new Uint8Array([...enc.encode("swd1"), ...cert.slice(0, 4), ...cert.slice(4, 36)]);
    if (!(await verify(hex(OWNER_PUB), cert.slice(36), msg))) return null;
    if (!(await verify(cert.slice(4, 36), sig, body))) return null;
    return { id: idHex(cert.slice(0, 4)), sales: JSON.parse(new TextDecoder().decode(body)) };
  } catch { return null; }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), path = url.pathname;
    const kv = env.SW;
    const get = async (k, d) => JSON.parse((await kv.get(k)) || JSON.stringify(d));

    if (path === "/" ) return new Response(PANEL, { headers: { "content-type": "text/html; charset=utf-8" } });

    if (path === "/api/blocked" && req.method === "GET") return json({ ids: await get("blocked", []) });

    if (path === "/api/report" && req.method === "POST") {
      const text = (await req.text()).trim();
      const r = await checkReport(text);
      if (!r) return json({ error: "bad" }, 400);
      if ((await get("blocked", [])).includes(r.id)) return json({ error: "blocked" }, 403);
      await kv.put("rep:" + r.id, JSON.stringify({ at: new Date().toISOString(), sales: r.sales }));
      await kv.put("raw:" + r.id, text);
      return json({ ok: true });
    }

    if (path.startsWith("/api/owner/")) {
      const body = req.method === "GET" ? "" : await req.text();
      if (!(await isOwner(req, path, body))) return json({ error: "denied" }, 401);

      if (path === "/api/owner/admins" && req.method === "POST") { await kv.put("admins", body); return json({ ok: true }); }
      if (path === "/api/owner/admins") {
        const admins = await get("admins", []), blocked = await get("blocked", []), out = [];
        for (const a of admins) {
          const rep = await get("rep:" + a.id, null);
          out.push({ ...a, blocked: blocked.includes(a.id), sales: rep ? rep.sales : [], at: rep ? rep.at : null });
        }
        return json(out);
      }
      if (path === "/api/owner/block" && req.method === "POST") {
        const { id, blocked } = JSON.parse(body);
        let l = await get("blocked", []);
        l = l.filter(x => x !== id);
        if (blocked) l.push(id);
        await kv.put("blocked", JSON.stringify(l));
        return json({ ok: true });
      }
      if (path === "/api/owner/reports") {
        const out = [];
        const list = await kv.list({ prefix: "raw:" });
        for (const k of list.keys) { const v = await kv.get(k.name); if (v) out.push(v); }
        return json(out);
      }
    }
    return json({ error: "not found" }, 404);
  },
};

const PANEL = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Switchly control</title><style>
*{box-sizing:border-box}body{margin:0;font:15px system-ui,sans-serif;background:#12060a;color:#f3e7ea;min-height:100vh}
.w{max-width:760px;margin:0 auto;padding:28px 18px}h1{margin:0 0 4px;font-size:26px}p.s{color:#b58a93;margin:0 0 20px}
input,button,textarea{font:inherit;border-radius:12px;border:1px solid #5a2430;background:#1d0b10;color:inherit;padding:11px 14px}
input{width:100%}button{cursor:pointer;background:#e0334f;border-color:#e0334f;font-weight:700}button.g{background:#1d0b10;border-color:#5a2430;font-weight:500}
.card{background:#1d0b10;border:1px solid #4a1d28;border-radius:16px;padding:16px;margin:12px 0}
.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.row .grow{flex:1}.n{font-size:30px;font-weight:800;color:#ff5c78}
.tag{font-size:12px;padding:3px 9px;border-radius:99px;background:#3a1119;color:#ff8da0}.tag.ok{background:#12301f;color:#7be0a3}
table{width:100%;border-collapse:collapse;margin-top:10px;font-size:13px}td,th{padding:6px 8px;border-bottom:1px solid #3a1620;text-align:left}th{color:#b58a93;font-weight:600}
#msg{color:#ff8da0;min-height:20px;margin:8px 0}</style></head><body><div class="w">
<h1>👑 Switchly control</h1><p class="s">Paste your owner key. It stays in this page and is only used to sign requests.</p>
<div id="login" class="card"><input id="k" type="password" placeholder="SWA-XXXX-XXXX-…" autocomplete="off"><div style="height:10px"></div><button id="go">Open panel</button></div>
<div id="msg"></div><div id="list"></div></div>
<script>
const A="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function seedOf(k){k=k.toUpperCase().replace(/[^A-Z2-7]/g,"").replace(/^SWA/,"");let bits=0,v=0,out=[];for(const c of k){v=(v<<5)|A.indexOf(c);bits+=5;if(bits>=8){out.push((v>>(bits-8))&255);bits-=8;}}return new Uint8Array(out.slice(0,32));}
let key=null;
async function call(method,path,body=""){const ts=String(Math.floor(Date.now()/1000));
 const sig=new Uint8Array(await crypto.subtle.sign({name:"Ed25519"},key,new TextEncoder().encode(ts+"|"+method+"|"+path+"|"+body)));
 const s=btoa(String.fromCharCode(...sig)).replace(/\\+/g,"-").replace(/\\//g,"_").replace(/=+$/,"");
 const r=await fetch(path,{method,headers:{"X-TS":ts,"X-Sig":s,"Content-Type":"application/json"},body:method==="GET"?undefined:body});
 if(!r.ok)throw new Error(r.status===401?"Wrong key":"Error "+r.status);return r.json();}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
async function load(){try{const l=await call("GET","/api/owner/admins");render(l);}catch(e){document.getElementById("msg").textContent=e.message;}}
function render(l){const el=document.getElementById("list");
 if(!l.length){el.innerHTML='<div class="card">No admins yet. Open the app as owner, create an admin, then press Sync in the Admins tab.</div>';return;}
 el.innerHTML=l.map(a=>'<div class="card"><div class="row"><div class="grow"><b>'+esc(a.name)+'</b> <span class="tag'+(a.blocked?'':' ok')+'">'+(a.blocked?'BLOCKED':'ACTIVE')+'</span><div style="color:#b58a93;font-size:12px">ID '+esc(a.id)+'</div></div>'+
 '<div style="text-align:right"><div class="n">'+a.sales.length+'</div><div style="font-size:12px;color:#b58a93">keys sold</div></div>'+
 '<button class="'+(a.blocked?'g':'')+'" data-id="'+esc(a.id)+'" data-b="'+(a.blocked?0:1)+'">'+(a.blocked?'Unblock':'Block admin')+'</button></div>'+
 (a.sales.length?'<table><tr><th>Date</th><th>Machine code</th></tr>'+a.sales.slice().reverse().map(s=>'<tr><td>'+esc(s.time||s.Time||"")+'</td><td>'+esc(s.machine||s.Machine||"")+'</td></tr>').join("")+'</table>':'')+'</div>').join("");
 el.querySelectorAll("button[data-id]").forEach(b=>b.onclick=async()=>{b.disabled=true;try{await call("POST","/api/owner/block",JSON.stringify({id:b.dataset.id,blocked:b.dataset.b==="1"}));}catch(e){document.getElementById("msg").textContent=e.message;}load();});}
document.getElementById("go").onclick=async()=>{const seed=seedOf(document.getElementById("k").value);
 if(seed.length!==32){document.getElementById("msg").textContent="That is not a valid owner key.";return;}
 const pk=new Uint8Array([0x30,0x2e,0x02,0x01,0x00,0x30,0x05,0x06,0x03,0x2b,0x65,0x70,0x04,0x22,0x04,0x20,...seed]);
 try{key=await crypto.subtle.importKey("pkcs8",pk,{name:"Ed25519"},false,["sign"]);}catch(e){document.getElementById("msg").textContent="This browser can't sign with Ed25519. Use a recent Chrome, Edge, Firefox or Safari.";return;}
 document.getElementById("login").style.display="none";document.getElementById("k").value="";load();};
</script></body></html>`;
