// Prijave građana "Nemam ni ja": čišćenje unosa i grupisanje po ulici.

export const WINDOW_MS = 3 * 3600e3; // prikazujemo prijave iz poslednja 3 sata
export const KEEP_MS = 6 * 3600e3;   // posle 6 sati brišemo
export const KINDS = ["e", "w", "h"];
export const CITIES = ["bg", "ns", "rs"];

const norm = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "dj").replace(/\s+/g, " ").trim();
export const clean = (s, max) => String(s ?? "").replace(/[<>\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
// "Dimitrija Tucovića 45" i "dimitrija tucovica" su ista grupa
export const street = (u) => clean(u, 80).replace(/,.*$/, "").replace(/\s+\d+[\p{L}]?(\s*[-/]\s*\d+)?\s*$/u, "").trim();
export const clusterKey = (r) => [r.k, r.c, norm(r.o), norm(street(r.u))].join("|");

export function validate(b) {
  const r = { k: KINDS.includes(b?.k) ? b.k : null, c: CITIES.includes(b?.c) ? b.c : null, o: clean(b?.o, 40), u: clean(b?.u, 80) };
  if (b?.back === true) r.b = 1; // "vratilo se"
  if (!r.k || !r.c || r.o.length < 2 || street(r.u).length < 3) return { error: "Izaberi šta nemaš i upiši mesto i ulicu." };
  return { report: r };
}

// reports: [{k,c,o,u,t,b?}] → grupe [{k,c,o,u,n,back,first,last}]; b = javio da se vratilo
export function summarize(reports, now = Date.now()) {
  const g = new Map();
  for (const r of reports) {
    if (now - r.t > WINDOW_MS) continue;
    const key = clusterKey(r);
    const x = g.get(key) || { key, k: r.k, c: r.c, o: r.o, u: street(r.u), n: 0, back: 0, first: Infinity, last: 0 };
    if (r.b) x.back++;
    else { x.n++; x.first = Math.min(x.first, r.t); x.last = Math.max(x.last, r.t); }
    g.set(key, x);
  }
  return [...g.values()].filter((x) => x.n > 0).sort((a, b) => b.n - a.n || b.last - a.last);
}
