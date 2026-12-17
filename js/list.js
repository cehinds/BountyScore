// Bounty list sheet: Table | Journey | Bingo views.
import { S, change, onRender, onOpen, makeSheet, esc, money, fmtWhen } from "./core.js";
import { calc, bingo, TIERS } from "./model.js";

let root;
const CSS = `
#sheet-bounty .seg{margin:0 0 10px}
#sheet-bounty tr.grp td{height:36px;font-weight:700;font-size:13px;background:var(--bg)}
#sheet-bounty tr.grp span{color:var(--mute);font-weight:500}
#sheet-bounty tr.done .bn{color:var(--mute);text-decoration:line-through}
#sheet-bounty .bn{overflow-wrap:anywhere;line-height:1.2}
#sheet-bounty .when{font-size:12px;color:var(--mute)}
#sheet-bounty tfoot td{font-weight:700}
#sheet-bounty .jr{position:relative;margin-left:10px;padding-left:18px;border-left:2px solid var(--line)}
#sheet-bounty .jn{position:relative;display:flex;align-items:center;gap:8px;padding:6px 0}
#sheet-bounty .jn .dot{position:absolute;left:-26px;top:50%;margin-top:-7px;width:14px;height:14px;border-radius:50%;background:var(--card);border:2px solid var(--line)}
#sheet-bounty .jn.done .dot{background:var(--gold);border-color:var(--gold)}
#sheet-bounty .jbtn{flex:1;display:flex;flex-direction:column;align-items:flex-start;text-align:left;background:transparent;border:1px solid var(--line);padding:8px 12px;min-height:52px}
#sheet-bounty .jn.done .jbtn{border-color:var(--gold)}
#sheet-bounty .jbtn b{font-size:15px}
#sheet-bounty .jbtn span{font-size:12px;color:var(--mute);font-weight:500}
#sheet-bounty .jbtn .amt{color:var(--gold);font-weight:700}
#sheet-bounty .pill{min-height:44px;border-radius:22px;font-size:13px;background:transparent;border:1px solid var(--line);padding:0 12px}
#sheet-bounty .pill[aria-pressed=true]{background:var(--ember);border-color:var(--ember);color:#fff}
#sheet-bounty .bgh{font-size:14px;margin:0 0 8px}
#sheet-bounty .bgh b{color:var(--gold)}
#sheet-bounty .bgg{display:grid;gap:4px}
#sheet-bounty .bgc{min-height:64px;padding:4px;border-radius:10px;font-size:12px;line-height:1.15;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;background:var(--bg);border:1px solid var(--line);overflow:hidden}
#sheet-bounty .bgc b{font-size:12px;overflow-wrap:anywhere}
#sheet-bounty .bgc span{color:var(--mute);font-weight:500}
#sheet-bounty .bgc[aria-pressed=true]{background:var(--gold);color:var(--goldInk);border-color:var(--gold)}
#sheet-bounty .bgc[aria-pressed=true] span{color:inherit}
#sheet-bounty .bgc.free{color:var(--mute);border-style:dashed;cursor:default}
#sheet-bounty .rules{font-size:13px;color:var(--mute);margin:10px 0 0}
`;

function toggleDone(id) {
  change(s => {
    const x = s.bosses.find(b => b.id === id); if (!x) return;
    x.done = !x.done;
    if (x.done) x.at = Date.now();
    else { x.first = false; delete x.at; }
  });
}
function toggleFirst(id) {
  change(s => {
    const x = s.bosses.find(b => b.id === id); if (!x) return;
    x.first = !x.first;
    if (x.first) { x.done = true; if (!x.at) x.at = Date.now(); }
  });
}

function table(s, r) {
  const order = [...TIERS, ...new Set(s.bosses.map(b => b.tier).filter(t => !TIERS.includes(t)))];
  const body = order.map(t => {
    const L = s.bosses.filter(b => (b.tier || "Main") === t); if (!L.length) return "";
    const d = L.filter(b => b.done).length;
    return `<tr class="grp"><td colspan="4">${esc(t)} <span>${d}/${L.length}</span></td></tr>` + L.map(b => `<tr class="${b.done ? "done" : ""}">
      <td><div class="bn">${esc(b.name)}</div>${b.done && b.at ? `<div class="when">${esc(fmtWhen(b.at))}</div>` : ""}</td>
      <td class="num">${esc(money(b.bounty))}</td>
      <td class="ck"><button class="box" data-done="${esc(b.id)}" aria-pressed="${!!b.done}" aria-label="Felled ${esc(b.name)}">${b.done ? "✓" : ""}</button></td>
      <td class="ck"><button class="box ft" data-first="${esc(b.id)}" aria-pressed="${!!b.first}" aria-label="First try ${esc(b.name)}">${b.first ? "✓" : ""}</button></td>
    </tr>`).join("");
  }).join("") || '<tr><td colspan="4" class="mute">No targets yet. Add some in Settings.</td></tr>';
  const all = s.bosses.reduce((a, b) => a + b.bounty, 0);
  return `<table><thead><tr><th>Boss</th><th class="num">Bounty</th><th class="ck">Felled</th><th class="ck">1st try</th></tr></thead><tbody>${body}</tbody>
  <tfoot><tr><td>Total · ${r.done}/${s.bosses.length}</td><td class="num">${esc(money(r.boss))}</td><td colspan="2" class="num mute">of ${esc(money(all))}</td></tr></tfoot></table>`;
}

function journey(s) {
  if (!s.bosses.length) return '<p class="mute">No targets yet. Add some in Settings.</p>';
  return `<div class="jr">` + s.bosses.map(b => `<div class="jn${b.done ? " done" : ""}"><span class="dot"></span>
    <button class="jbtn" data-done="${esc(b.id)}" aria-pressed="${!!b.done}" aria-label="${b.done ? "Unmark" : "Mark"} ${esc(b.name)} felled">
      <b>${esc(b.name)} <span class="amt">${esc(money(b.bounty))}</span></b>
      <span>${b.done ? (b.at ? "Felled " + esc(fmtWhen(b.at)) : "Felled") : esc(b.tier || "Main") + " · not yet"}</span></button>
    <button class="pill" data-first="${esc(b.id)}" aria-pressed="${!!b.first}">1st try</button></div>`).join("") + `</div>`;
}

function bingoView(s) {
  const g = bingo(s), B = s.settings.bingo;
  if (!g.on) return '<p class="mute">Bingo is off. Turn it on in Settings.</p>';
  if (!s.bosses.length) return '<p class="mute">No targets yet. Add some in Settings.</p>';
  const cells = [];
  for (let i = 0; i < g.rows * g.cols; i++) {
    const b = s.bosses[i];
    cells.push(b
      ? `<button class="bgc" data-done="${esc(b.id)}" aria-pressed="${!!b.done}" aria-label="${esc(b.name)}"><b>${b.done ? "✓ " : ""}${esc(b.name)}</b><span>${esc(money(b.bounty))}</span></button>`
      : `<div class="bgc free">Free</div>`);
  }
  return `<p class="bgh">Lines <b>${g.lines}/${g.total}</b> · ${esc(money(B.line || 0))} per line · blackout ${esc(money(B.black || 0))}${g.black ? " ✓" : ""} · earned <b>${esc(money(g.amt))}</b></p>
  <div class="bgg" style="grid-template-columns:repeat(${g.cols},minmax(0,1fr))">${cells.join("")}</div>
  <p class="rules">Each full row${B.diag && g.rows === g.cols ? ", column or diagonal" : " or column"} pays the line bonus. Fell every target for the blackout bonus. Empty squares count as free.</p>`;
}

function render() {
  const s = S(); if (!s || !root || !root.classList.contains("on")) return;
  const r = calc(s), on = !!s.settings.bingo?.on;
  let v = s.settings.view || "table";
  if (v === "bingo" && !on) v = "table";
  const tabs = [["table", "Table"], ["journey", "Journey"], ...(on ? [["bingo", "Bingo"]] : [])];
  const y = root.querySelector(".panel").scrollTop;
  root.querySelector("#bountyView").innerHTML =
    `<div class="seg" role="group" aria-label="List view">${tabs.map(([k, l]) => `<button data-view="${k}" aria-pressed="${k === v}">${l}</button>`).join("")}</div>` +
    (v === "journey" ? journey(s) : v === "bingo" ? bingoView(s) : table(s, r));
  root.querySelector(".panel").scrollTop = y;
}

export function init() {
  const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
  root = makeSheet("bounty", "Bounty list", `<div id="bountyView"></div>`);
  root.addEventListener("click", e => {
    const t = e.target.closest("[data-done],[data-first],[data-view]"); if (!t) return;
    if (t.dataset.view) change(s => { s.settings.view = t.dataset.view; }, false);
    else if (t.dataset.first) toggleFirst(t.dataset.first);
    else toggleDone(t.dataset.done);
  });
  onOpen("bounty", () => requestAnimationFrame(render));
  onRender(render);
}
