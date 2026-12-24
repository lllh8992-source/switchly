// Switchly control server: a tiny Cloudflare Worker.
// - lets the OWNER block / unblock an admin instantly (from the web panel or the app)
// - receives the admins' signed sales reports live
// Secrets: none. The owner key never leaves your browser/app; requests are signed with it.

import PANEL from "./panel.html";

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
      let body = req.method === "GET" ? "" : await req.text();
      if (!(await isOwner(req, path, body))) return json({ error: "denied" }, 401);

      if (path === "/api/owner/admins" && req.method === "POST") {
        // the app's list is the truth: drop reports of admins that no longer exist
        const removed = await get("removed", []);
        const list = JSON.parse(body).filter(a => !removed.includes(a.id));
        body = JSON.stringify(list);
        const keep = new Set(list.map(a => a.id));
        for (const pre of ["rep:", "raw:"]) {
          const l = await kv.list({ prefix: pre });
          for (const k of l.keys) if (!keep.has(k.name.slice(pre.length))) await kv.delete(k.name);
        }
        await kv.put("admins", body);
        return json({ ok: true });
      }
      if (path === "/api/owner/admins") {
        const admins = await get("admins", []), blocked = await get("blocked", []), out = [];
        for (const a of admins) {
          const rep = await get("rep:" + a.id, null);
          out.push({ ...a, blocked: blocked.includes(a.id), sales: rep ? rep.sales : [], at: rep ? rep.at : null });
        }
        return json(out);
      }
      if (path === "/api/owner/removed") return json(await get("removed", []));
      if (path === "/api/owner/remove" && req.method === "POST") {
        const { id } = JSON.parse(body);
        const rm = await get("removed", []), bl = await get("blocked", []), ad = await get("admins", []);
        if (!rm.includes(id)) rm.push(id);
        if (!bl.includes(id)) bl.push(id);
        await kv.put("removed", JSON.stringify(rm));
        await kv.put("blocked", JSON.stringify(bl));
        await kv.put("admins", JSON.stringify(ad.filter(a => a.id !== id)));
        await kv.delete("rep:" + id); await kv.delete("raw:" + id);
        return json({ ok: true });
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
