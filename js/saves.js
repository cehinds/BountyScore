// Profiles and saves sheet, plus backup export/import.
import { st, S, makeSheet, onOpen, onRender, ask, addSave, setCurrent, deleteSave, save, emit, profiles, exportJSON, importJSON, $, esc, money } from "./core.js";
import { fresh, calc, allGames, prof, uid } from "./model.js";

let root, view = null, isOpen = false;

function render() {
  if (!isOpen || !S()) return;
  const ps = profiles(); if (!ps.includes(view)) view = prof(S());
  $("sv-profs").innerHTML = ps.map((p, i) => `<button data-act="prof" data-i="${i}" aria-pressed="${p === view}">${esc(p)}</button>`).join("");
  const rn = $("sv-rename"); if (rn !== document.activeElement) rn.value = view;
  $("sv-h").textContent = view + "'s saves";
  const list = Object.values(st.saves).filter(s => prof(s) === view).sort((a, b) => b.updated - a.updated);
  $("sv-list").innerHTML = list.map(s => {
    const r = calc(s);
    return `<div class="sv-row${s.id === st.cur ? " cur" : ""}">
      <div class="sv-nm"><div>${esc(s.name)}</div><div class="mute">${esc(s.gameName || "Elden Ring")} · ${esc(money(r.earned))} · ${r.done}/${s.bosses.length}</div></div>
      ${s.id === st.cur ? '<span class="mute">Playing</span>' : `<button data-act="open" data-id="${esc(s.id)}">Open</button>`}
      <button data-act="copy" data-id="${esc(s.id)}" aria-label="Copy ${esc(s.name)}">Copy</button>
      <button data-act="del" data-id="${esc(s.id)}" aria-label="Delete ${esc(s.name)}">✕</button></div>`;
  }).join("") || '<p class="mute">No saves yet.</p>';
  const sel = $("sv-game"), keep = sel.value;
  sel.innerHTML = allGames(st.games).map(g => `<option value="${esc(g.id)}"${(keep || st.games.defaultId) === g.id ? " selected" : ""}>${esc(g.name)}</option>`).join("");
}

function msg(t) { $("sv-msg").textContent = t; }

async function onClick(e) {
  const b = e.target.closest("[data-act]"); if (!b) return;
  const a = b.dataset.act, id = b.dataset.id;
  if (a === "prof") { view = profiles()[+b.dataset.i]; render(); }
  else if (a === "addprof") {
    const p = $("sv-newprof").value.trim(); if (!p) return;
    $("sv-newprof").value = "";
    view = p;
    if (!profiles().includes(p)) addSave(fresh("Run 1", st.games, st.games.defaultId, p));
    render();
  } else if (a === "open") { setCurrent(id); render(); }
  else if (a === "copy") {
    const s = JSON.parse(JSON.stringify(st.saves[id]));
    s.id = uid(); s.name += " copy"; s.updated = Date.now();
    addSave(s, false); render();
  } else if (a === "del") {
    const s = st.saves[id];
    if (await ask(`Delete the save "${s.name}"? This can't be undone.`, "Delete")) { deleteSave(id); render(); }
  } else if (a === "new") {
    const gid = $("sv-game").value, n = Object.values(st.saves).filter(s => prof(s) === view).length + 1;
    addSave(fresh($("sv-newname").value.trim() || "Run " + n, st.games, gid, view));
    $("sv-newname").value = ""; render();
  } else if (a === "export") {
    const blob = new Blob([exportJSON()], { type: "application/json" }), url = URL.createObjectURL(blob), d = new Date(), p = x => String(x).padStart(2, "0");
    const link = document.createElement("a"); link.href = url;
    link.download = `bounty-board-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    msg("Backup file downloaded.");
  } else if (a === "copyjson") {
    const txt = exportJSON();
    try { await navigator.clipboard.writeText(txt); msg("Backup copied. Paste it somewhere safe."); }
    catch (_) { const ta = $("sv-paste"); ta.value = txt; ta.select(); msg("Copy the selected text in the box below."); }
  } else if (a === "importpaste") doImport($("sv-paste").value);
}

async function doImport(text) {
  if (!text || !text.trim()) { msg("Paste a backup or choose a file first."); return; }
  if (!(await ask("Merge this backup into your saves? Saves with the same id are replaced.", "Import"))) return;
  try {
    const n = importJSON(text);
    msg(`Imported ${n} save${n === 1 ? "" : "s"}.`);
    $("sv-paste").value = "";
    render();
  } catch (err) {
    msg("That isn't a valid backup. " + (err.message || ""));
  }
}

export function init() {
  root = makeSheet("saves", "Profiles and saves", `
    <div class="chips" id="sv-profs" role="group" aria-label="Profiles"></div>
    <div class="row" style="margin-top:8px"><input id="sv-newprof" placeholder="New profile (player name)" aria-label="New profile name"><button class="gold" data-act="addprof">Add</button></div>
    <label style="margin-top:12px">Rename this profile<input id="sv-rename" aria-label="Profile name"></label>
    <h3 id="sv-h" style="margin:16px 0 4px;font-size:16px">Saves</h3>
    <div id="sv-list"></div>
    <div class="sv-new"><input id="sv-newname" placeholder="New save name" aria-label="New save name"><select id="sv-game" aria-label="Game for new save"></select><button class="gold" data-act="new">Start</button></div>
    <details style="margin-top:16px"><summary>Backup</summary><div class="in">
      <p class="mute" style="margin-top:0">Saves live only in this browser. Export a backup now and then, and before clearing browser data.</p>
      <div class="row"><button data-act="export" style="flex:1">Export file</button><button data-act="copyjson" style="flex:1">Copy backup</button></div>
      <label style="margin-top:10px">Import a backup file<input id="sv-file" type="file" accept="application/json,.json"></label>
      <label style="margin-top:10px">Or paste backup text<textarea id="sv-paste" rows="3" aria-label="Backup text"></textarea></label>
      <button data-act="importpaste" style="width:100%;margin-top:6px">Import pasted text</button>
    </div></details>
    <p class="mute" id="sv-msg" role="status"></p>`);
  const css = document.createElement("style");
  css.textContent = `#sheet-saves .sv-row{display:flex;gap:6px;align-items:center;padding:10px 0;border-top:1px solid var(--line)}
#sheet-saves .sv-nm{flex:1;min-width:0}#sheet-saves .sv-row.cur .sv-nm>div:first-child{color:var(--gold);font-weight:700}
#sheet-saves .sv-new{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto;gap:6px;margin-top:10px}`;
  document.head.appendChild(css);
  root.addEventListener("click", onClick);
  root.addEventListener("change", e => {
    if (e.target.id === "sv-file") { const f = e.target.files[0]; if (!f) return; f.text().then(doImport); e.target.value = ""; }
    if (e.target.id === "sv-rename") {
      const nw = e.target.value.trim(); if (!nw || nw === view) return;
      if (profiles().includes(nw)) { msg("A profile with that name exists."); e.target.value = view; return; }
      for (const s of Object.values(st.saves)) if (prof(s) === view) { s.profile = nw; s.updated = Date.now(); }
      view = nw; save(); emit(); render();
    }
  });
  onOpen("saves", () => { isOpen = true; view = S() ? prof(S()) : null; render(); });
  new MutationObserver(() => { isOpen = root.classList.contains("on"); }).observe(root, { attributes: true, attributeFilter: ["class"] });
  onRender(render);
}
