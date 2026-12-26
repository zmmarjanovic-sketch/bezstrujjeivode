// Dodatni izvori za Beograd na sačuvanim pravim stranama (23. 12. 2026).
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import * as B from "../lib/beograd.mjs";
import { parseBeoKvarovi, parseBgSaobracaj, isCurrent, keepFailed } from "../lib/scrape.mjs";
import { SOURCES, updateHealth } from "../lib/health.mjs";
import { pickNotifications } from "../lib/notify.mjs";
import "../public/sr.js";
const { SR } = globalThis;
const R = (f) => readFileSync(new URL("./fixtures/" + f, import.meta.url), "utf8"), F = (f) => R("beograd/" + f), T = "2026-12-23";
B.setUlice(JSON.parse(readFileSync(new URL("../public/data/ulice.json", import.meta.url), "utf8")));
const next = (d, n = 1) => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const on = (x, d) => (x.to ? x.date <= d && d <= x.to : x.date === d); // isto pravilo kao na sajtu

const pages = JSON.parse(F("bgp-strane.json")), list = B.parseBgpList(F("bgp-lista.html")), det = Object.fromEntries(Object.entries(pages).map(([id, h]) => [id, { det: B.parseBgpText(h.slice(h.indexOf('class="editor"'), h.indexOf("Зона радова") + 1 || undefined)) }]));
const bgp = B.bgpItems(list, det, T), by = (id) => bgp.find((x) => x.src.endsWith("/" + id));
{ // Sekretarijat za javni prevoz
  assert.equal(list.length, 21); assert.deepEqual([list[0].id, list[0].from, list[0].to, list[0].lines.length], ["1174", "2026-12-22", "2026-12-27", 15]);
  const pick = (id) => { const x = by(id); return [x.o, x.date, x.to, x.u, x.n]; };
  assert.deepEqual(pick(1174), ["Novi Beograd", "2026-12-22", "2026-12-27", "Radovi u ulici Bulevar Mihajla Pupina, faza 3", "Od ugla sa ulicom Džona Kenedija do kružnog toka GO Novi Beograd, zatvoreno za saobraćaj. Linije 17, 73, 81, 82, 83, 85, 88, 610, 611, 81L i još 5"]);
  assert.deepEqual(pick(1167), ["Savski Venac", "2026-12-17", "2027-06-01", "Radovi na izgradnji Bulevara Patrijarha Pavla, 1. etapa", "Topčiderska: od ugla sa ulicom Bulevar Patrijarha Pavla do ugla sa ulicom Gardijska, zatvoreno za saobraćaj. Linija 3A"]);
  assert.deepEqual(pick(1143).slice(3), ["Radovi na izgradnji fekalne i kišne kanalizacije u ulici Autoput za Zagreb", "Autoput za Zagreb: od Rajkove ulice prema Stopićevoj, zatvoreno za saobraćaj. Linija 76"]);
  const o = Object.fromEntries(bgp.map((x) => [x.src.split("/").pop(), x.o]));
  for (const [id, p] of Object.entries({ 962: "Zemun", 1156: "Novi Beograd", 1151: "Čukarica", 1160: "Surčin", 1133: "Novi Beograd", 1121: "Obrenovac", 1119: "Zemun", 1109: "Mladenovac", 1090: "Surčin", 996: "Novi Beograd", 951: "Palilula", 1073: "Obrenovac" })) assert.equal(o[id], p, id);
  assert.equal(by(1159).ng, 1, "Karađorđeva postoji u više opština: ne pogađamo"); assert.equal(o[649], "Savski Venac");
  for (const id of [1159, 1094, 617]) assert.equal(o[id], "Beograd", id + ": bez sigurne opštine ide u „Beograd, ostalo“");
  assert.equal(SR.placeLabel(by(617)), "Beograd, ostalo"); assert.deepEqual(["Zemun", "Beograd, ostalo", "Čukarica"].sort(SR.byPlace), ["Čukarica", "Zemun", "Beograd, ostalo"]);
  for (const x of bgp) assert.ok(!/[Ѐ-ӿ]|undefined|<|&\w+;/.test(x.u + x.n), x.u);
  assert.throws(() => B.parseBgpList("<html>Održavanje</html>"), /promenjen izgled/);
  // vrsta: manifestacije i protesti ne ulaze
  const row = F("bgp-lista.html").match(/<tr class="aktuelne_izmene"[\s\S]*?<\/tr>/)[0].replace(/(?:<td[^>]*>\s*)Радови(?=\s*<\/td>)/, (m) => m.replace("Радови", "Манифестације")).replace(/током извођења радова/g, "током манифестације");
  assert.equal(B.parseBgpList(row).length, 0);
  console.log("✓ Sekretarijat za javni prevoz: 21 izmena sa deonicom, linijama i opštinom");
}
{ // rad od više dana vidi se svakog dana između početka i kraja, i nijednog drugog
  const x = by(1174); for (let d = "2026-12-19", n = 0; n < 12; d = next(d), n++) assert.equal(on(x, d), d >= "2026-12-22" && d <= "2026-12-27", d);
  const y = by(1167); for (let d = "2026-12-17", n = 0; n < 167; d = next(d), n++) assert.ok(on(y, d) && isCurrent(y, d), d);
  assert.ok(!on(y, "2027-06-02") && !isCurrent(y, "2027-06-02"));
  assert.equal(SR.timeText(y, T), "u toku do 1. 6. 2027."); assert.equal(SR.timeText(x, "2026-12-20"), "od 22. 12. do 27. 12. 2026."); assert.equal(SR.timeText({ t: "08:00–15:00" }, T), "08:00–15:00");
  assert.equal(B.bgpItems(list, det, "2026-12-28").some((z) => z.src.endsWith("/1174")), false);
  console.log("✓ rad od više dana prikazuje se svakog dana u svom periodu");
}
{ // spisak najviše dvaput dnevno; tekst i tačna lokacija svih izmena stižu sa te jedne strane
  const S = F("bgp-spisak.html"), st = {}, asked = []; let fail = false;
  const get = async (u) => { asked.push(u); if (fail) throw new Error("500"); return S; };
  const h0 = Date.parse("2026-12-26T05:00:00+01:00"), run = (h) => B.refreshBgp(st, get, { now: h0 + h * 36e5 });
  let last; for (let h = 0; h < 19; h++) last = await run(h);
  assert.deepEqual(asked, [B.BGP_LIST, B.BGP_LIST], "dva čitanja u 19 sati, bez otvaranja pojedinačnih strana"); assert.equal(last.length, 22);
  const m = (id) => last.find((x) => x.src.endsWith("/" + id));
  assert.ok(last.every((x) => x.m && x.m.p[0] > 20 && x.m.p[1] > 44), "svaka izmena ima mesto na mapi"); assert.equal(last.filter((x) => x.m.z).length, 12);
  assert.deepEqual([m(1090).m.n, m(1090).m.a, m(1090).m.b], [["Vojvođanska"], "Hajduk Veljkova", "Šekspirova"]); assert.deepEqual(m(1175).m.n, ["Surčinska", "Vojvođanska"]);
  assert.equal(m(1175).u, "Radovi u ulicama Surčinska i Vojvođanska"); assert.match(m(649).n, /„Savski trg“/); assert.ok(!last.some((x) => /&\w+|undefined|[Ѐ-ӿ]/.test(x.u + x.n)));
  fail = true; await assert.rejects(run(30)); await assert.rejects(run(31)); assert.equal(st.list.length, 22, "neuspeh ne briše spisak"); fail = false; assert.equal((await run(32)).length, 22);
  assert.throws(() => B.parseBgpMap("<table></table>"), /promenjen izgled/);
  // staro stanje iz prethodne verzije (bez mape) čita spisak odmah
  const old = { at: h0, list: st.list, det: {} }; asked.length = 0; await B.refreshBgp(old, get, { now: h0 + 36e5 }); assert.equal(asked.length, 1); assert.equal(old.det, undefined);
  console.log("✓ bgprevoz.rs: jedna strana dvaput dnevno daje tekst i mesto svih radova");
}
{ // mapa: crta se deonica sa radovima, ne cela ulica
  await import("../public/streetmap.js"); const SM = globalThis.StreetMap, W = JSON.parse(F("mapa-ulice.json")), it = B.bgpItems(B.parseBgpList(F("bgp-spisak.html")), B.parseBgpMap(F("bgp-spisak.html")), "2026-12-26");
  const len = (l) => l.slice(1).reduce((s, q, i) => s + Math.hypot((q[0] - l[i][0]) * 78900, (q[1] - l[i][1]) * 111200), 0);
  const draw = (id) => { const x = it.find((y) => y.m.id === id), ways = SM.toWays(W[id].map(([h, n, l, g]) => ({ tags: h[0] === "~" ? { waterway: h.slice(1), name: n } : { highway: h, name: n, "name:sr-Latn": l }, geometry: g.map(([lon, lat]) => ({ lon, lat })) }))); return SM.shape(JSON.parse(JSON.stringify(SM.zoneFrom(ways, x.m)))); };
  const a = draw("1090"), b = draw("1133"), c = draw("1156");
  assert.ok(len(a.lines[0]) > 480 && len(a.lines[0]) < 600, "od Hajduk Veljkove do Šekspirove ~540 m, ne svih 6 km Vojvođanske"); assert.ok(len(b.lines[0]) > 250 && len(b.lines[0]) < 320);
  assert.equal(c.lines.length, 0, "kad se drugi kraj ne zna, stoji samo mesto radova"); assert.ok(c.p && a.around.length > 20);
  assert.deepEqual(["Bulevar Mihajla Pupina"], SM.streetNames("Radovi u ulici Bulevar Mihajla Pupina, faza 4")); assert.deepEqual(["Gola bara"], SM.streetNames("Oštećenje mosta iznad kanala u Ulici Gola bara u naselju Ušće"));
  console.log("✓ mapa radova: samo deonica između dve ulice");
}
{ // sklopljena opština: brojevi po vrsti i imena ulica
  const g = SR.groupSum([{ k: "e", u: "Naselje Dobanovci: Autoput Bg-Šid: bb, Dušanova: 140-142" }, { k: "w", u: "Cara Lazara 1 – Naselje Gaj" }, { k: "r", u: "Radovi u ulici Banatska" }, { k: "h", u: "Radovi na toplovodu: u Nušićevoj ulici 10" }]);
  assert.deepEqual(g.counts.map((c) => c.k + c.n), ["e1", "w1", "h1", "r1"]); assert.deepEqual(g.names, ["Autoput Bg-Šid, Dušanova", "Cara Lazara 1", "Banatska"]); assert.equal(g.more, 1);
  console.log("✓ sklopljena opština kaže šta je unutra");
}
{ // Putevi Srbije
  const P = B.parsePutevi(F("putevi.html"), T), f = (r) => P.find((x) => r.test(x.u));
  assert.equal(P.length, 6); assert.ok(!P.some((x) => /Palanke|Gazela/.test(x.u)), "Bačka Palanka i stalna zabrana za kamione ne ulaze");
  const m = f(/Pančevački most/); assert.deepEqual([m.o, m.date, m.to, m.n], ["Palilula", "2026-12-15", "2026-12-31", "Zauzeta saobraćajna traka. Radi se noću, od 21 do 5 h, osim nekih dana"]);
  const k = f(/Kruševica/); assert.deepEqual([k.o, k.date, k.to, k.n], ["Lazarevac", "2026-08-31", "2026-12-26", "Zatvoreno za saobraćaj"]);
  const e = f(/EKSPO/); assert.deepEqual([e.o, e.date, e.op, SR.timeText(e, T)], ["Surčin", "2026-12-17", 1, "u toku"]); assert.ok(on(e, T) && on(e, next(T, 3)));
  assert.equal(B.parsePutevi(F("putevi.html"), "2026-12-27").some((x) => /Kruševica/.test(x.u)), false, "posle kraja nestaje");
  // strana od 26. 12: zatvaranje u jednom smeru, „Danas, … do 11.00 časova“, dve zatvorene trake
  const Q = B.parsePutevi(F("putevi-2612.html"), "2026-12-26"), q = (r) => Q.find((x) => r.test(x.u)), bu = q(/Barič/), ub = q(/petlja Ub/), av = q(/Avala/);
  assert.deepEqual([bu.o, bu.date, bu.to, bu.t, bu.n], ["Obrenovac", "2026-12-26", undefined, "07:00–19:00", "Zatvoreno u smeru Obrenovac – Beograd"]); assert.ok(/Barič – Umka u smeru Obrenovac – Beograd$/.test(bu.u));
  assert.deepEqual([ub.to, ub.t, ub.n], [undefined, "do 11:00", "Zauzete dve saobraćajne trake"]);
  assert.deepEqual([av.date, av.t], ["2026-12-28", "09:30–15:00"]); assert.equal(q(/Pančevački/).m.id, "pancevacki-most");
  const one = B.parsePutevi(`<dl><dt><a><img src='/images/znaci/radovi.png'/>23.12.2026.Radovi na državnom putu I A reda broj 1, petlja Bubanj potok - petlja Mali Požarevac</a></dt><dd>24.12.2026. godine, u periodu od 9 do 16 časova izvodiće se radovi.</dd></dl>`, T)[0];
  assert.deepEqual([one.o, one.date, one.to, one.t], ["Voždovac", "2026-12-24", undefined, "09:00–16:00"]);
  assert.throws(() => B.parsePutevi("<html></html>", T), /promenjen izgled/);
  console.log("✓ Putevi Srbije: samo okolina Beograda, sa datumima i satima");
}
{ // isti radovi iz više izvora idu jednom
  const s = (id, a) => a.map((x) => ({ ...x, sid: id })), old = [{ k: "r", c: "bg", o: "Novi Beograd", date: "2026-11-17", to: "2026-12-31", t: "do 31.12.", u: "Radovi u Jurija Gagarina ulici" }, { k: "r", c: "bg", o: "Surčin", date: "2027-09-10", to: "2027-09-12", t: "", u: "Radovi u Vojvođanskoj ulici" }, { k: "r", c: "bg", o: "Vračar", date: T, to: T, t: "", u: "Radovi u Krunskoj ulici" }];
  const all = B.dedupeRadovi([...s("bg-saobracaj", old), ...s("bg-prevoz", bgp), ...s("putevi", B.parsePutevi(F("putevi.html"), T)), { sid: "eds-bg", k: "e", u: "Jurija Gagarina 5", date: T }]);
  const left = (id) => all.filter((x) => x.sid === id).map((x) => x.u);
  assert.equal(left("bg-prevoz").length, 21); assert.deepEqual(left("bg-saobracaj"), ["Radovi u Vojvođanskoj ulici", "Radovi u Krunskoj ulici"], "ista ulica u istom periodu ispada, u drugom ostaje");
  assert.equal(left("putevi").length, 4, "put IIA-147 kroz Mladenovac i IM12 kod aerodroma već su kod Sekretarijata"); assert.equal(left("eds-bg").length, 1);
  // pravi članak sa beograd.rs o istoj ulici
  const art = parseBgSaobracaj(R("bg-saobracaj-surcinska.html"), "https://x"); if (art.length && art[0].to >= "2026-10-12") assert.equal(B.dedupeRadovi([...s("bg-saobracaj", art), ...s("bg-prevoz", bgp)]).length, 21);
  console.log("✓ isti radovi iz više izvora prikazuju se jednom");
}
{ // Beogradske elektrane: poslednji izveštaj važi dok ne stigne noviji
  const h = F("beo-kvarovi.html"), k = parseBeoKvarovi(h), d0 = B.holdReport(k, h, T), d1 = B.holdReport(k, h, "2026-12-24"), d8 = B.holdReport(k, h, "2026-12-31");
  assert.equal(d0.length, 9); assert.deepEqual([d0[0].date, d0[0].as, d0[0].old], [T, "23. 12. u 7:37", undefined]);
  assert.deepEqual([d1.length, d1[0].date, d1[0].as, d1[0].old], [9, "2026-12-24", "23. 12. u 7:37", 1]); assert.ok(isCurrent(d1[0], "2026-12-24")); assert.equal(d8.length, 0);
  const dd = (day) => { const d = { sources: { "beo-elektrane": { n: 0, err: "x" } }, items: [], count: 0 }; return [keepFailed(d, { items: d0.map((x) => ({ ...x, sid: "beo-elektrane" })) }, day), d.items[0]?.date]; };
  assert.deepEqual(dd("2026-12-24"), [9, "2026-12-24"], "i kad sajt toplane ne odgovori posle ponoći"); assert.equal(dd("2027-01-02")[0], 0);
  const t = B.parseToplovod(F("beo-toplovod.html"), T);
  assert.deepEqual(t.map((x) => [x.o, x.u]), [["Zemun", "Radovi na toplovodu: duž Ulice Teodora Hercla"], ["Zemun", "Radovi na toplovodu: u Ulici Jovana Miodragovića 21"], ["Voždovac", "Radovi na toplovodu: u Mitrovdanskoj ulici"], ["Stari Grad", "Radovi na toplovodu: u Nušićevoj ulici 10"], ["Rakovica", "Radovi na toplovodu: u Patrijarha Joanikija 2"]]);
  assert.ok(t.every((x) => x.k === "h" && x.t === "radovi u toku, mogući prekidi" && x.as === "23. 12. u 8:19"));
  // jučerašnji izveštaj i mogući prekidi ne šalju obaveštenje, svež kvar šalje
  const at = new Date("2026-12-23T10:00:00+01:00"), send = (it, w) => pickNotifications({ streets: [w], log: {} }, it, at).messages.length, mk = d0.find((x) => /Makedonska/.test(x.u));
  assert.equal(send([{ ...mk, o: "Stari Grad" }], "Makedonska 32, Stari Grad"), 1); assert.equal(send([{ ...mk, o: "Stari Grad", old: 1 }], "Makedonska 32, Stari Grad"), 0); assert.equal(send(t, "Nušićeva 10, Stari Grad"), 0);
  console.log("✓ toplane: izveštaj ostaje posle ponoći sa „stanje od“, radovi na toplovodu bez uzbune");
}
{ // vesti BVK-a
  const v = (f, t) => B.parseBvkVesti(F(f), new Date(t)), a = v("bvk-rss.xml", "2026-12-06T14:00:00+01:00");
  assert.deepEqual(a.map((x) => x.o).sort(), ["Novi Beograd", "Surčin", "Zemun"]); assert.match(a[0].src, /^https:\/\/www\.bvk\.rs\/zbog-prekida/); assert.equal(a[0].as, "6. 12. u 12:55");
  assert.equal(v("bvk-rss.xml", "2026-12-06T16:00:00+01:00").length, 0, "posle vesti o normalizaciji"); assert.equal(v("bvk-rss.xml", "2026-12-23T12:00:00+01:00").length, 0, "starije od 3 dana");
  const lj = v("bvk-rss-vesti.xml", "2026-11-15T10:00:00+01:00"); assert.deepEqual([lj.length, lj[0].date, lj[0].t, lj[0].old], [1, "2026-11-15", "do 14:00", 1]); assert.equal(v("bvk-rss-vesti.xml", "2026-11-14T22:00:00+01:00")[0].t, "do daljeg");
  assert.throws(() => B.parseBvkVesti("<html></html>"), /RSS/);
  const w = { ...lj[0], sid: "bvk-vesti" }, p = { sid: "bvk-planirani", k: "w", c: "bg", o: "Voždovac", date: "2026-11-15", u: "U ulicama Ljermontova, Ustanička" };
  assert.equal(B.dedupeVesti([w, p]).length, 1); assert.equal(B.dedupeVesti([w, { ...p, u: "Krunska 5" }]).length, 2);
  console.log("✓ vesti BVK-a: tri dana, bez rešenih kvarova i bez duplikata");
}
{ // stanje izvora: ista pravila kao za ostale
  for (const id of ["bg-prevoz", "beo-toplovod", "putevi", "bvk-vesti"]) {
    assert.ok(SOURCES.some((s) => s.id === id), id);
    const run = (n, err) => Object.fromEntries(SOURCES.map((s) => [s.id, s.id === id ? { n, err } : { n: 1, err: null }])), S = (h) => h.sources[id];
    let h = updateHealth(null, run(5, null)).health; assert.ok(!S(h).down && !S(h).quiet); h = updateHealth(h, run(0, null)).health; assert.ok(S(h).quiet && !S(h).down);
    for (let i = 0; i < 3; i++) h = updateHealth(h, run(0, "500")).health; assert.ok(S(h).down && !S(h).quiet);
  }
  const d = { sources: { "bg-prevoz": { n: 0, err: "x" } }, items: [], count: 0 }; assert.equal(keepFailed(d, { items: bgp.map((x) => ({ ...x, sid: "bg-prevoz" })) }, T), 21);
  console.log("✓ novi izvori u stanju izvora");
}
