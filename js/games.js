// Games sheet: target-list templates. Built-in Elden Ring plus custom games.
import { st, S, makeSheet, onOpen, onRender, ask, addSave, saveGames, closeSheets, $, esc } from "./core.js";
import { allGames, fresh, parseTargets, targetsToText, prof, uid } from "./model.js";

let root, editId = null, isOpen = false;

function render() {
  if (!isOpen) return;
  $("gm-list").innerHTML = allGames(st.games).map(g => {
    const def = st.games.defaultId === g.id, n = g.targets.length;
    const counts = ["Main", "Optional", "Mob"].map(t => [t, g.targets.filter(x => x.tier === t).length]).filter(x => x[1]).map(x => x[1] + " " + x[0].toLowerCase()).join(" · ");
    return `<div class="gm-row"><div class="gm-nm"><div>${esc(g.name)} ${def ? '<span class="gm-badge">Default</span>' : ""}${g.builtin ? ' <span class="mute">built-in</span>' : ""}</div><div class="mute">${n} targets${counts ? " · " + esc(counts) : ""}</div></div>
      <div class="gm-btns">
        <button data-act="start" data-id="${esc(g.id)}">Start run</button>
        ${def ? "" : `<button data-act="def" data-id="${esc(g.id)}">Make default</button>`}
        <button data-act="edit" data-id="${esc(g.id)}">${g.builtin ? "Copy" : "Edit"}</button>
        ${g.builtin ? "" : `<button data-act="del" data-id="${esc(g.id)}" aria-label="Delete ${esc(g.name)}">✕</button>`}
      </div></div>`;
  }).join("");
}

function form(g, copy) {
  editId = g && !copy ? g.id : null;
  $("gm-name").value = g ? (copy ? g.name + " (copy)" : g.name) : "";
  $("gm-text").value = g ? targetsToText(g.targets) : "";
  $("gm-ftitle").textContent = editId ? "Edit game" : "New game";
  $("gm-msg").textContent = "";
  $("gm-form").open = true;
  $("gm-name").focus();
}

async function onClick(e) {
  const b = e.target.closest("[data-act]"); if (!b) return;
  const a = b.dataset.act, g = allGames(st.games).find(x => x.id === b.dataset.id);
  if (a === "start" && g) {
    const p = S() ? prof(S()) : "Player 1", n = Object.values(st.saves).filter(s => prof(s) === p && s.game === g.id).length + 1;
    addSave(fresh(`${g.name} run ${n}`, st.games, g.id, p));
    closeSheets();
  } else if (a === "def" && g) { st.games.defaultId = g.id; saveGames(); render(); }
  else if (a === "edit" && g) form(g, g.builtin);
  else if (a === "del" && g) {
    if (!(await ask(`Delete the game "${g.name}"? Runs already started keep their targets.`, "Delete"))) return;
    st.games.list = st.games.list.filter(x => x.id !== g.id);
    if (st.games.defaultId === g.id) st.games.defaultId = "elden-ring";
    if (editId === g.id) form(null);
    saveGames(); render();
  } else if (a === "new") form(null);
  else if (a === "save") {
    const name = $("gm-name").value.trim(), targets = parseTargets($("gm-text").value);
    if (!name) { $("gm-msg").textContent = "Enter a game name."; return; }
    if (!targets.length) { $("gm-msg").textContent = "Add at least one target, one per line."; return; }
    const old = editId && st.games.list.find(x => x.id === editId);
    // Keep hand-set values for targets that didn't change; new or changed ones get generated values.
    const prev = new Map((old?.targets || []).map(t => [t.name + "|" + t.tier + "|" + t.diff, t.base]));
    const keep = targets.every(t => prev.get(t.name + "|" + t.tier + "|" + t.diff) != null);
    const ts = targets.map(t => keep ? { ...t, base: prev.get(t.name + "|" + t.tier + "|" + t.diff) } : t);
    if (old) { old.name = name; old.targets = ts; }
    else { const id = uid(); st.games.list.push({ id, name, targets: ts }); editId = id; }
    saveGames(); render();
    $("gm-msg").textContent = `Saved "${name}" with ${ts.length} targets. Bounties are generated from type and difficulty when a run starts.`;
  }
}

export function init() {
  root = makeSheet("games", "Games", `
    <p class="mute" style="margin-top:0">A game is a target list you can start runs from. New saves use the default game.</p>
    <div id="gm-list"></div>
    <button class="gold" data-act="new" style="width:100%;margin-top:12px">New game</button>
    <details id="gm-form" style="margin-top:12px"><summary id="gm-ftitle">New game</summary><div class="in">
      <label>Game name<input id="gm-name" placeholder="Hollow Knight"></label>
      <label style="margin-top:10px">Targets, one per line: Name | main, optional or mob | difficulty 1-5
        <textarea id="gm-text" rows="8" placeholder="Hornet | main | 2&#10;Nightmare King Grimm | optional | 5&#10;Vengefly King | mob | 1"></textarea></label>
      <button class="gold" data-act="save" style="width:100%;margin-top:8px">Save game</button>
      <p class="mute" id="gm-msg" role="status"></p>
    </div></details>`);
  const css = document.createElement("style");
  css.textContent = `#sheet-games .gm-row{padding:10px 0;border-top:1px solid var(--line)}
#sheet-games .gm-nm>div:first-child{font-weight:700}
#sheet-games .gm-badge{font-size:12px;background:var(--gold);color:var(--goldInk);border-radius:6px;padding:1px 6px;font-weight:700}
#sheet-games .gm-btns{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}#sheet-games .gm-btns button{min-height:44px}
#sheet-games textarea{font-family:ui-monospace,Menlo,monospace;font-size:16px}`;
  document.head.appendChild(css);
  root.addEventListener("click", onClick);
  onOpen("games", () => { isOpen = true; render(); });
  new MutationObserver(() => { isOpen = root.classList.contains("on"); }).observe(root, { attributes: true, attributeFilter: ["class"] });
  onRender(render);
}
