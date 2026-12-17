import { $, esc, money, S, st, change, undo, onRender, openSheet } from "./core.js";
import { calc, nextBoss, prof } from "./model.js";

function closeMenu() {
  $("menu").classList.remove("on");
  $("menuBtn").setAttribute("aria-expanded", "false");
}

export function init() {
  $("saveBtn").addEventListener("click", () => openSheet("saves"));
  $("undoBtn").addEventListener("click", () => undo());
  $("menuBtn").addEventListener("click", e => {
    e.stopPropagation();
    const on = !$("menu").classList.contains("on");
    $("menu").classList.toggle("on", on);
    $("menuBtn").setAttribute("aria-expanded", String(on));
  });
  $("menu").addEventListener("click", e => {
    const b = e.target.closest("[data-open]"); if (!b) return;
    closeMenu();
    openSheet(b.dataset.open);
  });
  document.addEventListener("click", e => { if (!e.target.closest(".menu")) closeMenu(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeMenu(); });
  $("tiles").addEventListener("click", e => {
    const b = e.target.closest("[data-k]"); if (!b) return;
    const k = b.dataset.k, n = +b.dataset.n, s = S();
    if (!s) return;
    const cur = s[k] || 0, next = Math.max(0, cur + n);
    if (next === cur) return;
    change(sv => { sv[k] = next; });
    if (navigator.vibrate && n > 0) try { navigator.vibrate(10); } catch (_) { }
  });
  $("bossBtn").addEventListener("click", () => openSheet("bounty"));
  for (const id of ["nextBtn", "nextFt"]) {
    $(id).addEventListener("click", e => {
      const first = e.currentTarget.dataset.first === "1";
      change(s => { const x = nextBoss(s); if (x) { x.done = true; x.at = Date.now(); x.first = first; } });
    });
  }
  onRender(render);
}

export function render() {
  const s = S(); if (!s) return;
  const c = s.settings, r = calc(s);
  $("saveBtn").textContent = prof(s) + " · " + s.name + " ▾";
  $("undoBtn").disabled = !st.undo.length;
  $("tEarned").textContent = money(r.earned);
  $("ringSub").textContent = "of " + money(r.max);
  $("ringArc").style.strokeDashoffset = 326.73 * (1 - (r.max ? Math.min(1, r.earned / r.max) : 0));
  $("tOwed").textContent = money(r.owed);
  $("tLeft").textContent = money(c.budget - r.earned);

  const capN = (cap, rate) => rate > 0 ? Math.ceil(cap / rate - 1e-9) : 0;
  const enN = capN(c.enCap, c.enRate);
  const fbN = capN(c.fbCap, c.fbRate);
  const dgN = capN(c.dgCap || 0, c.dgRate || 0);

  $("enCount").textContent = (s.enemies || 0).toLocaleString();
  $("enMoney").textContent = money(r.en);
  $("enNote").textContent = c.enRate > 0
    ? (enN > 0 && (s.enemies || 0) >= enN ? "Cap reached" : (enN > 0 ? (enN - (s.enemies || 0)).toLocaleString() + " to " + money(c.enCap) + " cap" : money(c.enRate) + " each · cap " + money(c.enCap)))
    : "No payout set";

  $("fbCount").textContent = (s.fieldBosses || 0).toLocaleString();
  $("fbMoney").textContent = money(r.fb);
  $("fbNote").textContent = c.fbRate > 0
    ? (fbN > 0 && (s.fieldBosses || 0) >= fbN ? "Cap reached" : money(c.fbRate) + " each · cap " + money(c.fbCap))
    : "No payout set";

  $("dgCount").textContent = (s.dungeons || 0).toLocaleString();
  $("dgMoney").textContent = money(r.dg);
  $("dgNote").textContent = c.dgRate > 0
    ? (dgN > 0 && (s.dungeons || 0) >= dgN ? "Cap reached" : money(c.dgRate) + " each · cap " + money(c.dgCap || 0))
    : "No payout set";

  $("dtCount").textContent = (s.deaths || 0).toLocaleString();
  $("dtMoney").textContent = c.deathPen > 0 ? (r.dp > 0 ? "−" + money(r.dp) : "$0") : "";
  $("dtNote").textContent = c.deathPen > 0 ? "−" + money(c.deathPen) + " each" : "Just counting";

  const nx = nextBoss(s);
  $("nextLbl").textContent = "Bounty list · " + r.done + "/" + s.bosses.length + (nx ? " · next" : "");
  $("nextName").innerHTML = nx ? esc(nx.name) + " <span>" + esc(money(nx.bounty)) + "</span>" : "Every bounty claimed";
  $("nextBtn").disabled = $("nextFt").disabled = !nx;
  $("nextFt").innerHTML = "1st try<br>+" + esc(money(c.bonus));
}
