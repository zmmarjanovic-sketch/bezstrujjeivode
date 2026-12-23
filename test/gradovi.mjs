// Vodovodi i toplane ostalih gradova, Srbijagas, upozorenja na vreme: provera na sačuvanim pravim objavama.
// node test/gradovi.mjs --upisi  → posle namerne izmene čitača upiši novi očekivani rezultat (pa ga pregledaj)
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { CITY_SOURCES } from "../lib/gradovi.mjs";
import { SOURCES, updateHealth, downPlaces } from "../lib/health.mjs";
import { cleanItem, keepFailed } from "../lib/scrape.mjs";
import { mergeDay, countFor, faults } from "../lib/history.mjs";
import { topFaults, weekOf } from "../lib/top.mjs";
import { pickNotifications } from "../lib/notify.mjs";
import { parseMeteo } from "../lib/vreme.mjs";
import "../public/addr.js";
import "../public/sr.js";
import "../public/vreme.js";
const { Addr, SR, Vreme } = globalThis;

const dir = new URL("./fixtures/gradovi/", import.meta.url), F = (f) => readFileSync(new URL(f, dir), "utf8");
const S = Object.fromEntries(CITY_SOURCES.map((s) => [s.id, s]));
const FILE = { "vik-ni": "ni.json", "vik-kg": "kg.json", "vik-ks": "ks.json", "vik-pa": "pa.json", "vik-zr": "zr.json", "vik-va": "va.json", "vik-vr": "vr.json", "vik-le": "le.html", "vik-ja": "ja.json", "vik-po": "po.html", "vik-sm": "sm.json", "vik-so": "so.html", "vik-in": "in.json", "vik-ki": "ki.json", "vik-ca": "ca.json", "vik-bo": "bo.json", "top-ks": "tk.json", "top-pa": "tp.json", gas: "ga.json" };
const got = {};
for (const [id, f] of Object.entries(FILE)) got[id] = S[id].parse(F(f));
got["vik-ue"] = await S["vik-ue"].follow(F("ue-lista.html"), async (l) => (/17.12/.test(l) ? F("ue.html") : ""), "2026-12-16");
got["top-bo"] = await S["top-bo"].follow(F("tb-lista.html"), async () => F("tb.html"), "2026-12-11");
assert.deepEqual(Object.keys(got).sort(), CITY_SOURCES.map((s) => s.id).sort(), "svaki izvor ima primer");

const line = (i) => `${i.date}${i.to ? ">" + i.to : ""} ${i.k}${i.s} | ${i.t} | ${i.o} | ${i.u}${i.n ? " ## " + i.n : ""}`;
const now = Object.fromEntries(Object.entries(got).map(([id, r]) => [id, r.map(cleanItem).map(line)]));
if (process.argv.includes("--upisi")) { writeFileSync(new URL("ocekivano.json", dir), JSON.stringify(now, null, 1) + "\n"); console.log("upisano"); process.exit(0); }
assert.deepEqual(now, JSON.parse(F("ocekivano.json")));

const T = /^(\d{2}:\d{2}–\d{2}:\d{2}|(do|od) \d{2}:\d{2}|do otklanjanja|tokom dana|do daljeg|do kraja radova|do \d{2}\.\d{2}\.)$/;
let n = 0;
for (const [id, r] of Object.entries(got)) for (const x of r) {
  n++;
  assert.match(x.date, /^20\d\d-\d\d-\d\d$/, id); assert.match(x.t, T, id + ": " + x.t);
  assert.ok(x.u && !/obavešt|poštovani|&\w+;|<|https?:/i.test(x.u), id + ": " + x.u); assert.match(x.src, /^https?:\/\//);
  assert.ok(x.o === "Ostala mesta" || x.o === "Beograd" || Addr.cityOf(x.o) === x.c, id + ": " + x.o);
}
console.log(`✓ vodovodi i toplane ostalih gradova: ${CITY_SOURCES.length} izvora, ${n} najava iz pravih objava`);

{ // spisak na sajtu ("pratimo / ne pratimo") i stanje izvora prate CITY_SOURCES
  const by = (k, extra) => [...CITY_SOURCES.filter((s) => s.k === k).map((s) => s.o), ...extra].sort();
  assert.deepEqual([...SR.COVER.w.rs].sort(), by("w", ["Subotica"])); assert.deepEqual([...SR.COVER.h.rs].sort(), by("h", ["Niš"]));
  for (const s of CITY_SOURCES) assert.ok(SOURCES.some((x) => x.id === s.id), s.id);
  assert.equal(SR.gapLine("rs", "Loznica"), "Vodu i grejanje za Loznicu još ne pratimo.");
  assert.equal(SR.gapLine("rs", "Čačak"), "Grejanje za Čačak još ne pratimo."); assert.equal(SR.gapLine("rs", "Niš"), "");
  assert.equal(SR.gapLine("bg", "Zvezdara"), ""); assert.equal(SR.gapLine("bg", "Obrenovac"), "Vodu i grejanje za Obrenovac još ne pratimo.");
  assert.ok(SR.covers("e", "rs", "Loznica") && !SR.covers("w", "rs", "Loznica") && SR.covers("w", "rs", null));
  assert.equal(SR.emptyLine({ kind: "w", day: "2026-12-23", today: "2026-12-23", city: "rs" }).text, "Danas nema najavljenih isključenja vode u gradovima koje pratimo.");
  console.log("✓ gde vodu i grejanje ne pratimo, ne piše „nema isključenja“");
}
{ // izvor koji ne odgovara: najave ostaju dok važe, a sajt ne tvrdi da isključenja nema
  const y = (date, u, sid) => ({ date, k: "w", s: "k", c: "rs", o: "Niš", ogr: "Niš", t: "do 15:00", u, sid }), t = "2026-12-23";
  const d = { sources: { "vik-ni": { n: 0, err: "timeout" }, "vik-kg": { n: 1, err: null } }, items: [y(t, "Atinska", "vik-kg")], count: 1 };
  assert.equal(keepFailed(d, { items: [y(t, "Zetska", "vik-ni"), y("2026-12-22", "Juče", "vik-ni"), y(t, "Balkanska", "vik-kg")] }, t), 1);
  assert.deepEqual([d.count, d.items.map((x) => x.u).sort()], [2, ["Atinska", "Zetska"]]);
  const run = (err) => Object.fromEntries(SOURCES.map((s) => [s.id, { n: 1, err: s.id === "vik-kg" ? err : null }]));
  let h = updateHealth(null, run("403")).health; assert.deepEqual(downPlaces(h), [["w", "Kragujevac"]], "nikad nije radio");
  h = updateHealth(null, run(null)).health; h = updateHealth(h, run("500")).health; assert.deepEqual(downPlaces(h), [], "jedan promašaj nije pad");
  h = updateHealth(h, run("500")).health; h = updateHealth(h, run("500")).health; assert.deepEqual(downPlaces(h), [["w", "Kragujevac"]]);
  SR.setDown([["w", "Kragujevac"]]);
  assert.equal(SR.gapLine("rs", "Kragujevac"), "Vodu za Kragujevac sada ne možemo da proverimo, jer sajt vodovoda ne odgovara. Grejanje za Kragujevac još ne pratimo.");
  assert.ok(!SR.covers("w", "rs", "Kragujevac")); SR.setDown(undefined); assert.ok(SR.covers("w", "rs", "Kragujevac"));
  console.log("✓ izvor koji ne odgovara: stare najave ostaju dok važe, sajt to kaže");
}
{ // ceo grad bez vode, istoimena mesta, gas
  const x = (o, u, e = {}) => ({ k: "w", s: "k", c: "rs", reg: "x", ogr: o, o, date: "2026-12-23", t: "do otklanjanja", u, src: "https://x", ...e }), hit = (y, w) => Addr.look(y, w).hit;
  assert.ok(hit(x("Kikinda", "Ceo grad"), "Svetozara Miletića 5, Kikinda")); assert.ok(!hit(x("Kikinda", "Ceo grad"), "Svetozara Miletića 5, Zrenjanin"));
  assert.ok(!hit(x("Beograd", "Ceo kraj na gasnoj mreži", { k: "g", c: "bg" }), "Krunska 5, Vračar"));
  assert.ok(!hit(x("Kruševac", "Lazarevac, Bivolje"), "Lazarevac"), "selo Lazarevac kod Kruševca nije beogradska opština");
  assert.ok(hit(x("Kruševac", "Lazarevac, Bivolje"), "Bivolje, Kruševac"));
  const at = new Date("2026-12-23T09:00:00+01:00"), send = (it, w) => pickNotifications({ streets: [w], log: {} }, [it], at).messages;
  assert.equal(send(x("Niš", "Bubanjskih heroja"), "Bubanjskih heroja 12, Niš")[0].title, "Danas bez vode · do otklanjanja");
  assert.equal(send(x("Kikinda", "Ceo grad"), "Svetozara Miletića 5, Kikinda").length, 1);
  assert.equal(send(x("Kovačica", "Ceo kraj na gasnoj mreži", { k: "g" }), "Maršala Tita 5, Kovačica").length, 0);
  assert.equal(send(x("Kragujevac", "Vojvode Putnika", { k: "g", t: "09:00–14:00", s: "p", date: "2026-12-23" }), "Vojvode Putnika 5, Kragujevac")[0].title, "Danas bez gasa · 09:00–14:00");
  // gas ne ulazi u ocenu ulice ni u listu kvarova
  const D = [{ date: "2026-12-23", items: mergeDay([], [x("Niš", "Bubanjskih heroja"), x("Niš", "Bubanjskih heroja", { k: "g" })]) }];
  assert.equal(countFor(D, "Bubanjskih heroja, Niš").total, 1); assert.equal(faults(D).length, 1); assert.equal(topFaults(D).rs[0].n, 1);
  assert.deepEqual(weekOf(D, "rs", "Niš").faults, { w: 1, h: 0, e: 0 });
  console.log("✓ ceo grad bez vode javlja se svima u gradu, gas samo onima čija je ulica u objavi");
}
{ // vreme
  const j = JSON.parse(readFileSync(new URL("./fixtures/meteo.json", import.meta.url), "utf8")), at = new Date("2026-12-23T05:00:00+01:00"), a = parseMeteo(j, at);
  assert.equal(a.length, 14); assert.ok(a.every((x) => x.lv === 2)); assert.equal(a[0].ev, "Magla"); assert.equal(a[0].d, "Horizontalna vidljivost manja od 200 m");
  assert.equal(parseMeteo(j, new Date("2026-12-24T01:00:00+01:00")).length, 3, "isteklo se ne prikazuje");
  // novija objava zamenjuje staru, i kad upozorenje ukida
  const up = (lv, sent, extra = {}) => ({ alert: { msgType: "Update", status: "Actual", sent, info: [{ language: "sr-Latn", event: "Vetar Ozbiljan nivo", onset: "2026-12-23T18:00:00+01:00", expires: "2026-12-23T23:00:00+01:00", description: "Udari vetra", area: [{ geocode: [{ value: "RS003", valueName: "EMMA_ID" }] }], parameter: [{ value: lv, valueName: "awareness_level" }, { value: "1; wind", valueName: "awareness_type" }] }], ...extra } });
  const o = "3; orange; Severe", g = "1; green; Minor";
  assert.equal(parseMeteo({ warnings: [up(o, "2026-12-22T10:00:00+01:00"), up(g, "2026-12-22T12:00:00+01:00")] }, at).length, 0);
  const w = parseMeteo({ warnings: [up(g, "2026-12-22T10:00:00+01:00"), up(o, "2026-12-22T12:00:00+01:00")] }, at);
  assert.deepEqual([w[0].ev, w[0].lv], ["Vetar", 3]); assert.equal(parseMeteo({ warnings: [up(o, "2026-12-22T12:00:00+01:00", { status: "Test" })] }, at).length, 0);
  assert.equal(Vreme.forDay(w, "2026-12-23", ["RS003"])[0].h, "od 18 do 23 h"); assert.equal(Vreme.forDay(w, "2026-12-24", ["RS003"]).length, 0);
  assert.deepEqual(Vreme.forDay(a, "2026-12-23", Vreme.regions("bg")).map((x) => [x.ev, x.h, Vreme.where(x.regs)]), [["Magla", "ceo dan", "Beograd"]]);
  assert.equal(Vreme.where(Vreme.forDay(a, "2026-12-23", Vreme.regions("rs"))[0].regs), "10 oblasti");
  assert.deepEqual(Vreme.regions("ns", "Petrovaradin"), ["RS009"]);
  // svako mesto na sajtu ima svoju oblast
  for (const c of ["bg", "ns", "rs"]) for (const p of Addr.PLACES[c]) assert.equal(Vreme.regions(c, p).length, 1, p);
  console.log("✓ upozorenja na vreme: oblast za svako mesto, novija objava zamenjuje staru");
}
{ // slovne greške iz objave ne seku spisak ulica (Jagodina, 23. 12.)
  const ja = CITY_SOURCES.find((x) => x.id === "vik-ja").parse(JSON.stringify([{ date: "2026-12-23T11:41:26", link: "https://jpstandard.rs/x", title: { rendered: "ОБАВЕШТЕЊЕ" }, content: { rendered: "<p>ЈП „Стандард“ обавештава грађане да ће дана 23.12.2026.године,због радова на водоводној мрежи доћи до прекида снабдевања воде у насељу Кајсијар, и у ули. Милана Мијалковића, Косте Абрашевића, Карђорђева као и у околним улицамау периоду од 11:45 часова до завршетка радова.</p>" } }]));
  assert.deepEqual([ja.length, ja[0].t, /Milana Mijalkovića, Koste Abraševića/.test(ja[0].u)], [1, "od 11:45", true]);
}
