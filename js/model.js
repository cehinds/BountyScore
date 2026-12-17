// Pure data model: games, saves, payout math. No DOM.
export const TIERS = ["Main", "Optional", "Mob"];
const TW = { Main: 1, Optional: 1.6, Mob: 0.35 };
// Reference board is $500: 75% bosses, 12% first-try bonuses, 3% enemies, 10% field bosses.
export const DEFB = { bonus: 3, enCap: 15, fbCap: 50, dgCap: 0, bLine: 5, bBlack: 20 };

const ER = [
  ["Margit", "Main", 5, 1],
  ["Godrick", "Main", 10, 2],
  ["Red Wolf of Radagon", "Main", 3, 1],
  ["Rennala", "Main", 10, 2],
  ["Starscourge Radahn", "Main", 25, 4],
  ["Rykard", "Main", 15, 3],
  ["Draconic Tree Sentinel", "Main", 7, 2],
  ["Morgott", "Main", 20, 4],
  ["Fire Giant", "Main", 15, 3],
  ["Godskin Duo", "Main", 15, 3],
  ["Maliketh", "Main", 30, 5],
  ["Sir Gideon Ofnir", "Main", 5, 1],
  ["Godfrey / Hoarah Loux", "Main", 25, 4],
  ["Radagon", "Main", 20, 4],
  ["Elden Beast", "Main", 30, 5],
  ["Malenia", "Optional", 75, 5],
  ["Mohg, Lord of Blood", "Optional", 25, 4],
  ["Dragonlord Placidusax", "Optional", 20, 4],
  ["Astel, Naturalborn of the Void", "Optional", 10, 3],
  ["Loretta, Knight of the Haligtree", "Optional", 10, 3],
];

export const BUILTIN = [{
  id: "elden-ring",
  name: "Elden Ring",
  builtin: true,
  targets: ER.map(([name, tier, base, diff]) => ({ name, tier, base, diff })),
}];

export const allGames = games => [...BUILTIN, ...(games?.list || [])];
export const gameById = (games, id) => allGames(games).find(g => g.id === id) || BUILTIN[0];

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const num = (v, d = 0) => { const n = parseFloat(v); return isFinite(n) && n >= 0 ? n : d; };
export const prof = s => s.profile || "Player 1";

// Procedural values: weight = tier weight x difficulty^1.5, split a $375 pool (at the $500 reference).
export function weightsToBase(targets) {
  const w = targets.map(t => (TW[t.tier] || 1) * Math.pow(Math.min(5, Math.max(1, num(t.diff, 3) || 3)), 1.5));
  const sum = w.reduce((a, b) => a + b, 0) || 1;
  return w.map(x => 375 * x / sum);
}

export function fresh(name, games, gameId, profile) {
  const g = gameById(games, gameId || games?.defaultId);
  const gen = g.targets.some(t => t.base == null) ? weightsToBase(g.targets) : null;
  const n = g.targets.length || 1;
  const s = {
    id: uid(), name: name || "Run 1", profile: profile || "Player 1", game: g.id, gameName: g.name,
    created: Date.now(), updated: Date.now(),
    settings: {
      budget: 500, bonus: 3, enRate: 0.05, enCap: 15, fbRate: 1, fbCap: 50, dgRate: 0, dgCap: 0, deathPen: 0,
      auto: true, base: { ...DEFB, bonus: 60 / n }, view: "table",
      bingo: { on: false, cols: 5, diag: true, line: 5, black: 20 },
    },
    enemies: 0, fieldBosses: 0, dungeons: 0, deaths: 0, paid: 0,
    bosses: g.targets.map((t, i) => ({
      id: uid(), name: t.name, tier: t.tier || "Main", diff: t.diff || 3,
      base: gen ? gen[i] : t.base, bounty: 0, done: false, first: false,
    })),
  };
  scale(s);
  return s;
}

// Bingo: targets laid out in list order, `cols` wide; empty trailing cells count as free.
export function bingo(s) {
  const B = s.settings.bingo;
  if (!B || !B.on) return { on: false, lines: 0, total: 0, black: false, amt: 0, max: 0, cols: 0, rows: 0 };
  const c = Math.max(2, Math.min(8, Math.round(B.cols) || 5)), n = s.bosses.length;
  if (n === 0) return { on: true, lines: 0, total: 0, black: false, amt: 0, max: 0, cols: c, rows: 0 };
  const R = Math.ceil(n / c);
  const done = (r, k) => { const i = r * c + k; return i >= n || s.bosses[i].done; };
  let lines = 0, total = 0;
  for (let r = 0; r < R; r++) { total++; let ok = true; for (let k = 0; k < c; k++) ok = ok && done(r, k); if (ok) lines++; }
  for (let k = 0; k < c; k++) { total++; let ok = true; for (let r = 0; r < R; r++) ok = ok && done(r, k); if (ok) lines++; }
  if (B.diag && R === c) {
    for (const d of [0, 1]) {
      total++;
      let ok = true;
      for (let i = 0; i < c; i++) ok = ok && done(i, d ? c - 1 - i : i);
      if (ok) lines++;
    }
  }
  const black = s.bosses.every(b => b.done);
  return {
    on: true, lines, total, black, cols: c, rows: R,
    amt: lines * (B.line || 0) + (black ? (B.black || 0) : 0),
    max: total * (B.line || 0) + (B.black || 0),
  };
}

export function calc(s) {
  const c = s.settings;
  let boss = 0, max = 0, done = 0;
  for (const b of s.bosses) {
    max += b.bounty + c.bonus;
    if (b.done) { done++; boss += b.bounty + (b.first ? c.bonus : 0); }
  }
  const en = Math.min(s.enemies * c.enRate, c.enCap);
  const fb = Math.min(s.fieldBosses * c.fbRate, c.fbCap);
  const dg = Math.min((s.dungeons || 0) * (c.dgRate || 0), c.dgCap || 0);
  const bg = bingo(s);
  max += c.enCap + c.fbCap + (c.dgCap || 0) + bg.max;
  const dp = (s.deaths || 0) * (c.deathPen || 0);
  const earned = Math.max(0, boss + en + fb + dg + bg.amt - dp);
  return {
    boss, en, fb, dg, dp, bg, earned, max, done,
    owed: Math.max(0, earned - (s.paid || 0)),
    spare: c.budget - max,
  };
}

// Auto-scale: proportional to $500 reference; shrinks if extras (bingo) push over; rounds and trims so max never exceeds budget.
export function scale(s) {
  const c = s.settings, B = c.base || (c.base = { ...DEFB }), k = c.budget / 500, bg = c.bingo;
  for (const b of s.bosses) {
    if (b.base == null) b.base = k > 0 ? b.bounty / k : b.bounty;
    b.bounty = b.base * k;
  }
  c.bonus = B.bonus * k;
  c.enCap = B.enCap * k;
  c.fbCap = B.fbCap * k;
  c.dgCap = (B.dgCap || 0) * k;
  if (bg) { bg.line = (B.bLine ?? 5) * k; bg.black = (B.bBlack ?? 20) * k; }
  const mx = calc(s).max;
  if (mx > c.budget && mx > 0) {
    const f = c.budget / mx;
    for (const b of s.bosses) b.bounty *= f;
    c.bonus *= f; c.enCap *= f; c.fbCap *= f; c.dgCap *= f;
    if (bg && bg.on) { bg.line *= f; bg.black *= f; }
  }
  for (const b of s.bosses) b.bounty = k > 0 ? Math.max(1, Math.round(b.bounty)) : 0;
  c.bonus = Math.floor(c.bonus * 2) / 2;
  c.enCap = Math.floor(c.enCap);
  c.fbCap = Math.floor(c.fbCap);
  c.dgCap = Math.floor(c.dgCap);
  if (bg) { bg.line = Math.floor(bg.line); bg.black = Math.floor(bg.black); }

  const overAmt = () => Math.round((-calc(s).spare) * 100) / 100;
  let over = overAmt();
  for (const f of ["enCap", "dgCap", "fbCap"]) {
    if (over <= 0) break;
    const cut = Math.min(c[f], Math.ceil(over));
    c[f] -= cut;
    over = overAmt();
  }
  if (over > 0 && bg && bg.on) {
    const cut = Math.min(bg.black, Math.ceil(over));
    bg.black -= cut;
    over = overAmt();
  }
  while (over > 0 && s.bosses.length) {
    const top = s.bosses.reduce((a, b) => b.bounty > a.bounty ? b : a, s.bosses[0]);
    if (!top || top.bounty <= 0) break;
    const cut = Math.min(top.bounty, Math.ceil(over));
    top.bounty -= cut;
    over = overAmt();
  }
  if (over > 0 && bg && bg.on && bg.line > 0) {
    const totalLines = bingo(s).total;
    if (totalLines > 0) {
      const cut = Math.min(bg.line, Math.ceil(over / totalLines));
      bg.line -= cut;
      over = overAmt();
    }
  }
  if (over > 0 && c.bonus > 0 && s.bosses.length) {
    const step = Math.ceil((over / s.bosses.length) * 2) / 2;
    c.bonus = Math.max(0, Math.round((c.bonus - step) * 2) / 2);
  }
}

// "Generate bounties from budget": re-derive every target's value from tier + difficulty, then scale on.
export function generate(s) {
  const base = weightsToBase(s.bosses);
  s.bosses.forEach((b, i) => b.base = base[i]);
  s.settings.base = { ...DEFB, ...(s.settings.base || {}), bonus: 60 / (s.bosses.length || 1) };
  s.settings.auto = true;
  scale(s);
}

// Base value for a target added mid-run, consistent with its tier/difficulty relative to the list.
const rawW = t => (TW[t.tier] || 1) * Math.pow(Math.min(5, Math.max(1, num(t.diff, 3) || 3)), 1.5);
export function baseForNew(s, tier, diff) {
  if (!s.bosses.length) return 375 * 0.1;
  const perW = s.bosses.reduce((a, b) => a + (b.base || 0), 0) / (s.bosses.reduce((a, b) => a + rawW(b), 0) || 1);
  return rawW({ tier, diff }) * perW;
}

export const nextBoss = s => s.bosses.find(b => b.tier === "Main" && !b.done) || s.bosses.find(b => !b.done);

// "Name | tier | difficulty" per line. Tier: main/optional/mob (first letter ok). Difficulty 1-5, default 3.
export function parseTargets(text) {
  return text.split(/\n/).map(l => l.trim()).filter(Boolean).map(l => {
    const [name, t = "main", d = "3"] = l.split(/\s*[|,;]\s*/);
    const tl = t.toLowerCase();
    const tier = tl.startsWith("mob") || tl === "b" ? "Mob" : tl.startsWith("o") ? "Optional" : "Main";
    return { name: name.slice(0, 80), tier, diff: Math.min(5, Math.max(1, Math.round(num(d, 3)) || 3)) };
  }).filter(t => t.name);
}
export const targetsToText = ts => ts.map(t => `${t.name} | ${(t.tier || "Main").toLowerCase()} | ${t.diff || 3}`).join("\n");
