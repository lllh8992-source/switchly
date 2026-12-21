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
  };
}

export const API = inWails ? real() : demo();
