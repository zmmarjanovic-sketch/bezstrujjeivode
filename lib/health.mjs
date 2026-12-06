// Nadzor izvora: posle svakog preuzimanja beleži stanje svakog izvora
// i javlja kad neki izvor prestane da radi (ili ponovo proradi).

import { EDS_BASE, EDS_PAGES, BVK_KVAROVI, BVK_PLANIRANI, BEO_KVAROVI, SUBOTICA_VIK, NIS_TOPLANA, BG_SAOBRACAJ, NS_GSP } from "./scrape.mjs";

// zero: posle koliko uzastopnih preuzimanja bez ijedne stavke je to sumnjivo
// (izvori bez "zero" smeju dugo da budu prazni, npr. grejanje leti ili radovi na putu)
export const SOURCES = [
  { id: "eds-bg", name: "Struja · Beograd (EDS)", url: EDS_BASE + EDS_PAGES.bg.replace("%d", 0), zero: 12 },
  { id: "eds-ns", name: "Struja · Novi Sad (EDS)", url: EDS_BASE + EDS_PAGES.ns.replace("%d", 0), zero: 24 },
  { id: "eds-kv", name: "Struja · Kraljevo (EDS)", url: EDS_BASE + EDS_PAGES.kv.replace("%d", 0), zero: 48 },
  { id: "eds-kg", name: "Struja · Kragujevac (EDS)", url: EDS_BASE + EDS_PAGES.kg.replace("%d", 0), zero: 48 },
  { id: "eds-ni", name: "Struja · Niš (EDS)", url: EDS_BASE + EDS_PAGES.ni.replace("%d", 0), zero: 48 },
  { id: "bvk-kvarovi", name: "Voda · Beograd, kvarovi (BVK)", url: BVK_KVAROVI },
  { id: "bvk-planirani", name: "Voda · Beograd, planirani radovi (BVK)", url: BVK_PLANIRANI, zero: 72 },
  { id: "vik-ns", name: "Voda · Novi Sad (ViK)", url: "https://www.vikns.rs/" },
  { id: "vik-subotica", name: "Voda · Subotica", url: SUBOTICA_VIK },
  { id: "beo-elektrane", name: "Grejanje · Beograd (Beogradske elektrane)", url: BEO_KVAROVI },
  { id: "ns-toplana", name: "Grejanje · Novi Sad (Novosadska toplana)", url: "https://nstoplana.rs/" },
  { id: "nis-toplana", name: "Grejanje · Niš (Gradska toplana)", url: NIS_TOPLANA },
  { id: "bg-saobracaj", name: "Radovi na putu · Beograd (beograd.rs)", url: BG_SAOBRACAJ },
  { id: "gsp-ns", name: "Radovi na putu · Novi Sad (GSP)", url: NS_GSP },
];
const FAIL_RUNS = 3; // greška 3 sata zaredom → izvor je pao

// prev: prethodno stanje { sources: {id: {...}} }, run: rezultat scrapeAll().sources
export function updateHealth(prev, run, now = new Date()) {
  const t = now.toISOString();
  const out = { checked: t, sources: {} };
  const alerts = [];
  for (const meta of SOURCES) {
    const p = prev?.sources?.[meta.id] || {};
    const r = run?.[meta.id];
    const s = { name: meta.name, url: meta.url, lastRun: t, n: 0, err: null, fails: 0, zeros: 0, lastOk: p.lastOk || null, lastItems: p.lastItems || null, down: false, why: null, since: null };
    if (!r) { // izvor nije ni pokušan (npr. uklonjen iz skrejpera)
      Object.assign(s, { err: "nije preuzet", fails: (p.fails || 0) + 1 });
    } else {
      s.n = r.n; s.err = r.err;
      s.fails = r.err ? (p.fails || 0) + 1 : 0;
      s.zeros = !r.err && r.n === 0 ? (p.zeros || 0) + 1 : 0;
      if (!r.err) s.lastOk = t;
      if (r.n > 0) s.lastItems = t;
    }
    if (s.fails >= FAIL_RUNS) { s.down = true; s.why = "ne odgovara ili je promenio izgled: " + (s.err || "greška"); }
    else if (meta.zero && s.zeros >= meta.zero) { s.down = true; s.why = `nijedna stavka ${s.zeros} sati zaredom (možda je promenjen izgled stranice)`; }
    s.since = s.down ? (p.down ? p.since : t) : null;
    if (s.down && !p.down) alerts.push({ id: meta.id, kind: "down", title: "⚠️ Izvor ne radi: " + meta.name, body: s.why, url: meta.url });
    if (!s.down && p.down) alerts.push({ id: meta.id, kind: "up", title: "✅ Izvor ponovo radi: " + meta.name, body: `Doneo ${s.n} stavki.`, url: meta.url });
    out.sources[meta.id] = s;
  }
  out.ok = Object.values(out.sources).every((s) => !s.down);
  return { health: out, alerts };
}
