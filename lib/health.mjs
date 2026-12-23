// Nadzor izvora: posle svakog preuzimanja beleži stanje svakog izvora
// i javlja kad neki izvor prestane da radi (ili ponovo proradi).

import { EDS_BASE, EDS_PAGES, BVK_KVAROVI, BVK_PLANIRANI, BEO_KVAROVI, SUBOTICA_VIK, NIS_TOPLANA, BG_SAOBRACAJ, NS_GSP } from "./scrape.mjs";
import { CITY_SOURCES } from "./gradovi.mjs";
import { BGP_LIST, BEO_RADOVI, PUTEVI } from "./beograd.mjs";

// zero: ostalo radi zapisa; prazan izvor se više ne vodi kao pao, samo greška ("Ne radi")
export const SOURCES = [
  { id: "eds-bg", name: "Struja · Beograd (EDS)", url: EDS_BASE + EDS_PAGES.bg.replace("%d", 0), zero: 12 },
  { id: "eds-ns", name: "Struja · Novi Sad (EDS)", url: EDS_BASE + EDS_PAGES.ns.replace("%d", 0), zero: 24 },
  { id: "eds-kv", name: "Struja · Kraljevo (EDS)", url: EDS_BASE + EDS_PAGES.kv.replace("%d", 0), zero: 48 },
  { id: "eds-kg", name: "Struja · Kragujevac (EDS)", url: EDS_BASE + EDS_PAGES.kg.replace("%d", 0), zero: 48 },
  { id: "eds-ni", name: "Struja · Niš (EDS)", url: EDS_BASE + EDS_PAGES.ni.replace("%d", 0), zero: 48 },
  { id: "bvk-kvarovi", name: "Voda · Beograd, kvarovi (BVK)", url: BVK_KVAROVI },
  { id: "bvk-planirani", name: "Voda · Beograd, planirani radovi (BVK)", url: BVK_PLANIRANI, zero: 72 },
  { id: "bvk-vesti", name: "Voda · Beograd, vesti (BVK)", url: "https://www.bvk.rs/category/vesti/" },
  { id: "vik-ns", name: "Voda · Novi Sad (ViK)", url: "https://www.vikns.rs/" },
  { id: "vik-subotica", k: "w", o: "Subotica", name: "Voda · Subotica", url: SUBOTICA_VIK },
  { id: "beo-elektrane", name: "Grejanje · Beograd (Beogradske elektrane)", url: BEO_KVAROVI },
  { id: "beo-toplovod", name: "Grejanje · Beograd, radovi na toplovodu (Beogradske elektrane)", url: BEO_RADOVI },
  { id: "ns-toplana", name: "Grejanje · Novi Sad (Novosadska toplana)", url: "https://nstoplana.rs/" },
  { id: "nis-toplana", k: "h", o: "Niš", name: "Grejanje · Niš (Gradska toplana)", url: NIS_TOPLANA },
  { id: "bg-saobracaj", name: "Radovi na putu · Beograd (beograd.rs)", url: BG_SAOBRACAJ },
  { id: "bg-prevoz", name: "Radovi · Beograd (Sekretarijat za javni prevoz)", url: BGP_LIST },
  { id: "putevi", name: "Radovi na putu · Putevi Srbije", url: PUTEVI },
  { id: "gsp-ns", name: "Radovi na putu · Novi Sad (GSP)", url: NS_GSP },
  ...CITY_SOURCES.map((s) => ({ id: s.id, k: s.k, o: s.o, name: `${{ w: "Voda", h: "Grejanje", g: "Gas" }[s.k]} · ${s.o} (${s.who})`, url: s.page })),
];
const FAIL_RUNS = 3; // greška 3 sata zaredom → izvor je pao

// gradovi čiji vodovod ili toplana trenutno ne odgovara (ili još nijednom nije): sajt za njih ne piše "nema isključenja"
export const downPlaces = (health) => SOURCES.filter((m) => m.o && m.k !== "g" && health.sources[m.id]?.err && (health.sources[m.id].down || !health.sources[m.id].lastOk)).map((m) => [m.k, m.o]);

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
    // 0 stavki uz uspešno učitanu stranicu nije kvar: služba trenutno nema objava (parseri sami javljaju grešku kad se izgled promeni)
    s.quiet = !s.down && !s.err && s.n === 0;
    s.since = s.down ? (p.down ? p.since : t) : null;
    if (s.down && !p.down) alerts.push({ id: meta.id, kind: "down", title: "⚠️ Izvor ne radi: " + meta.name, body: s.why, url: meta.url });
    if (!s.down && p.down) alerts.push({ id: meta.id, kind: "up", title: "✅ Izvor ponovo radi: " + meta.name, body: `Doneo ${s.n} stavki.`, url: meta.url });
    out.sources[meta.id] = s;
  }
  out.ok = Object.values(out.sources).every((s) => !s.down);
  return { health: out, alerts };
}
