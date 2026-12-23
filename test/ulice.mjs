// Prepoznavanje ulica, obaveštenja i brojanje kvarova na stvarnim primerima iz objava (decembar 2026).
import assert from "node:assert/strict";
import "../public/addr.js";
import { faults, faultParts, countFor, mergeDay } from "../lib/history.mjs";
import { topFaults } from "../lib/top.mjs";
import { pickNotifications } from "../lib/notify.mjs";
import { streetScore } from "../lib/score.mjs";
import { fixPlace } from "../lib/place.mjs";
const A = globalThis.Addr;
const I=(u,o="Vračar",c="bg",k="e",s="p")=>({u,o,c,k,s});
const T=[
[I("Bul Kralj.Aleksandra: 92,98-122, Golsvordijeva: 29,33-33,37, Hadži-Đerina: 10-14,22-22"),{"Bulevar kralja Aleksandra":1,"Bulevar kralja Aleksandra 98, Vračar":1,"Bulevar kralja Aleksandra 97":0,"Bul. kralja Aleksandra 100, Vračar":1,"bulevar kralja aleksandra":1,"Булевар краља Александра":1,"Hadži Đerina 12":1,"Hadži-Đerina 12":1,"Hadži Đerina 13":0,"Bulevar kralja Aleksandra, Zvezdara":0,"Kralja Aleksandra":1}],
[I("Bul. Vojvode Stepe 1 – 35, Bul. Slobodana Jovanovića 37 – 43, BENZINSKA PUMPA, SEMAFOR na uglu bul. Vojvode Stepe i Bul. Slobodana Jovanovića","Novi Sad","ns"),{"Bulevar vojvode Stepe 5, Novi Sad":1,"Bulevar vojvode Stepe, Novi Sad":1,"Vojvode Stepe, Voždovac":0,"Bulevar Slobodana Jovanovića 39":1}],
[I("Bulevar Osobođenja br. 109 – 113.","Novi Sad","ns"),{"Bulevar oslobođenja, Novi Sad":1,"Bulevar oslobođenja 111, Novi Sad":1,"Bulevar oslobođenja 112, Novi Sad":0,"Bulevar oslobođenja, Voždovac":0}],
[I("Paunova 20 – Banjica, Nova 10. br.5 – Zuce","Voždovac","bg","w","k"),{"Paunova, Voždovac":1,"Paunova 100, Voždovac":1,"Nova 10, Voždovac":1}],
[I("Paunova 61 (dva ulaza) – kvar na instalacijama u ulazu 59","Voždovac","bg","h","k"),{"Nova":0,"Nova 10":0,"Paunova 61, Savski Venac":1,"Paunova, Lazarevac":0}],
[I("Kupci u ul.Miloša Obilića i Kneza Lazara","Šabac","rs"),{"Kneza Miloša":0,"Miloša Obilića":1,"Kneza Lazara, Šabac":1,"Kneza Lazara, Kraljevo":0}],
[I("Dvadesetog oktobra 3 – Meljak","Barajevo","bg","w","k"),{"20. oktobra":1,"20. oktobra 7, Barajevo":1,"Dvadesetog oktobra":1,"29. novembra":0}],
[I("Matice Srpske: 69ž-73g, Šesnaestog Oktobra: 8,3-11","Zvezdara"),{"16. oktobra 5":1,"16. oktobra 4":0,"Šesnaestog oktobra":1}],
[I("U Metohijskoj ulici, od Velimira Todorovića do Grčića Milenka, kao, u Ulici Nikole Stefanovića","Vračar","bg","w"),{"Metohijska":1,"Metohijska 5, Vračar":1,"Grčića Milenka":1,"Nikole Stefanovića":1}],
[I("Radovi u Jurija Gagarina ulici","Beograd","bg","r"),{"Jurija Gagarina, Novi Beograd":1,"Jurija Gagarina 20":1}],
[I("Radovi u Hajduk Veljkovoj ulici","Novi Sad","ns","r"),{"Hajduk Veljkova":1,"Hajduk Veljkova 3, Novi Sad":1}],
[I("M.Mil. 6 deo 1 prol: bb, M.Milenkovića 10 deo: 2-14,20-22, naselje Pećani: Ivka Milosavljevića: bb,4,8-12,26-50, Milovana Milenkovića: bb,2-12","Čukarica"),{"Milovana Milenkovića 10":1,"Ivka Milosavljevića 31":0,"Ivka Milosavljevića 30, Čukarica":1}],
[I("D. Vasića 5-15, Dragiše Mašina 2","Zvezdara"),{"dragise vasica":1,"Dragiše Vasića 7":1}],
[I("Vasića Đurđa 3","Zvezdara"),{"dragise vasica":0}],
[I("Dr Velimirovića 5 (14 objekata) – radovi u ulici Branka Ćopića 16","Zvezdara","bg","h","k"),{"Doktora Velimirovića":1,"dr Velimirovića 5":1,"Branka Ćopića":1}],
[I("Ratkovo: S.Markovića, Lenjinova, V.Karadžića, V.Stepe","Odžaci","rs"),{"Vuka Karadžića, Zemun":0,"Vuka Karadžića, Odžaci":1,"Vuka Karadžića":1,"Vojvode Stepe, Voždovac":0}],
[I("Petra Drapšina 1 – 23, 8 – 24, Trg Mladenaca 2 – 10, 1 – 7, Železnička 1, 3, Narodnih heroja 5-7","Novi Sad","ns"),{"Petra Drapšina 12":1,"Petra Drapšina 40":0,"Trg mladenaca 5":1,"Železnička 3":1,"Železnička 5":0,"Narodnih heroja 7":1}],
[I("Palisadska 1b – Žarkovo, Dobrivoja Jovanovića 3.deo br.17 – Velika Moštanica","Čukarica","bg","w","k"),{"Dobrivoja Jovanovića":1,"Palisadska":1,"Žarkovo":1}],
[I("Kosovska 3, Beogradska 14, Nova Skojevska 5"),{"Nova":0,"Gradska":0,"Beogradska 14":1,"Skojevska":0}],
[I("Krunska: 61-63f/8"),{"Krunska 62":0,"Krunska 61":1,"Krunska 63, Vračar":1}],
[I("Žička reka.","Kraljevo","rs"),{"Žička, Vračar":0,"Žička":0,"Žička reka":1}],
[I("Naselje Junkovac zaseok kod Doma.","Lazarevac"),{"Lazarevac":1,"Junkovac":1}],
[I("Višnjičkoj ulici, na delu od Vojvode Micka Krstića","Palilula","bg","w"),{"Višnjička":1,"Višnjička 90, Palilula":1,"Vojvode Micka Krstića":1}],
];
let n = 0;
for (const [x, q] of T) for (const [w, e] of Object.entries(q)) { n++; assert.equal(+A.look(x, w).hit, e, `${w} | ${x.o}: ${x.u.slice(0, 80)}`); }
console.log(`✓ ulice, primera: ${n} (cele reči, skraćenice, padeži, datumi, kućni brojevi, opština)`);

// ulica je na spisku, ali broj nije: to se kaže, a ne "ništa"
{
  const r = A.look(T[0][0], "Bulevar kralja Aleksandra 97");
  assert.deepEqual([r.hit, r.street, r.num, r.nums], [false, true, false, "92,98-122"]);
  assert.deepEqual(A.splitWatch("Krunska 62, Vračar"), { street: "Krunska", num: "62", place: "Vračar" });
  assert.deepEqual(A.splitWatch("Trg Nikole Pašića"), { street: "Trg Nikole Pašića", num: null, place: null });
}
// Lajkovac i Ljig nisu Lazarevac
{
  const x = fixPlace({ k: "e", c: "bg", o: "Lazarevac", u: "Lajkovac: naselje Radljevo, Stublenica" });
  assert.deepEqual([x.o, x.c, x.u], ["Lajkovac", "rs", "Naselje Radljevo, Stublenica"]);
  assert.equal(fixPlace({ k: "e", c: "ns", o: "Novi Sad", u: "Ledinci ; Fruškogorska" }).o, "Ledinci");
  assert.equal(fixPlace({ k: "e", c: "ns", o: "Zrenjanin", u: "Rade Končara" }).c, "rs", "Zrenjanin nije Novi Sad");
  assert.equal(fixPlace({ k: "e", c: "bg", o: "Vračar", u: "Topola: 1-5, Krunska: 2" }).o, "Vračar", "ulica sa brojevima nije mesto");
  console.log("✓ Lajkovac, Ljig i naselja oko Novog Sada idu u svoje mesto");
}
// jedna poruka po kvaru
const push = (sub, list) => { let all = []; for (const [items, iso] of list) { const r = pickNotifications(sub, items, new Date(iso)); sub.log = r.log; delete sub.sent; all.push(...r.messages); } return all; };
{
  const w = (t, u) => [{ date: "2026-12-22", k: "w", s: "k", c: "bg", o: "Zemun", t, u }];
  let m = push({ streets: ["Marka Nikolića, Zemun"] }, [[w("do 15:00", "Marka Nikolića 3"), "2026-12-22T08:00:00Z"], [w("do 15:00", "Marka Nikolića 3, Bertranda Rasela 17 – Zemun polje"), "2026-12-22T11:00:00Z"], [w("do 22:00", "Marka Nikolića 3, Bertranda Rasela 17 – Zemun polje"), "2026-12-22T13:00:00Z"], [w("do 23:00", "Marka Nikolića 3"), "2026-12-22T14:00:00Z"]]);
  assert.deepEqual(m.map((x) => x.title), ["Danas bez vode · do 15:00", "Produženo · bez vode do 22:00"], "nova adresa u istom redu nije nova poruka");
  assert.equal(m[0].body, "Zemun: Marka Nikolića 3");
  const day = (d, u = "Njegoševa 44 – kvar na kompenzatoru") => [{ date: `2026-12-${d}`, k: "h", s: "k", c: "bg", o: "Vračar", t: "do otklanjanja", u }];
  m = push({ streets: ["Njegoševa, Vračar"] }, [10, 11, 12, 14, 15].map((d) => [day(d), `2026-12-${d}T08:00:00Z`]));
  assert.equal(m.length, 1, "kvar grejanja koji traje danima: jedna poruka");
  assert.equal(push({ streets: ["Kneza Višeslava"] }, [[day(10, "Kneza Višeslava 63 – lokali bez grejanja zbog kvara u lokalu 16"), "2026-12-10T08:00:00Z"]]).length, 0, "samo lokal");
  // noć
  const s = { streets: ["Paunova, Voždovac"] }, x = [{ date: "2026-12-22", k: "w", s: "k", c: "bg", o: "Voždovac", t: "do 10:00", u: "Paunova 20 – Banjica" }];
  assert.equal(push(s, [[x, "2026-12-22T02:00:00Z"]]).length, 0, "u 3 ujutru ne šaljemo");
  assert.equal(push(s, [[x, "2026-12-22T06:00:00Z"], [x, "2026-12-22T07:00:00Z"]]).length, 1, "u 7 stiže, jednom");
  assert.equal(push({ streets: ["Paunova, Savski Venac"] }, [[x, "2026-12-22T08:00:00Z"]]).length, 0, "ista ulica u drugoj opštini");
  // planirano: veče pre, pa samo ako se vreme promeni
  const p = (t) => [{ date: "2026-12-24", k: "e", s: "p", c: "bg", o: "Vračar", t, u: "Krunska: 60-80,75, Njegoševa: 2-10" }];
  m = push({ streets: ["Krunska 62, Vračar"] }, [[p("08:30–14:00"), "2026-12-23T12:00:00Z"], [p("08:30–14:00"), "2026-12-23T18:00:00Z"], [p("08:30–14:00"), "2026-12-23T19:00:00Z"], [p("10:00–14:00"), "2026-12-24T07:00:00Z"], [p("10:00–14:00"), "2026-12-24T08:00:00Z"]]);
  assert.deepEqual(m.map((x) => x.title), ["Sutra bez struje · 08:30–14:00", "Novo vreme · danas bez struje · 10:00–14:00"]);
  assert.equal(m[0].body, "Vračar: Krunska 60–80, 75");
  assert.equal(push({ streets: ["Krunska 61, Vračar"] }, [[p("08:30–14:00"), "2026-12-23T18:00:00Z"]]).length, 0, "broj nije na spisku");
  assert.equal(push({ streets: ["Krunska, Vračar", "Krunska 62"] }, [[p("08:30–14:00"), "2026-12-23T18:00:00Z"]]).length, 1, "ista ulica upisana dvaput");
  // prelaz sa starog zapisa: ono što je već poslato ne stiže opet
  const kv = day(22)[0], old = ["2026-12-21|h|Vračar|do otklanjanja|" + kv.u, "2026-12-24|e|Vračar|08:30–14:00|" + p("08:30–14:00")[0].u];
  const sub = { streets: ["Njegoševa", "Krunska"], sent: old };
  assert.equal(push(sub, [[[kv, ...p("08:30–14:00")], "2026-12-23T18:00:00Z"]]).length, 0, "bez ponavljanja posle nadogradnje");
  console.log("✓ obaveštenja: jednom po kvaru, produženje i novo vreme jednom, tišina od 22 do 7, samo tvoja opština");
}
// brojanje: isti kvar više dana je jedan, adresa po adresa
{
  assert.deepEqual(faultParts({ k: "w", c: "bg", u: "Paunova 20 – Banjica, Nova 10. br.5 – Zuce, 7. jula 3 – Zemun" }), ["Paunova 20 – Banjica", "Nova 10. br.5 – Zuce", "7. jula 3 – Zemun"]);
  const W = (d, u) => ({ date: d, k: "w", s: "k", c: "bg", o: "Zemun", t: "do 22:00", u }), H = (d, o, u) => ({ date: d, k: "h", s: "k", c: "bg", o, t: "do otklanjanja", u });
  const day = (d, ...items) => ({ date: d, items: mergeDay([], items) });
  const days = [day("2026-12-05", W("2026-12-05", "Glavna 1")), day("2026-12-10", W("2026-12-10", "Glavna 5"), W("2026-12-10", "Glavna 5, Cara Dušana 8")), day("2026-12-11", W("2026-12-11", "Glavna 5")), day("2026-12-15", W("2026-12-15", "Glavna 5")),
    ...["11", "14", "15", "16", "17"].map((d) => day("2026-12-" + d, H("2026-12-" + d, d === "11" ? "Beograd" : "Zemun", "Glavna 40 – kvar na instalacijama"))),
    ...["10", "11"].map((d) => day("2026-12-" + d, H("2026-12-" + d, "Zemun", "Kneza Višeslava 63 – kvar u lokalu 16")))];
  assert.equal(faults(days.slice(1)).length, 4);
  const c = countFor(days, "Glavna, Zemun");
  assert.deepEqual([c.faults, c.byKind.w, c.byKind.h, c.long], [3, 2, 1, 6], "dva kvara na vodi i jedan na grejanju koji traje");
  assert.deepEqual(topFaults(days.slice(1)).bg.map((x) => [x.o, x.n]), [["Zemun", 4]]);
  assert.equal(countFor(days, "Kneza Višeslava").total, 0, "kvar u lokalu ne kvari ocenu ulice");
  assert.equal(streetScore(countFor(days, "Kneza Višeslava")).grade, 5);
  console.log("✓ brojanje: kvar koji traje danima je jedan, adresa po adresa, bez dana pre 6. decembra");
}
// predlozi dok kucaš, na pravom spisku ulica
{
  await import("../public/ulice.js");
  const U = globalThis.Ulice, { readFileSync } = await import("node:fs");
  U.set(JSON.parse(readFileSync(new URL("../public/data/ulice.json", import.meta.url), "utf8")));
  const top = (q, c = "bg") => { const r = U.suggest(q, { city: c })[0]; return r && r.label + ", " + r.place; };
  assert.equal(top("njeg 44"), "Njegoševa 44, Vračar", "centralna opština prva");
  assert.equal(top("futoš", "ns"), "Futoška, Novi Sad");
  assert.ok(U.suggest("20. okt", { city: "bg" }).some((x) => x.name === "Dvadesetog oktobra"), "cifra nalazi i slovima");
  assert.ok(U.suggest("bul kralja al 98", { city: "bg" }).some((x) => x.label === "Bulevar kralja Aleksandra 98" && x.place === "Vračar"));
  console.log("✓ predlozi ulica: skraćenice, datumi, centralne opštine prve");
}
