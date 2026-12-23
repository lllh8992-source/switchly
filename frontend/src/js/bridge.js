// Bridge between the UI and the Go backend.
//
// Inside the real app, Wails 3 injects its runtime and Go services are called
// by name:  Call.ByName("<package path>.<Service>.<Method>", args...)
// In a plain browser (design preview) we fall back to a demo backend.
import { Call } from "@wailsio/runtime";
import { THEMES } from "./themes.js";

const SERVICE = "switchly/internal/app.Service";
const inWails =
  typeof window !== "undefined" &&
  (window._wails !== undefined ||
    location.hostname === "wails.localhost" ||
    location.protocol === "wails:");

function real() {
  const call = (m, ...a) => Call.ByName(`${SERVICE}.${m}`, ...a);
  return {
    ListPlatforms: () => call("ListPlatforms"),
    SetPlatformEnabled: (p, on) => call("SetPlatformEnabled", p, on),
    ListAccounts: (p) => call("ListAccounts", p),
    SaveCurrent: (p, n) => call("SaveCurrent", p, n),
    BeginAdd: (p) => call("BeginAdd", p),
    Switch: (p, id) => call("Switch", p, id),
    AppVersion: () => call("AppVersion"),
    CheckUpdate: () => call("CheckUpdate"),
    JustUpdated: () => call("JustUpdated"),
    StartDownload: () => call("StartDownload"),
    DownloadStatus: () => call("DownloadStatus"),
    ApplyUpdate: () => call("ApplyUpdate"),
    Delete: (p, id) => call("Delete", p, id),
    LicenseStatus: () => call("LicenseStatus"),
    Activate: (k) => call("Activate", k),
    Deactivate: () => call("Deactivate"),
    AdminGenerate: (m) => call("AdminGenerate", m),
    AdminHistory: () => call("AdminHistory"),
    AdminExportReport: () => call("AdminExportReport"),
    OwnerCreateAdmin: (n) => call("OwnerCreateAdmin", n),
    OwnerAdmins: () => call("OwnerAdmins"),
    OwnerRemoveAdmin: (id) => call("OwnerRemoveAdmin", id),
    ServerOn: () => call("ServerOn"),
    OwnerBlocked: () => call("OwnerBlocked"),
    OwnerBlock: (id, b) => call("OwnerBlock", id, b),
    OwnerSync: () => call("OwnerSync"),
    OwnerImportReport: (t) => call("OwnerImportReport", t),
    Rename: (p, id, n) => call("Rename", p, id, n),
  };
}

function demo() {
  const KEY = "switchly-demo";
  const DB = JSON.parse(localStorage.getItem(KEY) || "null") || {
    "Steam": [{ id: "1", name: "Main" }, { id: "2", name: "Alt Account" }, { id: "3", name: "Smurf" }],
    "Riot Games": [{ id: "1", name: "Valorant Main" }, { id: "2", name: "League Alt" }],
    "WhatsApp (Microsoft Store)": [{ id: "1", name: "Personal" }, { id: "2", name: "Work" }],
    "Discord": [{ id: "1", name: "Gaming" }],
  };
  const cur = {};
  const shown = new Set(["Steam", "Riot Games", "WhatsApp (Microsoft Store)", "Epic Games", "Roblox", "EA Desktop"]);
  const save = () => localStorage.setItem(KEY, JSON.stringify(DB));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  return {
    async ListPlatforms() { return Object.keys(THEMES).map((n) => ({ name: n, installed: true, enabled: shown.has(n) })); },
    async SetPlatformEnabled(p, on) { on ? shown.add(p) : shown.delete(p); return ""; },
    async ListAccounts(p) { return (DB[p] || []).map((a) => ({ ...a, current: cur[p] === a.id })); },
    async SaveCurrent(p, name) { await wait(350); (DB[p] = DB[p] || []).push({ id: String(Date.now()), name }); save(); return ""; },
    async BeginAdd(p) { await wait(500); return ""; },
    async AppVersion() { return "1.0.0"; },
    async CheckUpdate() { await wait(600); return { current: "1.0.0", latest: "1.0.1", available: true }; },
    async JustUpdated() { return ""; },
    async StartDownload() { window.__dl = 0; return ""; },
    async DownloadStatus() { window.__dl = (window.__dl || 0) + 6e6; const t = 30e6; return { downloaded: Math.min(window.__dl, t), total: t, finished: window.__dl >= t }; },
    async ApplyUpdate() { await wait(800); return ""; },
    async Switch(p, id) { await wait(1100); cur[p] = id; return ""; },
    async Delete(p, id) { DB[p] = (DB[p] || []).filter((a) => a.id !== id); save(); return ""; },
    // demo licensing: type DEMO-PRO or DEMO-ADMIN in the activation box
    async LicenseStatus() {
      const tier = localStorage.getItem("demo-tier") || "free";
      const used = Object.values(DB).reduce((n, l) => n + l.length, 0);
      return { tier, name: tier === "admin" ? "Ahmed" : "", machine: "A1B2-C3D4-E5F6-0718", limit: tier === "free" ? 5 : 0, used };
    },
    async Activate(k) {
      k = String(k).trim().toUpperCase();
      if (k === "DEMO-PRO") { localStorage.setItem("demo-tier", "pro"); return ""; }
      if (k === "DEMO-ADMIN") { localStorage.setItem("demo-tier", "admin"); return ""; }
      if (k === "DEMO-OWNER") { localStorage.setItem("demo-tier", "owner"); return ""; }
      return "badkey||";
    },
    async Deactivate() { localStorage.removeItem("demo-tier"); return ""; },
    async AdminGenerate(m) {
      if (!/^[0-9A-Fa-f]{4}(-?[0-9A-Fa-f]{4}){3}$/.test(String(m).trim())) return { key: "", error: "badmachine||" };
      const key = "SW-" + Array.from({ length: 16 }, () => Math.random().toString(36).slice(2, 10).toUpperCase().padEnd(8, "7")).join("-");
      const h = JSON.parse(localStorage.getItem("demo-issued") || "[]");
      h.unshift({ machine: m, key, date: new Date().toISOString().slice(0, 16).replace("T", " ") });
      localStorage.setItem("demo-issued", JSON.stringify(h));
      return { key, error: "" };
    },
    async AdminHistory() { return JSON.parse(localStorage.getItem("demo-issued") || "[]"); },
    async AdminExportReport() { return "SWR-DEMO" + btoa(localStorage.getItem("demo-issued") || "[]").slice(0, 60); },
    async OwnerCreateAdmin(n) {
      if (!String(n).trim()) return { key: "", error: "badname||" };
      const l = JSON.parse(localStorage.getItem("demo-admins") || "[]");
      const key = "SWD-" + Array.from({ length: 14 }, () => Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "2")).join("-");
      const now = new Date().toISOString().slice(0, 19).replace("T", " ");
      l.push({ id: Math.random().toString(16).slice(2, 10).toUpperCase(), name: n, created: now, key,
        sales: [{ machine: "A1B2-C3D4-E5F6-0718", key: "x", date: now }, { machine: "9F8E-7D6C-5B4A-3210", key: "y", date: "2026-12-22 18:02:44" }] });
      localStorage.setItem("demo-admins", JSON.stringify(l)); return { key, error: "" };
    },
    async ServerOn() { return true; },
    async OwnerBlocked() { return JSON.parse(localStorage.getItem("demo-blocked") || "[]"); },
    async OwnerBlock(id, on) { let l = JSON.parse(localStorage.getItem("demo-blocked") || "[]").filter((x) => x !== id); if (on) l.push(id); localStorage.setItem("demo-blocked", JSON.stringify(l)); return ""; },
    async OwnerSync() { return ""; },
    async OwnerAdmins() { return JSON.parse(localStorage.getItem("demo-admins") || "[]"); },
    async OwnerRemoveAdmin(id) { localStorage.setItem("demo-admins", JSON.stringify(JSON.parse(localStorage.getItem("demo-admins") || "[]").filter((a) => a.id !== id))); return ""; },
    async OwnerImportReport() { return { admin: "", added: 0, error: "badreport||" }; },
    async Rename(p, id, n) { const a = (DB[p] || []).find((x) => x.id === id); if (!n.trim()) return "noname||"; if (a) { a.name = n; save(); } return ""; },
  };
}

export const API = inWails ? real() : demo();
