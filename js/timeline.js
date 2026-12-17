// Timeline sheet: felled targets by day, editable date and time.
import { S, change, onRender, onOpen, makeSheet, esc, money, toLocalInput } from "./core.js";
import { prof } from "./model.js";

let root, typing = false;
const CSS = `
#sheet-timeline .tday{font-weight:700;font-size:13px;color:var(--mute);margin:14px 0 4px}
#sheet-timeline .tl{position:relative;margin-left:6px;padding:8px 0 8px 14px;border-left:2px solid var(--line)}
#sheet-timeline .tdot{position:absolute;left:-7px;top:13px;width:12px;height:12px;border-radius:50%;background:var(--gold)}
#sheet-timeline .tn{font-weight:700}
#sheet-timeline .amt{color:var(--gold);font-weight:700}
#sheet-timeline .tag{font-size:12px;background:var(--ember);color:#fff;border-radius:6px;padding:1px 6px;font-weight:600}
`;

function render() {
  const s = S(); if (!s || !root || !root.classList.contains("on") || typing) return;
  root.querySelector("#tlHead").textContent = prof(s) + " · " + s.name;
  const L = s.bosses.filter(b => b.done).sort((x, y) => (x.at || 0) - (y.at || 0));
  const box = root.querySelector("#tlList");
  if (!L.length) { box.innerHTML = '<p class="mute">Nothing felled yet. Each target lands here with the date and time.</p>'; return; }
  let day = "";
  box.innerHTML = L.map(b => {
    const d = b.at ? new Date(b.at).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" }) : "No time recorded";
    const hd = d !== day ? `<div class="tday">${esc(d)}</div>` : "";
    day = d;
    return hd + `<div class="tl"><span class="tdot"></span><div class="tn">${esc(b.name)} <span class="amt">${esc(money(b.bounty))}</span>${b.first ? ' <span class="tag">1st try</span>' : ""}</div>
      <label>Felled at<input type="datetime-local" data-tid="${esc(b.id)}" value="${b.at ? toLocalInput(b.at) : ""}" aria-label="When ${esc(b.name)} was felled"></label></div>`;
  }).join("");
}

export function init() {
  const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
  root = makeSheet("timeline", "Timeline", `<p class="mute" id="tlHead" style="margin-top:-4px"></p>
    <p class="mute">Times are stamped when a target is felled. Change one if it was logged late.</p><div id="tlList"></div>`);
  root.addEventListener("focusin", e => { if (e.target.dataset.tid) typing = true; });
  root.addEventListener("focusout", e => { if (e.target.dataset.tid) { typing = false; render(); } });
  root.addEventListener("change", e => {
    const id = e.target.dataset.tid; if (!id || !e.target.value) return;
    const t = new Date(e.target.value).getTime(); if (!isFinite(t)) return;
    change(s => { const x = s.bosses.find(b => b.id === id); if (x) x.at = t; });
  });
  onOpen("timeline", () => requestAnimationFrame(render));
  onRender(render);
}
