import { load, emit, storageOk, $ } from "./core.js";
import * as main from "./main.js";
import * as list from "./list.js";
import * as timeline from "./timeline.js";
import * as summary from "./summary.js";
import * as settings from "./settings.js";
import * as saves from "./saves.js";
import * as games from "./games.js";

load();
for (const m of [main, list, timeline, summary, settings, saves, games]) {
  try { m.init(); } catch (e) { console.error(e); }
}
emit();
if (!storageOk) $("storeNote").textContent = "Saves can't be stored in this browser — export a backup in Profiles and saves.";

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => { }));
}
