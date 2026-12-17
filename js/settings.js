// Settings sheet: edits the current run live, mid-game.
import { st, S, change, makeSheet, onOpen, onRender, ask, saveGames, $, esc, money } from "./core.js";
import { calc, scale, generate, baseForNew, TIERS, uid, num } from "./model.js";

let root, snapped = false, isOpen = false;

const LOCAL_MODS = ["model", "core", "main", "list", "timeline", "summary", "settings", "saves", "games", "app"];
const REPO_ZIP_URL = "https://github.com/cehinds/BountyScore/archive/refs/heads/main.zip";

function toB64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

async function buildStandaloneHtml() {
  const [indexHtml, css, svg, ...mods] = await Promise.all([
    fetch("./index.html").then(r => { if (!r.ok) throw new Error("index.html"); return r.text(); }),
    fetch("./css/app.css").then(r => { if (!r.ok) throw new Error("app.css"); return r.text(); }),
    fetch("./icons/icon.svg").then(r => r.ok ? r.text() : ""),
    ...LOCAL_MODS.map(m => fetch(`./js/${m}.js`).then(r => { if (!r.ok) throw new Error(m + ".js"); return r.text(); })),
  ]);
  const imports = {};
  LOCAL_MODS.forEach((m, i) => {
    const src = mods[i].replace(/(from\s+["'])\.\/([a-z]+)\.js(["'])/g, "$1bounty/$2$3");
    imports["bounty/" + m] = "data:text/javascript;base64," + toB64(src);
  });
  let out = indexHtml
    .replace(/<link rel="manifest"[^>]*>\r?\n?/i, "")
    .replace(/<link rel="apple-touch-icon"[^>]*>\r?\n?/i, "")
    .replace(/<link rel="stylesheet" href="css\/app\.css">/i, () => `<style>\n${css}\n</style>`)
    .replace(
      /<script type="module" src="js\/app\.js"><\/script>/i,
      () => `<script type="importmap">\n${JSON.stringify({ imports })}\n</script>\n<script type="module">import "bounty/app";</script>`
    );
  if (svg) {
    out = out.replace(
      /<link rel="icon" href="icons\/icon\.svg" type="image\/svg\+xml">/i,
      () => `<link rel="icon" href="data:image/svg+xml;base64,${toB64(svg)}" type="image/svg+xml">`
    );
  }
  return out;
}

const PAY = [
  ["bonus", "First-try bonus ($)", 0.5, 1],
  ["enRate", "Enemy rate ($)", 0.01, 0],
  ["enCap", "Enemy cap ($)", 1, 1],
  ["fbRate", "Field boss rate ($)", 0.5, 0],
  ["fbCap", "Field boss cap ($)", 1, 1],
  ["dgRate", "Dungeon rate ($)", 0.5, 0],
  ["dgCap", "Dungeon cap ($)", 1, 1],
  ["deathPen", "Penalty per death ($)", 0.5, 0],
];

function edit(fn) { change(fn, !snapped); snapped = true; }
const numIn = (id, label, step, val) => `<label>${label}<input id="${id}" type="number" inputmode="decimal" min="0" step="${step}" value="${esc(val)}"></label>`;

function targetRow(b) {
  return `<div class="st-t" data-id="${esc(b.id)}">
    <input data-f="name" value="${esc(b.name)}" aria-label="Target name">
    <input data-f="bounty" type="number" inputmode="decimal" min="0" step="1" value="${esc(b.bounty)}" aria-label="Bounty for ${esc(b.name)}">
    <button class="st-del" data-act="del" aria-label="Remove ${esc(b.name)}">✕</button>
    <select data-f="tier" aria-label="Type for ${esc(b.name)}">${TIERS.map(t => `<option${b.tier === t ? " selected" : ""}>${t}</option>`).join("")}</select>
    <select data-f="diff" aria-label="Difficulty for ${esc(b.name)}">${[1, 2, 3, 4, 5].map(d => `<option value="${d}"${(b.diff || 3) == d ? " selected" : ""}>Difficulty ${d}</option>`).join("")}</select>
  </div>`;
}

function build() {
  const s = S(); if (!s) return;
  const c = s.settings, bg = c.bingo || {};
  root.querySelector(".panel-body").innerHTML = `
    <label>Save name<input id="st-name" value="${esc(s.name)}"></label>
    <p class="mute" style="margin:6px 0 0">Game: ${esc(s.gameName || "Elden Ring")}</p>
    <div class="st-box">
      ${numIn("st-budget", "Budget ($)", 1, c.budget)}
      <label class="st-chk"><input id="st-auto" type="checkbox"${c.auto ? " checked" : ""}> Auto-scale bounties and caps to budget</label>
      <p class="mute" id="st-max" style="margin:4px 0 0"></p>
    </div>
    <details><summary>Payouts</summary><div class="in"><div class="grid2">${PAY.map(([k, l, stp]) => numIn("st-" + k, l, stp, c[k] ?? 0)).join("")}</div></div></details>
    <details><summary>Bingo</summary><div class="in">
      <label class="st-chk" style="margin-top:0"><input id="st-bgOn" type="checkbox"${bg.on ? " checked" : ""}> Bingo sheet in the bounty list</label>
      <div class="grid2" style="margin-top:8px">
        ${numIn("st-bgCols", "Columns (2-8)", 1, bg.cols ?? 5)}
        <label class="st-chk" style="margin-top:22px"><input id="st-bgDiag" type="checkbox"${bg.diag ? " checked" : ""}> Diagonals count</label>
        ${numIn("st-bgLine", "Per line ($)", 1, bg.line ?? 0)}
        ${numIn("st-bgBlack", "Blackout bonus ($)", 1, bg.black ?? 0)}
      </div>
      <p class="mute" style="margin:8px 0 0">A line is a full row, column or diagonal of felled targets. Blackout is every target felled.</p>
    </div></details>
    <details><summary id="st-tsum">Targets (${s.bosses.length})</summary><div class="in">
      <div id="st-targets">${s.bosses.map(targetRow).join("")}</div>
      <button class="gold st-wide" data-act="add">Add target</button>
      <button class="st-wide" data-act="gen">Generate bounties from budget</button>
      <div class="row" style="margin-top:8px"><input id="st-gname" placeholder="Game name" aria-label="Name for new game" value="${esc(s.gameName ? s.gameName + " (custom)" : "")}"><button data-act="savegame">Save as game</button></div>
      <p class="mute" id="st-gmsg" style="margin:4px 0 0"></p>
    </div></details>
    <details><summary>Run locally</summary><div class="in">
      <p class="mute" style="margin-top:0">Download a single self-contained HTML file to run offline directly on your computer (just double-click it—no server needed), or download the full project ZIP.</p>
      <button class="gold st-wide" data-act="dl-local" style="margin-top:0">Download standalone HTML</button>
      <a class="btn st-wide" href="${REPO_ZIP_URL}" download="BountyScore-main.zip">Download project ZIP (GitHub)</a>
      <p class="mute" id="st-dlmsg" role="status" style="margin:6px 0 0"></p>
      <p class="mute" style="margin:6px 0 0">With the ZIP: unzip and run <code>python3 -m http.server 8000</code>, then open <code>http://localhost:8000</code>.</p>
    </div></details>
    <button class="danger st-wide" data-act="reset" style="margin-top:18px">Reset progress</button>`;
  refresh();
}

// Update computed text and values of fields the user isn't typing in.
function refresh() {
  const s = S(); if (!s || !isOpen) return;
  const c = s.settings, r = calc(s), bg = c.bingo || {};
  const set = (id, v) => {
    const e = $(id);
    if (e && e !== document.activeElement) {
      if (e.type === "checkbox") e.checked = !!v;
      else e.value = v;
    }
  };
  if ($("st-max")) {
    $("st-max").textContent = "Max possible payout " + money(r.max) +
      (r.spare < 0 ? " · " + money(-r.spare) + " over budget" : " · " + money(r.spare) + " spare");
  }
  set("st-auto", c.auto);
  PAY.forEach(([k]) => set("st-" + k, c[k] ?? 0));
  set("st-bgLine", bg.line ?? 0);
  set("st-bgBlack", bg.black ?? 0);
  root.querySelectorAll(".st-t").forEach(row => {
    const b = s.bosses.find(x => x.id === row.dataset.id);
    if (b) {
      const i = row.querySelector("[data-f=bounty]");
      if (i !== document.activeElement) i.value = b.bounty;
    }
  });
}

function manual(c) { c.auto = false; }

function onInput(e) {
  const t = e.target, id = t.id, s = S(); if (!s) return;
  if (id === "st-name") return edit(s => s.name = t.value.trim() || "Untitled");
  if (id === "st-budget") return edit(s => { s.settings.budget = num(t.value, 0); if (s.settings.auto) scale(s); });
  if (id === "st-auto") return edit(s => { s.settings.auto = t.checked; if (t.checked) scale(s); });
  const k = id.startsWith("st-") ? id.slice(3) : "";
  if (PAY.some(p => p[0] === k)) return edit(s => { s.settings[k] = num(t.value, 0); if (PAY.find(p => p[0] === k)[3]) manual(s.settings); });
  if (k === "bgOn" || k === "bgDiag" || k === "bgCols") {
    return edit(s => {
      const bg = s.settings.bingo ||= { on: false, cols: 5, diag: true, line: 5, black: 20 };
      if (k === "bgOn") bg.on = t.checked;
      else if (k === "bgDiag") bg.diag = t.checked;
      else bg.cols = Math.max(2, Math.min(8, Math.round(num(t.value, 5)) || 5));
      if (s.settings.auto) scale(s);
    });
  }
  if (k === "bgLine" || k === "bgBlack") {
    return edit(s => {
      const bg = s.settings.bingo ||= {};
      bg[k === "bgLine" ? "line" : "black"] = num(t.value, 0);
      manual(s.settings);
    });
  }
  const f = t.dataset.f, row = t.closest(".st-t"); if (!f || !row) return;
  edit(s => {
    const b = s.bosses.find(x => x.id === row.dataset.id); if (!b) return;
    if (f === "name") b.name = t.value.trim() || "Target";
    else if (f === "bounty") { b.bounty = num(t.value, 0); manual(s.settings); }
    else if (f === "tier") b.tier = t.value;
    else if (f === "diff") b.diff = Math.round(num(t.value, 3)) || 3;
  });
}

async function onClick(e) {
  const b = e.target.closest("[data-act]"); if (!b) return;
  const a = b.dataset.act, s = S(); if (!s) return;
  if (a === "del") {
    const row = b.closest(".st-t"), x = s.bosses.find(y => y.id === row.dataset.id); if (!x) return;
    if (!(await ask(`Remove "${x.name}" from this run?`, "Remove"))) return;
    change(s => { s.bosses = s.bosses.filter(y => y.id !== x.id); if (s.settings.auto) scale(s); });
    row.remove(); refresh(); summaryCount();
  } else if (a === "add") {
    let nb;
    change(s => {
      nb = { id: uid(), name: "New target", tier: "Optional", diff: 3, base: baseForNew(s, "Optional", 3), bounty: 10, done: false, first: false };
      s.bosses.push(nb);
      if (s.settings.auto) scale(s);
      else nb.bounty = Math.max(1, Math.round(nb.base * s.settings.budget / 500));
    });
    $("st-targets").insertAdjacentHTML("beforeend", targetRow(nb)); refresh(); summaryCount();
    const inp = $("st-targets").lastElementChild.querySelector("input"); inp.focus(); inp.select();
  } else if (a === "gen") {
    if (!(await ask("Replace every bounty with values generated from type, difficulty and budget?", "Generate"))) return;
    change(s => generate(s)); build();
  } else if (a === "savegame") {
    const nm = $("st-gname").value.trim(); if (!nm) { $("st-gmsg").textContent = "Enter a game name first."; return; }
    const k = s.settings.budget > 0 ? 500 / s.settings.budget : 1;
    st.games.list.push({
      id: uid(), name: nm,
      targets: s.bosses.map(b => ({
        name: b.name, tier: b.tier, diff: b.diff || 3,
        base: s.settings.auto ? (b.base ?? b.bounty * k) : b.bounty * k,
      })),
    });
    saveGames(); $("st-gmsg").textContent = `Saved "${nm}". Pick it in Games or when starting a new save.`;
  } else if (a === "dl-local") {
    const msgEl = $("st-dlmsg");
    if (location.protocol === "file:") {
      if (msgEl) msgEl.textContent = "You are already running the standalone local file.";
      return;
    }
    if (msgEl) msgEl.textContent = "Building standalone HTML…";
    try {
      const html = await buildStandaloneHtml();
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "bounty-board-local.html";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      if (msgEl) msgEl.textContent = "Downloaded bounty-board-local.html — double-click it to run offline.";
    } catch (err) {
      if (msgEl) msgEl.textContent = "Could not build local file (" + (err.message || "error") + "). Use the ZIP link below.";
    }
  } else if (a === "reset") {
    if (!(await ask("Reset all kills, bosses, times and payouts in this run? Settings and targets stay.", "Reset"))) return;
    change(s => {
      s.enemies = 0; s.fieldBosses = 0; s.dungeons = 0; s.deaths = 0; s.paid = 0;
      s.bosses.forEach(x => { x.done = false; x.first = false; delete x.at; });
    });
  }
}
function summaryCount() {
  const sm = $("st-tsum");
  if (sm) sm.textContent = `Targets (${S().bosses.length})`;
}

export function init() {
  root = makeSheet("settings", "Settings", `<div class="panel-body"></div>`);
  const css = document.createElement("style");
  css.textContent = `#sheet-settings .st-box{background:var(--bg);border:1px solid var(--line);border-radius:14px;padding:12px;margin:12px 0}
#sheet-settings .st-chk{display:flex;align-items:center;gap:10px;font-size:15px;color:var(--ink);margin-top:10px;min-height:44px}
#sheet-settings .st-chk input{width:24px;min-height:24px;margin:0}
#sheet-settings .st-t{display:grid;grid-template-columns:minmax(0,1fr) 84px 44px;gap:6px;padding:8px 0;border-top:1px solid var(--line)}
#sheet-settings .st-t select:first-of-type{grid-column:1/2}#sheet-settings .st-t select+select{grid-column:2/4}
#sheet-settings .st-del{padding:0}
#sheet-settings .st-wide{width:100%;margin-top:10px}`;
  document.head.appendChild(css);
  root.addEventListener("input", onInput);
  root.addEventListener("click", onClick);
  onOpen("settings", () => { snapped = false; isOpen = true; build(); });
  new MutationObserver(() => { isOpen = root.classList.contains("on"); }).observe(root, { attributes: true, attributeFilter: ["class"] });
  onRender(refresh);
}
