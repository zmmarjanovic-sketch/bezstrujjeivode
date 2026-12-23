// Istorija isključenja: čuvamo objave po danu i iz njih računamo koliko se puta šta stvarno desilo.
import "../public/addr.js";
import { fixPlace } from "./place.mjs";
const Addr = globalThis.Addr;

// svaki dan se redovno prikuplja od ovog datuma; pojedinačni stariji dani nisu potpuni, pa ih ne brojimo
export const COLLECT_FROM = "2026-12-06";

const itemKey = (x) => [x.date, x.k, x.o, x.t, x.u].join("|");
// Spaja nove stavke sa već sačuvanim za isti dan (bez duplikata)
export function mergeDay(existing = [], incoming = []) {
  const out = existing.map(fixPlace), seen = new Set(out.map(itemKey));
  for (const y of incoming) { const x = fixPlace(y); if (!seen.has(itemKey(x))) { seen.add(itemKey(x)); out.push({ date: x.date, k: x.k, c: x.c, o: x.o, t: x.t, u: x.u, s: x.s }); } }
  return out;
}
export function byDate(items) {
  const m = {};
  for (const x of items) if (x.date) (m[x.date] = m[x.date] || []).push(x);
  return m;
}

// query: "Višnjička", "Ivka Milosavljevića 30" ili sa opštinom "Krunska 62, Vračar" (pravilo je u public/addr.js)
export const matches = (x, query) => Addr.look(x, query).hit;

// trajanje iz "09:00–14:00" u satima (null kad vreme nije navedeno)
export function hoursOf(t) {
  const m = String(t || "").match(/(\d{1,2})[:.](\d{2})\s*[–-]\s*(\d{1,2})[:.](\d{2})/);
  if (!m) return null;
  let a = +m[1] * 60 + +m[2], b = +m[3] * 60 + +m[4];
  if (b <= a) b += 1440;
  return (b - a) / 60;
}

// kvar grejanja samo u poslovnom prostoru, ne u stanovima
export const onlyLokal = (x) => x.k === "h" && /lokal/i.test(x.u) && !/\bstan(ov|ar|a\b|u\b)|domaćinstv|potrošač/i.test(x.u);

// BVK sve kvarove u opštini piše u jedan red: "Paunova 20 – Banjica, Nova 10 – Zuce" → dva kvara
export function faultParts(x) {
  if (x.k !== "w" || x.c !== "bg") return [x.u];
  return String(x.u).split(/,\s+(?=\p{Lu}|\d+\.\s*\p{L})/u).map((s) => s.trim()).filter(Boolean);
}
const addrOf = (u) => Addr.nrm(String(u).split(/\s+[–-]\s+|\s*\(/)[0]).replace(/[^a-z0-9]+/g, " ").trim();
const dayDiff = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 864e5);

/* Kvarovi kao događaji: ista adresa više dana zaredom je jedan kvar koji traje.
   days: [{date, items}] → [{k, c, o, u, from, to, days}] */
export function faults(days) {
  const g = new Map();
  for (const d of days) for (const y of d.items || []) {
    if (y.s !== "k" || y.k === "r" || y.k === "g" || onlyLokal(y)) continue; // gas nemaju sve ulice, ne ulazi u ocenu
    const x = fixPlace(y);
    for (const u of faultParts(x)) {
      // opštinu za grejanje dobijamo naknadno (prvo piše "Beograd"), zato ne ulazi u ključ
      const key = [x.k, x.c, x.k === "h" && x.c === "bg" ? "" : x.o, addrOf(u)].join("|");
      (g.get(key) || g.set(key, []).get(key)).push({ date: x.date || d.date, o: x.o, u, k: x.k, c: x.c, t: x.t });
    }
  }
  const out = [];
  for (const rows of g.values()) {
    rows.sort((a, b) => a.date.localeCompare(b.date));
    let e = null;
    for (const r of rows) {
      // toplana vikendom ne objavljuje izveštaj, pa kvar od petka do ponedeljka ostaje isti
      if (e && dayDiff(e.to, r.date) <= (r.k === "h" ? 3 : 1)) { e.to = r.date; e.t = r.t; if (r.o !== "Beograd") e.o = r.o; }
      else out.push((e = { ...r, from: r.date, to: r.date }));
    }
  }
  for (const e of out) { e.days = dayDiff(e.from, e.to) + 1; e.s = "k"; }
  return out;
}


/* Koliko puta je ulica ostala bez struje, vode ili grejanja.
   Planirano: jednom dnevno po vrsti (ista ulica je često u više redova objave). Kvar: jednom, ma koliko dana trajao. */
export function countFor(days, query, { from = COLLECT_FROM } = {}) {
  const list = days.filter((d) => d.date >= from), hits = [], plan = new Map();
  for (const d of list) for (const y of d.items || []) {
    if (y.k === "r" || y.k === "g" || y.s === "k") continue;
    const x = fixPlace(y); if (!matches(x, query)) continue;
    const key = x.date + "|" + x.k, h = hoursOf(x.t) || 0, old = plan.get(key);
    if (!old || h > old.h) plan.set(key, { date: x.date, k: x.k, o: x.o, t: x.t, s: "p", h });
  }
  hits.push(...plan.values());
  let long = 0;
  for (const f of faults(list)) if (matches(f, query)) { hits.push({ date: f.from, to: f.to, days: f.days, k: f.k, o: f.o, t: f.t, s: "k", h: hoursOf(f.t) || 0 }); long += Math.min(f.days - 1, 5); }
  hits.sort((a, b) => b.date.localeCompare(a.date));
  const byKind = { e: 0, w: 0, h: 0 }, hours = { e: 0, w: 0, h: 0 };
  for (const x of hits) { byKind[x.k]++; hours[x.k] += x.h; }
  for (const k in hours) hours[k] = Math.round(hours[k] * 10) / 10;
  const nf = hits.filter((x) => x.s === "k").length;
  return { total: hits.length, days: new Set(hits.map((x) => x.date)).size, byKind, hours, faults: nf, long, planned: hits.length - nf, recent: hits.slice(0, 5).map((x) => ({ date: x.date, k: x.k, o: x.o, t: x.t, ...(x.days > 1 ? { days: x.days } : {}) })) };
}

// dani koje čuvamo (h/2026-12-06 …) za poslednjih N dana, bez nepotpunih; since = od kad stvarno imamo podatke
export async function loadDays(store, n, now = new Date()) {
  const ymd = (d) => d.toISOString().slice(0, 10);
  const from = [ymd(new Date(now.getTime() - (n - 1) * 864e5)), COLLECT_FROM].sort().pop(), to = ymd(now);
  const { blobs } = await store.list({ prefix: "h/" });
  const keys = blobs.map((b) => b.key).filter((k) => k.slice(2) >= from && k.slice(2) <= to).sort();
  const days = await Promise.all(keys.map(async (k) => ({ date: k.slice(2), items: (await store.get(k, { type: "json" })) || [] })));
  return { days, from, to };
}
