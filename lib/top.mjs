// Gde najčešće puca: opštine (Beograd) i mesta (Novi Sad, ostatak Srbije) sa najviše kvarova.
// Broje se samo kvarovi, ne planirani radovi. Svaka adresa je poseban kvar, a isti kvar koji stoji više dana broji se jednom.
import { faults } from "./history.mjs";
import { fixPlace } from "./place.mjs";

export function topFaults(days, limit = 10) {
  const by = { bg: {}, ns: {}, rs: {} };
  for (const x of faults(days)) {
    if (!by[x.c] || (x.c === "bg" && x.o === "Beograd")) continue; // adresa nije prepoznata, ne znamo opštinu
    const p = (by[x.c][x.o] = by[x.c][x.o] || { o: x.o, n: 0, k: {} });
    p.n++; p.k[x.k] = (p.k[x.k] || 0) + 1;
  }
  const out = {};
  for (const c of Object.keys(by)) out[c] = Object.values(by[c]).sort((a, b) => b.n - a.n || a.o.localeCompare(b.o, "sr")).slice(0, limit);
  return out;
}

// Pregled poslednjih 7 dana za grad (c) ili jednu opštinu ili mesto (o): planirano po vrsti, kvarovi po vrsti i gde ih je bilo najviše
export function weekOf(days, c, o = null) {
  const planned = { e: 0, w: 0, h: 0 }, broken = { w: 0, h: 0, e: 0 }, by = {}, seen = new Set();
  for (const d of days) for (const y of d.items || []) {
    if (y.s === "k" || y.k === "r" || y.k === "g") continue;
    const x = fixPlace(y); if (x.c !== c || (o && x.o !== o)) continue;
    const key = [x.date, x.k, x.o, x.t, x.u].join("|"); if (seen.has(key)) continue;
    seen.add(key); planned[x.k]++; by[x.o] = (by[x.o] || 0) + 1;
  }
  for (const f of faults(days)) if (f.c === c && (!o || f.o === o)) { broken[f.k]++; if (!(c === "bg" && f.o === "Beograd")) by[f.o] = (by[f.o] || 0) + 1; }
  return { planned, faults: broken, by };
}
