// Gde najčešće puca: opštine (Beograd) i mesta (Novi Sad, ostatak Srbije) sa najviše kvarova.
// Broje se samo kvarovi (s: "k"), ne planirani radovi. Isti kvar koji stoji više dana broji se jednom.
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "dj").replace(/\s+/g, " ").trim();

export function topFaults(days, limit = 10) {
  const seen = new Set(), by = { bg: {}, ns: {}, rs: {} };
  for (const d of days) for (const x of d.items || []) {
    if (x.s !== "k" || !by[x.c]) continue;
    if (x.c === "bg" && x.o === "Beograd") continue; // adresa nije prepoznata, ne znamo opštinu
    const key = [x.c, x.k, norm(x.o), norm(x.u)].join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    const p = (by[x.c][x.o] = by[x.c][x.o] || { o: x.o, n: 0, k: {} });
    p.n++; p.k[x.k] = (p.k[x.k] || 0) + 1;
  }
  const out = {};
  for (const c of Object.keys(by)) out[c] = Object.values(by[c]).sort((a, b) => b.n - a.n || a.o.localeCompare(b.o, "sr")).slice(0, limit);
  return out;
}
