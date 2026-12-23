// Pokretanje: node test/run.mjs
// Parsira sačuvane stranice EDS-a i BVK-a, proverava rezultat i pravi public/data/snapshot.json
import { readFileSync, writeFileSync } from "node:fs";
import { pickOpstina, enrichBelgrade, addressKey } from "../lib/geo.mjs";
import { validate, summarize, street, clusterKey } from "../lib/reports.mjs";
import { mergeDay, countFor, byDate } from "../lib/history.mjs";
import { pickNotifications, local } from "../lib/notify.mjs";
import { tidy, parseProse, nisPostText, SUB_BASE, NIS_BASE, listLinks, parseBgSaobracaj, parseNsGsp } from "../lib/scrape.mjs";
import assert from "node:assert/strict";
import { parseEds, parseBvkKvarovi, parseBvkPlanirani, parseBeoKvarovi, parseVikNs, parseNsToplana, EDS_BASE, EDS_PAGES } from "../lib/scrape.mjs";

const here = new URL(".", import.meta.url);
const eds = JSON.parse(readFileSync(new URL("fixtures/eds.json", here), "utf8"));
const regOf = (path) => Object.entries(EDS_PAGES).find(([, p]) => path.startsWith(p.split("%d")[0]))[0];

const items = [];
for (const [path, html] of Object.entries(eds)) items.push(...parseEds(html, regOf(path), EDS_BASE + path));
const kv = parseBvkKvarovi(readFileSync(new URL("fixtures/bvk-kvarovi.html", here), "utf8"));
const pl = parseBvkPlanirani(readFileSync(new URL("fixtures/bvk-planirani.html", here), "utf8"), new Date("2026-12-02T10:00:00Z"));
const beo = parseBeoKvarovi(readFileSync(new URL("fixtures/beo-kvarovi.html", here), "utf8"));
const vns = parseVikNs(JSON.parse(readFileSync(new URL("fixtures/vikns.json", here), "utf8")));
const top = parseNsToplana(JSON.parse(readFileSync(new URL("fixtures/nstoplana.json", here), "utf8")));
const sub = parseProse(readFileSync(new URL("fixtures/subotica-og.txt", here), "utf8"), { base: SUB_BASE, src: "https://vodovodsu.rs/8-servisne-informacije/u-sredu-prekid-snabdevanja-na-trgu-cara-jovana-nenada" });
const nis = parseProse(nisPostText(readFileSync(new URL("fixtures/nis-toplana-post.html", here), "utf8")), { base: NIS_BASE, src: "https://nitoplana.rs/posts/radovi-na-postav-a-u-filtera-na-dim-aku-kotlarnice-mokra-cheva" });
const fx = (f) => readFileSync(new URL("fixtures/" + f, here), "utf8");
const bgr = [...parseBgSaobracaj(fx("bg-saobracaj-pupina.html"), "https://www.beograd.rs/cir/servisne-informacije/saobracaj-i-prevoz/a116883/Radovi-u-ulici-Bulevar-Mihajla-Pupina-faza-1.html"), ...parseBgSaobracaj(fx("bg-saobracaj-surcinska.html"), "https://www.beograd.rs/cir/servisne-informacije/saobracaj-i-prevoz/a116641/Radovi-u-ulicama-Surcinska-i-Vojvodjanska.html")];
const bgPraznik = parseBgSaobracaj(fx("bg-saobracaj-praznik.html"), "x");
const nsr = parseNsGsp(fx("gspns-aktuelno.html"));
items.push(...kv, ...pl, ...beo, ...vns, ...top, ...sub, ...nis, ...bgr, ...nsr);

// --- provere ---
const e = items.filter((x) => x.k === "e");
assert.ok(e.length >= 70, "EDS: premalo redova " + e.length);
assert.ok(e.every((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.date)), "EDS: datum");
assert.ok(e.every((x) => /^\d{2}:\d{2}–\d{2}:\d{2}$/.test(x.t)), "EDS: vreme " + e.find((x) => !/^\d{2}:\d{2}–\d{2}:\d{2}$/.test(x.t))?.t);
assert.ok(e.every((x) => !/[Ѐ-ӿ]/.test(x.u + x.o)), "EDS: ostala ćirilica");
const groc = e.find((x) => x.o === "Grocka");
assert.ok(groc && groc.c === "bg" && /Smederevski Put|Smederevski put/.test(groc.u), "Grocka");
assert.equal(e.filter((x) => x.o === "Sremska Mitrovica" && x.date === "2026-12-02").length, 2, "duplikat nije uklonjen");
assert.equal(e.find((x) => x.o === "Novi Sad")?.c, "ns", "Novi Sad grad");
assert.equal(e.find((x) => x.o === "Vršac")?.c, "rs", "Vršac");
assert.equal(kv.length, 12, "BVK kvarovi");
assert.equal(kv[0].o, "Stari Grad"); assert.equal(kv[0].t, "do 22:00"); assert.equal(kv[0].date, "2026-12-02");
assert.match(kv.find((x) => x.o === "Savski Venac").u, /Mihaila Avramovića 3 – Dedinje/);
assert.equal(pl.length, 4, "BVK planirani");
const rak = pl.find((x) => x.o === "Rakovica");
assert.equal(rak.date, "2026-12-02"); assert.equal(rak.t, "08:00–22:00"); assert.match(rak.u, /Vidikovac/); assert.match(rak.u, /Mome Stanojlovića/);
assert.equal(pl.find((x) => x.o === "Palilula").t, "08:30–18:00");

assert.equal(beo.length, 13, "Beo elektrane");
assert.equal(beo[0].date, "2026-12-02"); assert.equal(beo[0].k, "h");
assert.match(beo[0].u, /^Mihajla Milovanovića 49 \(tri ulaza\) – kvar/);
assert.match(beo[1].u, /^Cara Lazara 16 – problem/);
assert.match(beo[8].u, /^Pariske Komune 19 \(osam ulaza\)/);
assert.equal(vns.length, 9, "ViK NS " + vns.length);
const pio = vns.find((x) => x.date === "2026-12-03");
assert.equal(pio.t, "08:00–16:00"); assert.equal(pio.s, "p"); assert.match(pio.u, /Pionirska/); assert.equal(pio.o, "Novi Sad");
const vin = vns.find((x) => /Vinogradarska/.test(x.u));
assert.equal(vin.o, "Sremski Karlovci"); assert.equal(vin.t, "do 15:00"); assert.equal(vin.s, "k"); assert.equal(vin.date, "2026-12-02");
assert.equal(vns.find((x) => x.o === "Ledinci").u, "Liparije i Torine");
assert.equal(vns.find((x) => x.o === "Begeč").u, "Celo naselje");
assert.equal(top.length, 3, "NS toplana");
assert.equal(top[0].date, "2026-11-24"); assert.equal(top[0].t, "od 15:00"); assert.equal(top[0].s, "k");
assert.match(top[0].u, /Zmaj Jovina 22-28, Dunavska 2/); assert.match(top[0].u, /kasnim poslepodnevnim/);
assert.equal(top[1].date, "2026-11-25"); assert.equal(top[1].t, "od 10:00"); assert.match(top[1].u, /Omladinskog pokreta 11, 12a/);
assert.equal(top[2].t, "od 08:30");
// --- opštine za adrese (stvarni odgovori Nominatim-a, 2.12.2026) ---
const R = (...subs) => subs.map((s) => ({ address: typeof s === "string" ? { suburb: s } : s }));
assert.equal(pickOpstina(R("Beograd (Novi Beograd)")), "Novi Beograd");
assert.equal(pickOpstina(R("Gradska opština Novi Beograd")), "Novi Beograd");
assert.equal(pickOpstina(R({ quarter: "Dorćol", suburb: "Beograd (Stari grad)" })), "Stari Grad");
assert.equal(pickOpstina(R({ suburb: "Gradska opština Grocka" }, { suburb: "Gradska opština Surčin" }, { suburb: "Beograd (Palilula)", city: "Gradska opština Palilula" })), "Palilula");
assert.equal(pickOpstina(R({ quarter: "Nova Borča", city: "Gradska opština Palilula" })), "Palilula");
assert.equal(pickOpstina([]), null);
assert.equal(addressKey("Jurija Gagarina 152 (tri ulaza) – kvar na priključku"), "Jurija Gagarina 152");
const geoCache = JSON.parse(readFileSync(new URL("fixtures/geo-cache.json", here), "utf8"));
await enrichBelgrade(beo, geoCache, { maxLookups: 0 });
assert.equal(beo.find((x) => /^Jurija Gagarina/.test(x.u)).o, "Novi Beograd");
assert.equal(beo.find((x) => /^Cara Lazara/.test(x.u)).o, "Stari Grad");
assert.equal(beo.find((x) => /^Mihajla Milovanovića/.test(x.u)).o, "Beograd");
// --- radovi na putu ---
assert.equal(bgr.length, 2); assert.equal(bgPraznik.length, 0, "red vožnje za praznik nije radovi");
assert.deepEqual([bgr[0].date, bgr[0].to, bgr[0].t, bgr[0].k], ["2026-12-01", "2026-12-08", "do 08.12.", "r"]);
assert.equal(bgr[0].u, "Radovi u ulici Bulevar Mihajla Pupina - faza 1"); assert.equal(bgr[0].o, "Novi Beograd"); assert.match(bgr[0].n, /zatvorena za saobraćaj/);
assert.equal(bgr[1].u, "Radovi u ulicama Surčinska i Vojvođanska"); assert.equal(bgr[1].to, "2026-12-16");
assert.equal(nsr.length, 2, "GSP: završeni radovi se ne računaju");
assert.deepEqual([nsr[0].date, nsr[0].to, nsr[0].c], ["2026-11-25", "2026-12-31", "ns"]);
assert.equal(nsr[0].u, "Radovi na kolovoznoj konstrukciji u Ulici Maksima Gorkog"); assert.match(nsr[0].n, /12, 60, 61/);
assert.equal(nsr[1].u, "Radovi u Hajduk Veljkovoj ulici");
// --- Subotica i Niš (tekstualna obaveštenja) ---
assert.equal(sub.length, 1); assert.equal(sub[0].date, "2026-12-02"); assert.equal(sub[0].t, "08:00–14:00");
assert.equal(sub[0].u, "Trg Cara Jovana Nenada od Franjevačke crkve do Partizanske ulice (MZ Centar 1)");
assert.deepEqual(nis.map((x) => x.date), ["2026-11-24", "2026-11-25", "2026-11-26"]); assert.equal(nis[0].t, "09:00–16:00"); assert.match(nis[0].u, /^Mokranjčeva 65, 67/);
assert.equal(parseProse("Због високе спољне температуре топлана није испоручивала топлотну енергију.", { base: NIS_BASE }).length, 0, "informativna vest nije isključenje");
assert.deepEqual(listLinks('<a href="/8-servisne-informacije/a-b">x</a><a href="/8-servisne-informacije/a-b">y</a><a href="/drugo">z</a>', "https://vodovodsu.rs/informacije/8-servisne-informacije", /\/8-servisne-informacije\//), ["https://vodovodsu.rs/8-servisne-informacije/a-b"]);
// --- istorija ---
const day1 = mergeDay([], kv.filter((x) => x.o === "Zvezdara"));
assert.equal(mergeDay(day1, kv.filter((x) => x.o === "Zvezdara")).length, day1.length, "bez duplikata");
const hist = countFor([{ date: "2026-12-02", items: [...kv, ...pl, ...e.filter((x) => x.date === "2026-12-02")] }, { date: "2026-11-20", items: [{ date: "2026-11-20", k: "e", o: "Zvezdara", t: "09:00–14:00", u: "Dolačka 5" }] }], "Dolačka, Zvezdara", { from: "2026-11-01" });
assert.equal(hist.total, 2); assert.deepEqual(hist.byKind, { e: 1, w: 1, h: 0 }); assert.equal(hist.recent[0].date, "2026-12-02");
assert.ok(Object.keys(byDate(e)).length >= 4);
// --- obaveštenja ---
const at = (iso) => new Date(iso); // UTC; Beograd je UTC+1 u decembru
assert.deepEqual(local(at("2026-12-02T19:30:00Z")), { today: "2026-12-02", tomorrow: "2026-12-03", hour: 20, min: 1230 });
assert.equal(local(at("2026-12-02T23:30:00Z")).today, "2026-12-03", "posle ponoći po beogradskom vremenu");
const subA = { streets: ["Vinogradarska, Sremski Karlovci", "Pionirska"] };
const morning = pickNotifications(subA, vns, at("2026-12-02T08:00:00Z"));
assert.equal(morning.messages.length, 1, "jutro: samo današnji kvar, sutrašnje još ne");
assert.match(morning.messages[0].title, /Danas bez vode · do 15:00/);
const evening = pickNotifications({ ...subA, log: morning.log }, vns, at("2026-12-02T18:30:00Z"));
assert.equal(evening.messages.length, 1, "uveče: sutrašnje planirano, bez ponavljanja kvara");
assert.match(evening.messages[0].title, /Sutra bez vode · 08:00–16:00/); assert.match(evening.messages[0].body, /Pionirska/);
assert.equal(pickNotifications({ ...subA, log: evening.log }, vns, at("2026-12-02T19:30:00Z")).messages.length, 0, "ništa dvaput");
assert.equal(pickNotifications({ streets: ["Nepostojeća ulica"] }, vns, at("2026-12-02T18:30:00Z")).messages.length, 0);
// --- prijave građana ---
assert.equal(street("Dimitrija Tucovića 45"), "Dimitrija Tucovića");
assert.equal(street("Bulevar oslobođenja 12a"), "Bulevar oslobođenja");
assert.ok(validate({ k: "e", c: "bg", o: "Zvezdara", u: "x" }).error, "prekratka ulica");
assert.ok(validate({ k: "z", c: "bg", o: "Zvezdara", u: "Dimitrija Tucovića" }).error, "nepoznata vrsta");
assert.equal(validate({ k: "e", c: "bg", o: "Zvezdara", u: "<b>Dimitrija</b> Tucovića 4" }).report.u, "bDimitrija/b Tucovića 4");
const T = 1_000_000_000_000;
const sum = summarize([
  { k: "e", c: "bg", o: "Zvezdara", u: "Dimitrija Tucovića 45", t: T - 60e3 },
  { k: "e", c: "bg", o: "zvezdara", u: "dimitrija tucovica 12", t: T - 30e3 },
  { k: "w", c: "bg", o: "Zvezdara", u: "Dimitrija Tucovića 45", t: T - 30e3 },
  { k: "e", c: "bg", o: "Vračar", u: "Njegoševa 10", t: T - 4 * 3600e3 },
], T);
assert.equal(sum.length, 2, "stare prijave se ne broje"); assert.equal(sum[0].n, 2); assert.equal(sum[0].k, "e");
assert.equal(clusterKey({ k: "e", c: "bg", o: "Zvezdara", u: "Dimitrija Tucovića 45" }), clusterKey({ k: "e", c: "bg", o: "zvezdara", u: "dimitrija tucovica 12" }));
// --- lepši ispis EDS opisa ---
assert.equal(tidy("БЕЗ НАПОНА ОСТАЈЕ СЕЛО МАЧВАНСКИ МЕТКОВИЋ"), "Selo Mačvanski Metković");
assert.equal(tidy("БЕЗ НАПОНА ОСТАЈУ ПОТРОШАЧИ ВИКЕНД НАСЕЉА НА САВИ, ЈУГОКОП И ЦС ШИРОКА БАРА"), "Potrošači vikend naselja na Savi, Jugokop i CS Široka Bara");
for (const x of [beo[0], beo[5], pio, vin, top[1]]) console.log("  ·", x.date, x.k, x.o, x.t, "|", x.u.slice(0, 100));
console.log("✓ sve provere prošle:", e.length, "struja,", kv.length, "kvarova vode,", pl.length, "planiranih radova na vodi,", beo.length, "grejanje BG,", vns.length, "voda NS,", top.length, "grejanje NS,", sub.length, "voda Subotica,", nis.length, "grejanje Niš,", bgr.length + nsr.length, "radova na putu");
for (const x of [groc, e.find((x) => x.o === "Vrnjačka Banja"), e.find((x) => x.o === "Šabac"), kv[6], rak]) console.log("  ·", x.date, x.k, x.o, x.t, "|", x.u.slice(0, 110));

items.sort((a, b) => a.date.localeCompare(b.date) || a.c.localeCompare(b.c) || a.o.localeCompare(b.o, "sr"));
const snap = { fetched: "2026-12-02T19:32:00Z", count: items.length, errors: [], items };
writeFileSync(new URL("../public/data/snapshot.json", here), JSON.stringify(snap));
console.log("→ public/data/snapshot.json", items.length, "stavki");

// --- mapa zatvorene ulice
{
  const { createRequire } = await import("node:module");
  createRequire(import.meta.url)("../public/streetmap.js");
  const SM = globalThis.StreetMap;
  assert.deepEqual(SM.streetNames("Radovi u ulicama Surčinska i Vojvođanska"), ["Surčinska", "Vojvođanska"]);
  assert.deepEqual(SM.streetNames("Radovi u Hajduk Veljkovoj ulici"), ["Hajduk Veljkova"]);
  assert.deepEqual(SM.streetNames("Radovi u ulici Bulevar Mihajla Pupina - faza 1"), ["Bulevar Mihajla Pupina"]);
  assert.deepEqual(SM.streetNames("Radovi na kolovoznoj konstrukciji u Ulici Maksima Gorkog"), ["Maksima Gorkog"]);
  assert.equal(SM.key({ u: "Radovi u ulicama Surčinska i Vojvođanska", c: "bg" }), "bg-surcinska-vojvodjanska");
  const pts = [[20.4012, 44.8123], [20.4019, 44.8101], [20.3999, 44.815]];
  assert.deepEqual(SM.dec(SM.enc(pts)), pts);
  assert.deepEqual(SM.join([[[0, 0], [1, 1]], [[2, 2], [1, 1]]]), [[[0, 0], [1, 1], [2, 2]]]);
  for (const x of snap.items.filter((x) => x.k === "r" && (x.to || x.date) >= snap.fetched.slice(0, 10))) {
    const g = SM.unpack(JSON.parse(readFileSync(new URL("../public/data/streets/" + SM.key(x) + ".json", import.meta.url), "utf8")));
    assert.ok(g.closed.length && g.around.length > 50, "mapa za " + x.u);
    for (const p of g.closed.flat()) assert.ok(p[0] >= g.bbox[0] && p[0] <= g.bbox[2] && p[1] >= g.bbox[1] && p[1] <= g.bbox[3]);
  }
}
console.log("✓ mapa zatvorenih ulica: spremljene mape se učitavaju");
// --- nadzor izvora
{
  const { updateHealth, SOURCES } = await import("../lib/health.mjs");
  const ok = Object.fromEntries(SOURCES.map((s) => [s.id, { n: 5, err: null }]));
  let st = null, all = [];
  const run = (over, h) => { const r = updateHealth(st, { ...ok, ...over }, new Date(Date.UTC(2026, 11, 3, h))); st = r.health; all.push(...r.alerts); return r; };
  run({}, 0); assert.ok(st.ok);
  run({ "bvk-kvarovi": { n: 0, err: "BVK kvarovi: 503" } }, 1);
  run({ "bvk-kvarovi": { n: 0, err: "BVK kvarovi: 503" } }, 2);
  assert.equal(all.length, 0, "dve greške još nisu pad");
  run({ "bvk-kvarovi": { n: 0, err: "BVK kvarovi: 503" } }, 3);
  assert.equal(all.length, 1); assert.equal(all[0].kind, "down"); assert.ok(!st.ok);
  run({ "bvk-kvarovi": { n: 0, err: "BVK kvarovi: 503" } }, 4);
  assert.equal(all.length, 1, "isto upozorenje se ne šalje ponovo");
  assert.equal(st.sources["bvk-kvarovi"].since, new Date(Date.UTC(2026, 11, 3, 3)).toISOString());
  run({}, 5); assert.equal(all.length, 2); assert.equal(all[1].kind, "up"); assert.ok(st.ok);
  // prazan izvor bez greške nije pao: "Radi, nema novih objava" (sivo), bez upozorenja
  for (let h = 6; h < 90; h++) run({ "eds-bg": { n: 0, err: null }, "bvk-planirani": { n: 0, err: null } }, h);
  assert.equal(all.length, 2, "prazan izvor ne šalje upozorenje");
  assert.ok(!st.sources["bvk-planirani"].down && st.sources["bvk-planirani"].quiet && st.ok);
  writeFileSync(new URL("../test/fixtures/health-sample.json", import.meta.url), JSON.stringify(st));
  console.log("✓ nadzor izvora: upozorenje samo posle 3 greške, prazan izvor je siv");
}
// --- prepoznavanje ulice u drugom padežu
{
  const { matches } = await import("../lib/history.mjs");
  assert.ok(matches({ o: "Palilula", u: "U Višnjičkoj ulici, na delu od Vojvode Micka Krstića" }, "Višnjička"));
  assert.ok(matches({ o: "Novi Sad", u: "Radovi na Bulevaru oslobođenja" }, "Bulevar oslobođenja"));
  assert.ok(matches({ o: "Zvezdara", u: "Đevđelijskoj od Tršćanske" }, "Đevđelijska 12"));
  assert.ok(!matches({ o: "Zemun", u: "Karamatina 7" }, "Višnjička"));
  console.log("✓ ulica se prepoznaje i u drugom padežu (Višnjička → Višnjičkoj ulici)");
}
// --- dugački EDS spiskovi adresa
{
  const { createRequire } = await import("node:module");
  createRequire(import.meta.url)("../public/addr.js");
  const A = globalThis.Addr;
  const u = "M.Mil. 6 deo 1 prol: bb, M.Milenkovića 10 deo: 2-14,20-22, naselje Pećani: Blagoja Rankovića: bb,2-20,26,30,1-17,21-21a, Ivka Milosavljevića: bb,4,8-12,18-20,26-50,54-64,1-13c,17, naselje Velika Moštanica: Dobrivoja Jovanovića: 2-42,3-21, Dobrivoja Jovanovića 1. prilaz: 4a-16, Milovana Milenkovića: bb,2-12";
  const g = A.parse(u);
  assert.deepEqual(g.map((x) => x.naselje), ["", "Pećani", "Velika Moštanica"]);
  assert.equal(g[0].streets[0].name, "Milovana Milenkovića", "skraćenica M.Mil. je raspisana");
  assert.equal(g[0].streets[0].parts.length, 2);
  assert.equal(g[2].streets[0].parts[1].label, "1. prilaz");
  assert.ok(A.covers("26-50", "30") && !A.covers("26-50", "31") && A.covers("1-13c,17", "13") && !A.covers("1-13c,17", "15"));
  assert.equal(A.parse("Ul. Kamenička"), null);
  const { matches } = await import("../lib/history.mjs");
  const x = { o: "Čukarica", u };
  assert.ok(matches(x, "Ivka Milosavljevića 30"));
  assert.ok(!matches(x, "Ivka Milosavljevića 31"), "parna strana 26-50 ne obuhvata 31");
  assert.ok(matches(x, "Ivka Milosavljevića"));
  assert.ok(matches(x, "Milovana Milenkovića 10"));
  console.log("✓ EDS spisak adresa: naselja, raspisane skraćenice, provera kućnog broja (parna/neparna strana)");
}
// --- istorija ulice u brojkama
{
  const { countFor, hoursOf } = await import("../lib/history.mjs");
  assert.equal(hoursOf("09:00–14:00"), 5); assert.equal(hoursOf("08:30 - 12:00"), 3.5); assert.equal(hoursOf("od 10h"), null);
  const days = [
    { date: "2026-11-20", items: [{ date: "2026-11-20", k: "e", o: "Zvezdara", t: "09:00–14:00", u: "Dimitrija Tucovića 10-20" }, { date: "2026-11-20", k: "e", o: "Zvezdara", t: "09:00–14:00", u: "Dimitrija Tucovića 30-40" }] },
    { date: "2026-11-25", items: [{ date: "2026-11-25", k: "w", o: "Zvezdara", t: "08:00–11:30", u: "Dimitrija Tucovića" }, { date: "2026-11-25", k: "e", o: "Zemun", t: "09:00–13:00", u: "Glavna 3" }] },
  ];
  const r = countFor(days, "Dimitrija Tucovića", { from: "2026-11-01" });
  assert.equal(r.total, 2, "isto isključenje na dva dela ulice se broji jednom");
  assert.deepEqual(r.hours, { e: 5, w: 3.5, h: 0 });
  assert.equal(r.days, 2);
  console.log("✓ istorija ulice: broj isključenja i ukupno sati, bez duplikata");
}
// --- zaglavlja zahteva moraju biti ASCII (slovo „š“ u user-agent-u je oborilo sve izvore na Netlify-ju)
{
  for (const f of ["../lib/scrape.mjs", "../lib/geo.mjs"]) {
    const s = readFileSync(new URL(f, import.meta.url), "utf8");
    for (const m of s.matchAll(/"user-agent":\s*"([^"]*)"|const UA = "([^"]*)"/g)) {
      const v = m[1] || m[2];
      assert.ok(/^[\x20-\x7e]*$/.test(v), "user-agent mora biti ASCII: " + v);
      new Request("https://example.rs", { headers: { "user-agent": v } });
    }
  }
  console.log("✓ zaglavlja zahteva su ASCII");
}

// ulica upisana bez kvačica i skraćeno ime u objavi
{
  const { matches } = await import("../lib/history.mjs");
  const x = { o: "Zvezdara", u: "D. Vasića 5-15, Dragiše Mašina 2", k: "e", date: "2026-12-06" };
  const y = { o: "Zvezdara", u: "Dragiše Vasića: 3-9", k: "e", date: "2026-12-06" };
  const z = { o: "Zvezdara", u: "Vasića Đurđa 3", k: "e", date: "2026-12-06" };
  const ok = matches(x, "dragise vasica") && matches(y, "dragise vasica") && matches(y, "Драгише Васића") && !matches(z, "dragise vasica");
  if (!ok) { console.error("✗ ulica bez kvačica / skraćeno ime", matches(x, "dragise vasica"), matches(y, "dragise vasica"), matches(z, "dragise vasica")); process.exitCode = 1; }
  else console.log("✓ ulica bez kvačica i skraćeno ime (D. Vasića)");
}

// --- BVK planirani: prazna stranica, promenjen izgled, stara kopija
{
  assert.deepEqual(parseBvkPlanirani('<section class="av_toggle_section" data-title="Нема планираних радова на водоводној мрежи"><div class="toggle_content">x</div></section>'), [], "\"Nema planiranih radova\" je ispravno prazno");
  assert.throws(() => parseBvkPlanirani("<html><body><p>Nova stranica</p></body></html>"), /nepoznat izgled/);
  assert.throws(() => parseBvkPlanirani(readFileSync(new URL("fixtures/bvk-planirani.html", here), "utf8"), new Date("2027-01-20T10:00:00Z")), /stara kopija/);
  console.log("✓ BVK planirani: prazno je u redu, promenjen izgled i stara kopija su greška");
}
// --- server: bez prošlih stavki i bez smeća iz teksta
{
  const { cleanItem, isCurrent } = await import("../lib/scrape.mjs");
  const x = cleanItem({ k: "r", date: "2026-11-14", to: "2026-12-16", u: "Radovi", n: "Vaš pregledač ne podržava audio element Slušaj vest Radovi podrazumevaju zauzeće" });
  assert.equal(x.n, "Radovi podrazumevaju zauzeće");
  assert.ok(!isCurrent(x, "2026-12-19") && isCurrent(x, "2026-12-16") && isCurrent({ date: "2026-12-19" }, "2026-12-19"));
  assert.ok(!("n" in cleanItem({ u: "a", n: "Slušaj vest" })));
  console.log("✓ server: prošle stavke i smeće iz teksta se izbacuju");
}
// --- prazni dani i padeži
{
  await import("../public/sr.js");
  const SR = globalThis.SR;
  assert.equal(SR.acc("Zvezdara"), "Zvezdaru");
  assert.equal(SR.acc("Vračar"), "Vračar");
  assert.equal(SR.acc("Novi Beograd"), "Novi Beograd");
  assert.equal(SR.acc("Palilula"), "Palilulu");
  assert.equal(SR.acc("Bačka Palanka"), "Bačku Palanku");
  assert.equal(SR.acc("Sremski Karlovci"), "Sremske Karlovce");
  assert.equal(SR.acc("Užice"), "Užice");
  const L = SR.emptyLine({ kind: "e", day: "2026-12-19", today: "2026-12-19", city: "bg", next: { date: "2026-12-21", o: "Zvezdara", t: "08:30–14:00" } });
  assert.equal(L.text + " " + L.next, "Danas nema planiranih isključenja struje u Beogradu. Sledeće: pon 21. 12, Zvezdara 08:30–14:00");
  assert.equal(SR.emptyLine({ kind: "w", day: "2026-12-20", today: "2026-12-19", city: "bg", o: "Zvezdara" }).text, "Sutra nema najavljenih isključenja vode za Zvezdaru.");
  assert.equal(SR.emptyLine({ kind: "h", day: "2026-12-21", today: "2026-12-19", city: "bg", o: "Vračar" }).text, "U ponedeljak 21. 12. nema najavljenih prekida grejanja za Vračar.");
  assert.equal(SR.emptyLine({ kind: "r", day: "2026-12-19", today: "2026-12-19", city: "ns", next: null }).next, "");
  console.log("✓ prazni dani: tekst i padeži (za Zvezdaru, za Vračar, Sledeće: pon 21. 12)");
}
// --- prijave komšija: upozorenje posle troje ljudi za 15 minuta, "vratilo se" i koliko kvar traje
{
  const { crowdAlert, crowdMessage, durationSample, addSample, typical } = await import("../lib/crowd.mjs");
  const { clusterKey, summarize } = await import("../lib/reports.mjs");
  const T0 = Date.UTC(2026, 11, 20, 18, 0);
  const rep = (who, min, extra = {}) => ({ k: "e", c: "bg", o: "Zvezdara", u: "Mirijevski venac " + (10 + min), t: T0 + min * 60e3, who, ...extra });
  const key = clusterKey(rep("a", 0));
  const four = ["a", "b", "c", "d"].map((w, i) => rep(w, i)), two = four.slice(0, 2);
  assert.equal(crowdAlert(two, key, T0 + 5 * 60e3), null, "dvoje još nije dovoljno");
  assert.equal(crowdAlert([...two, rep("a", 5)], key, T0 + 6 * 60e3), null, "isti čovek dvaput se ne broji");
  assert.deepEqual(crowdAlert([...two, rep("e", 5)], key, T0 + 6 * 60e3), { n: 3 });
  assert.equal(crowdAlert([...two, rep("e", 30)], key, T0 + 31 * 60e3), null, "prijave starije od 15 minuta se ne broje");
  const ip = (p, i) => rep("ista-mreza", i, { p });
  assert.equal(crowdAlert([ip("x", 0), ip("y", 1), ip("z", 2)], key, T0 + 5 * 60e3), null, "sa iste mreže najviše dvoje");
  assert.deepEqual(crowdAlert([ip("x", 0), ip("y", 1), rep("b", 2)], key, T0 + 5 * 60e3), { n: 3 }, "dvoje sa iste mreže i treći sa druge");
  const m = crowdMessage({ k: "e", c: "bg", o: "Zvezdara", u: "Mirijevski venac" }, 3);
  assert.equal(m.title, "Komšije javljaju: nema struje");
  assert.match(m.body, /^Mirijevski venac, Zvezdara: 3 prijave u poslednjih 15 minuta/);
  const withBack = [...four, rep("e", 95, { b: 1 })];
  assert.equal(durationSample(withBack, key, T0 + 95 * 60e3), 95, "od prve prijave do \"vratilo se\"");
  assert.equal(durationSample(withBack, key, T0 + 4 * 60e3), null, "kraće od 10 minuta nije pravi kvar");
  const s = summarize(withBack, T0 + 96 * 60e3)[0];
  assert.deepEqual([s.n, s.back, s.u], [4, 1, "Mirijevski venac"]);
  let dur = {};
  for (const x of [80, 120, 95]) dur = addSample(dur, { k: "e", c: "bg", o: "Zvezdara" }, x);
  assert.deepEqual(typical(dur), { "e|bg|zvezdara": { min: 95, n: 3 }, "e|bg": { min: 95, n: 3 } });
  assert.deepEqual(typical(addSample({}, { k: "w", c: "bg", o: "Vračar" }, 60)), {}, "jedan slučaj nije dovoljan za procenu");
  console.log("✓ prijave komšija: upozorenje posle troje ljudi, vratilo se, uobičajeno trajanje");
}
// --- ocena ulice
{
  const { streetScore } = await import("../lib/score.mjs");
  assert.deepEqual(streetScore({ faults: 0, planned: 0, hours: {} }), { grade: 5, word: "odličan", points: 0 });
  assert.equal(streetScore({ faults: 1, planned: 1, hours: { e: 5 } }).grade, 4);
  assert.equal(streetScore({ faults: 2, planned: 2, hours: { e: 6, w: 6 } }).grade, 3);
  assert.equal(streetScore({ faults: 6, planned: 2, hours: { e: 12 } }).grade, 1);
  const { countFor } = await import("../lib/history.mjs");
  const r = countFor([{ date: "2026-12-10", items: [{ date: "2026-12-10", k: "w", s: "k", o: "Zvezdara", t: "do 15:00", u: "Mirijevski venac 29" }, { date: "2026-12-10", k: "e", o: "Zvezdara", t: "09:00–14:00", u: "Mirijevski venac 1-40" }] }], "Mirijevski venac");
  assert.deepEqual([r.faults, r.planned], [1, 1]);
  console.log("✓ ocena ulice: kvar dvostruko, planirano jednom, sati bez struje/vode");
}
// --- gde najčešće puca: samo kvarovi, isti kvar više dana jednom, nepoznata opština se preskače
{
  const { topFaults } = await import("../lib/top.mjs");
  const k = (date, kk, o, u, extra = {}) => ({ date, k: kk, s: "k", c: "bg", o, u, ...extra });
  const t = topFaults([
    { date: "2026-12-01", items: [k("2026-12-01", "w", "Zvezdara", "Mirijevski venac 29"), k("2026-12-01", "h", "Zvezdara", "Ustanička 10"), k("2026-12-01", "w", "Vračar", "Njegoševa 4"), k("2026-12-01", "h", "Beograd", "Nepoznata 1"), { date: "2026-12-01", k: "e", c: "bg", o: "Zvezdara", u: "Planirano 1" }] },
    { date: "2026-12-02", items: [k("2026-12-02", "w", "Zvezdara", "Mirijevski venac 29"), k("2026-12-02", "w", "Vračar", "Krunska 2"), k("2026-12-02", "w", "Novi Sad", "Pionirska", { c: "ns" })] },
  ]);
  assert.deepEqual(t.bg.map((x) => [x.o, x.n]), [["Vračar", 2], ["Zvezdara", 2]]);
  assert.deepEqual(t.bg[1].k, { w: 1, h: 1 });
  assert.deepEqual(t.ns.map((x) => x.o), ["Novi Sad"]);
  console.log("✓ gde najčešće puca: samo kvarovi, bez duplikata, bez nepoznate opštine");
}
await import("./ulice.mjs");

await import("./gradovi.mjs");
await import("./beograd.mjs");
