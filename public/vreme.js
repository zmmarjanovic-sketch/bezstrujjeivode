/* Upozorenja na vreme (RHMZ preko Meteoalarma): oblast za svako mesto i tekst za prikaz.
   Koriste ga sajt (app.js) i testovi, zato je bez zavisnosti. */
(function (root) {
  "use strict";
  // oblasti kako ih deli RHMZ; [u upozorenju "za …", mesta]
  const REG = {
    RS001: ["Banat", "Alibunar,Bela Crkva,Kikinda,Kovačica,Kovin,Nova Crnja,Novi Bečej,Novi Kneževac,Opovo,Pančevo,Plandište,Sečanj,Vršac,Zrenjanin,Čoka,Žitište"],
    RS002: ["Bačku", "Ada,Apatin,Bač,Bačka Palanka,Bačka Topola,Bački Petrovac,Bečej,Kanjiža,Kula,Mali Iđoš,Odžaci,Senta,Sombor,Srbobran,Subotica,Temerin,Titel,Vrbas,Žabalj,Novi Sad,Futog,Veternik,Kać,Kovilj,Begeč,Rumenka,Kisač,Stepanovićevo,Budisava,Čenej"],
    RS003: ["Beograd", "Beograd,Stari Grad,Vračar,Savski Venac,Novi Beograd,Zemun,Zvezdara,Voždovac,Palilula,Čukarica,Rakovica,Surčin,Grocka,Barajevo,Lazarevac,Mladenovac,Obrenovac,Sopot"],
    RS004: ["istočnu Srbiju", "Bela Palanka,Boljevac,Bor,Dimitrovgrad,Gadžin Han,Kladovo,Knjaževac,Majdanpek,Negotin,Pirot,Sokobanja,Svrljig,Zaječar,Žagubica"],
    RS005: ["jugoistočnu Srbiju", "Aleksinac,Babušnica,Blace,Bojnik,Bosilegrad,Brus,Bujanovac,Crna Trava,Doljevac,Kuršumlija,Lebane,Leskovac,Medveđa,Merošina,Niš,Preševo,Prokuplje,Raška,Ražanj,Surdulica,Trgovište,Vladičin Han,Vlasotince,Vranje,Žitorađa"],
    RS006: ["jugozapadnu Srbiju", "Arilje,Ivanjica,Lučani,Nova Varoš,Novi Pazar,Priboj,Prijepolje,Sjenica,Tutin,Užice,Čajetina,Čačak"],
    RS007: ["Kosovo i Metohiju", ""],
    RS008: ["Pomoravlje", "Batočina,Despotovac,Golubac,Jagodina,Kučevo,Lapovo,Malo Crniće,Paraćin,Petrovac,Požarevac,Rača,Smederevo,Smederevska Palanka,Svilajnac,Varvarin,Velika Plana,Veliko Gradište,Ćićevac,Ćuprija,Žabari"],
    RS009: ["Srem", "Beočin,Inđija,Irig,Pećinci,Ruma,Sremska Mitrovica,Stara Pazova,Šid,Petrovaradin,Sremska Kamenica,Sremski Karlovci,Bukovac,Ledinci"],
    RS010: ["Šumadiju", "Aleksandrovac,Aranđelovac,Gornji Milanovac,Knić,Kragujevac,Kraljevo,Kruševac,Rekovac,Topola,Trstenik,Vrnjačka Banja"],
    RS011: ["zapadnu Srbiju", "Bajina Bašta,Bogatić,Koceljeva,Kosjerić,Krupanj,Lajkovac,Ljig,Ljubovija,Loznica,Mali Zvornik,Mionica,Osečina,Požega,Ub,Valjevo,Vladimirci,Šabac"],
  };
  const OF = {};
  for (const r in REG) for (const p of REG[r][1].split(",")) if (p) OF[p.toLowerCase()] = r;
  const LEVEL = { 2: "Žuto", 3: "Narandžasto", 4: "Crveno" };
  // oblasti za prikaz: jedno mesto → njegova, inače grad iz izbora; ostatak Srbije → sve osim Beograda
  function regions(c, o) {
    const r = OF[String(o || "").toLowerCase()]; if (r) return [r];
    return c === "bg" ? ["RS003"] : c === "ns" ? ["RS002"] : Object.keys(REG).filter((x) => x !== "RS003");
  }
  const hm = (s) => s.slice(11, 16).replace(/^0/, "").replace(/:00$/, "");
  // koliko upozorenje traje tog dana: "ceo dan", "od 18 h", "do 12 h", "od 9 do 15 h"
  function hours(x, day) {
    const a = x.from.slice(0, 10) < day ? "00:00" : x.from.slice(11, 16), b = x.to.slice(0, 10) > day ? "23:59" : x.to.slice(11, 16);
    const s = a <= "00:01", e = b >= "23:59" || b === "00:00";
    return s && e ? "ceo dan" : s ? `do ${hm(x.to)} h` : e ? `od ${hm(x.from)} h` : `od ${hm(x.from)} do ${hm(x.to)} h`;
  }
  const on = (x, d) => x.from.slice(0, 10) <= d && x.to > d + "T00:00";
  // upozorenja za dan, ista pojava u više oblasti je jedan red; teže prvo
  function forDay(items, day, regs) {
    const g = new Map();
    for (const x of items) {
      if (x.lv < 2 || !regs.includes(x.r) || !on(x, day)) continue;
      const h = hours(x, day), k = [x.ev, x.lv, h].join("|"), y = g.get(k);
      if (y) { y.regs.push(x.r); if (x.sent > y.sent) y.sent = x.sent; } else g.set(k, { ...x, day, h, regs: [x.r] });
    }
    return [...g.values()].map((y) => ({ ...y, regs: y.regs.sort() })).sort((a, b) => b.lv - a.lv || a.ev.localeCompare(b.ev, "sr"));
  }
  const list = (a) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " i " + a[a.length - 1]);
  const names = (regs) => list(regs.map((r) => REG[r][0]));
  const where = (regs) => (regs.length <= 2 ? names(regs) : regs.length + " oblasti");
  const api = { REG, LEVEL, regions, forDay, hours, names, where };
  if (typeof module === "object" && module.exports) module.exports = api;
  root.Vreme = api;
})(typeof window !== "undefined" ? window : globalThis);
