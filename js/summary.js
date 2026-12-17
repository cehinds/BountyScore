// Summary sheet: payout breakdown and "mark owed as paid".
import { S, change, onRender, onOpen, makeSheet, esc, money, ask } from "./core.js";
import { calc } from "./model.js";

let root;
const CSS = `
#sheet-summary tr.strong td{font-weight:800}
#sheet-summary #sumWarn{color:var(--ember);font-size:14px;margin:8px 0 0}
#sheet-summary #sumPaid{width:100%;margin-top:10px;background:var(--gold);color:var(--goldInk)}
`;

function render() {
  const s = S(); if (!s || !root || !root.classList.contains("on")) return;
  const c = s.settings, r = calc(s);
  const rows = [
    ["Budget", c.budget],
    ["Boss bounties", r.boss],
    ["Enemies", r.en],
    ["Field bosses", r.fb],
    ["Dungeons", r.dg],
    ...(r.bg.on ? [["Bingo (" + r.bg.lines + " lines" + (r.bg.black ? " + blackout" : "") + ")", r.bg.amt]] : []),
    ...(r.dp ? [["Death penalty (" + (s.deaths || 0) + ")", -r.dp]] : []),
    ["Earned so far", r.earned, 1],
    ["Paid out", s.paid || 0],
    ["Owed now", r.owed, 1],
    ["Max possible payout", r.max],
    ["Budget spare (worst case)", r.spare],
  ];
  root.querySelector("#sumBody").innerHTML = rows.map(([l, v, b]) => `<tr${b ? ' class="strong"' : ""}><td>${esc(l)}</td><td class="num">${esc(money(v))}</td></tr>`).join("");
  root.querySelector("#sumWarn").textContent = r.spare < 0 ? "Max payout is " + money(-r.spare) + " over budget. Turn on auto-scale or lower a bounty in Settings." : "";
  root.querySelector("#sumPaid").disabled = r.owed <= 0;
}

export function init() {
  const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
  root = makeSheet("summary", "Summary and payouts", `<table><tbody id="sumBody"></tbody></table><p id="sumWarn"></p>
    <button id="sumPaid">Mark owed as paid</button>`);
  root.querySelector("#sumPaid").addEventListener("click", async () => {
    const r = calc(S()); if (r.owed <= 0) return;
    if (await ask("Mark " + money(r.owed) + " as paid out?", "Mark paid")) {
      change(s => { s.paid = Math.round(((s.paid || 0) + r.owed) * 100) / 100; });
    }
  });
  onOpen("summary", () => requestAnimationFrame(render));
  onRender(render);
}
