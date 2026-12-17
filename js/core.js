// Shared app state, local storage, render bus, sheets, confirm dialog, formatters.
import { fresh, prof } from "./model.js";

export const $ = id => document.getElementById(id);
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const money = n => {
  n = Math.round(n * 100) / 100;
  const m = Math.abs(n);
  return (n < 0 ? "−$" : "$") + (Number.isInteger(m) ? m.toLocaleString() : m.toFixed(2));
};
export const fmtWhen = t => new Date(t).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
export const toLocalInput = t => {
  const d = new Date(t), p = n => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes());
};

const KEY = "bountyBoard.v2", OLD = "erBounty.saves.v1";
export const st = { saves: {}, cur: null, games: { list: [], defaultId: "elden-ring" }, undo: [] };
export const S = () => st.saves[st.cur];

function lsGet(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (_) { return false; } }

export let storageOk = true;
export function save() { storageOk = lsSet(KEY, JSON.stringify({ v: 2, saves: st.saves, cur: st.cur, games: st.games })); }

export function load() {
  let d = null;
  try { d = JSON.parse(lsGet(KEY) || "null"); } catch (_) { }
  if (d && d.saves) { st.saves = d.saves; st.cur = d.cur; st.games = d.games || st.games; }
  else { try { const o = JSON.parse(lsGet(OLD) || "null"); if (o && typeof o === "object") st.saves = o; } catch (_) { } }
  if (!st.games.list) st.games.list = [];
  if (!Object.keys(st.saves).length) { const s = fresh("Run 1", st.games); st.saves[s.id] = s; }
  if (!st.saves[st.cur]) st.cur = Object.values(st.saves).sort((a, b) => b.updated - a.updated)[0].id;
  save();
}

const subs = new Set();
export const onRender = f => subs.add(f);
export const emit = () => subs.forEach(f => { try { f(); } catch (e) { console.error(e); } });

export function snapshot() {
  const s = S(); if (!s) return;
  st.undo.push(JSON.stringify(s));
  if (st.undo.length > 60) st.undo.shift();
}
// Every edit to the current save goes through here: undo snapshot, timestamp, save, re-render.
export function change(fn, snap = true) {
  const s = S(); if (!s) return;
  if (snap) snapshot();
  fn(s);
  s.updated = Date.now();
  save();
  emit();
}
export function undo() {
  const j = st.undo.pop(); if (!j) return;
  const s = JSON.parse(j);
  st.saves[s.id] = s;
  st.cur = s.id;
  save();
  emit();
}

export function addSave(s, makeCurrent = true) {
  st.saves[s.id] = s;
  if (makeCurrent) { st.cur = s.id; st.undo = []; }
  save();
  emit();
}
export function setCurrent(id) {
  if (!st.saves[id]) return;
  st.cur = id;
  st.undo = [];
  save();
  emit();
}
export function deleteSave(id) {
  delete st.saves[id];
  if (!Object.keys(st.saves).length) { const f = fresh("Run 1", st.games); st.saves[f.id] = f; }
  if (!st.saves[st.cur]) { st.cur = Object.values(st.saves).sort((a, b) => b.updated - a.updated)[0].id; st.undo = []; }
  save();
  emit();
}
export function saveGames() { save(); emit(); }
export const profiles = () => [...new Set(Object.values(st.saves).map(prof))].sort();

export function exportJSON() {
  return JSON.stringify({ app: "bounty-board", v: 2, exported: new Date().toISOString(), saves: st.saves, games: st.games }, null, 1);
}
export function importJSON(text) {
  const d = JSON.parse(text);
  if (!d || typeof d.saves !== "object") throw new Error("Not a bounty board backup");
  let n = 0;
  for (const [id, s] of Object.entries(d.saves)) if (s && s.bosses && s.settings) { st.saves[id] = s; n++; }
  if (d.games?.list) {
    const have = new Set(st.games.list.map(g => g.id));
    for (const g of d.games.list) if (!have.has(g.id)) st.games.list.push(g);
  }
  if (!st.saves[st.cur]) st.cur = Object.keys(st.saves)[0];
  save();
  emit();
  return n;
}

// Sheets: bottom panels. makeSheet(id, title, html) creates one inside #sheets.
const openHooks = {};
export const onOpen = (id, f) => (openHooks[id] ||= []).push(f);
export function makeSheet(id, title, html) {
  const el = document.createElement("div");
  el.className = "sheet"; el.id = "sheet-" + id; el.setAttribute("aria-hidden", "true");
  el.innerHTML = `<div class="panel" role="dialog" aria-label="${esc(title)}"><div class="phd"><h2>${esc(title)}</h2><button class="close" data-close>Done</button></div>${html}</div>`;
  el.addEventListener("click", e => { if (e.target === el || e.target.closest("[data-close]")) closeSheets(); });
  $("sheets").appendChild(el);
  return el;
}
export function openSheet(id) {
  closeSheets();
  const el = $("sheet-" + id); if (!el) return;
  (openHooks[id] || []).forEach(f => f());
  el.classList.add("on");
  el.setAttribute("aria-hidden", "false");
}
export function closeSheets() {
  document.querySelectorAll(".sheet.on:not(#sheet-ask)").forEach(e => {
    e.classList.remove("on");
    e.setAttribute("aria-hidden", "true");
  });
}

let askRes = null;
function resolveAsk(val) {
  const el = $("sheet-ask");
  if (el) { el.classList.remove("on"); el.setAttribute("aria-hidden", "true"); }
  if (askRes) { const r = askRes; askRes = null; r(val); }
}

export function ask(text, yes = "OK") {
  let el = $("sheet-ask");
  if (!el) {
    el = document.createElement("div"); el.className = "sheet"; el.id = "sheet-ask"; el.setAttribute("aria-hidden", "true");
    el.innerHTML = `<div class="panel" role="alertdialog" aria-labelledby="askText"><p id="askText" style="font-size:17px;margin-top:0"></p><div class="row"><button data-a="0" style="flex:1">Cancel</button><button class="danger" data-a="1" id="askYes" style="flex:1">OK</button></div></div>`;
    el.addEventListener("click", e => {
      if (e.target === el) { resolveAsk(false); return; }
      const b = e.target.closest("[data-a]"); if (!b) return;
      resolveAsk(b.dataset.a === "1");
    });
    document.body.appendChild(el);
  }
  $("askText").textContent = text;
  $("askYes").textContent = yes;
  el.classList.add("on");
  el.setAttribute("aria-hidden", "false");
  return new Promise(r => askRes = r);
}

document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  if (askRes) { resolveAsk(false); return; }
  closeSheets();
});
