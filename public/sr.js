/* Srpski tekstovi koji zavise od padeža i dana: "za Zvezdaru", "Danas nema …, Sledeće: pon 21. 12, …".
   Koristi ga sajt (app.js), pravljenje stranica (scripts/build-pages.mjs) i testovi, zato je bez zavisnosti. */
(function (root) {
  "use strict";
  // akuzativ imena mesta ("za Zvezdaru", "za Vračar", "za Sremske Karlovce")
  function acc(name) {
    const w = String(name || "").trim().split(/\s+/);
    if (!w[0]) return "";
    const last = w[w.length - 1];
    if (/ci$/.test(last) && w.length) return w.map((x) => x.replace(/ci$/, "ce").replace(/ski$/, "ske").replace(/čki$/, "čke")).join(" ");
    // ženski rod na -a (i pridev ispred njega): Zvezdara → Zvezdaru, Bačka Palanka → Bačku Palanku
    if (/a$/.test(last)) return w.map((x) => x.replace(/a$/, "u")).join(" ");
    return w.join(" "); // muški i srednji rod: isti oblik (Vračar, Novi Beograd, Užice)
  }
  const WD_ACC = ["nedelju", "ponedeljak", "utorak", "sredu", "četvrtak", "petak", "subotu"];
  const WD_SH = ["ned", "pon", "uto", "sre", "čet", "pet", "sub"];
  const dt = (iso) => new Date(iso + "T12:00:00Z");
  const plus = (iso, n) => { const d = dt(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const dm = (iso) => `${+iso.slice(8, 10)}. ${+iso.slice(5, 7)}`;
  // "pon 21. 12"
  const shortDay = (iso) => `${WD_SH[dt(iso).getUTCDay()]} ${dm(iso)}`;
  // "Danas", "Sutra", "U ponedeljak 21. 12."
  function dayWord(iso, today) {
    if (iso === today) return "Danas";
    if (iso === plus(today, 1)) return "Sutra";
    return `U ${WD_ACC[dt(iso).getUTCDay()]} ${dm(iso)}.`;
  }
  const KIND = { e: "planiranih isključenja struje", w: "najavljenih isključenja vode", h: "najavljenih prekida grejanja", r: "radova na putu" };
  const CITY = { bg: "u Beogradu", ns: "u Novom Sadu", rs: "u ostatku Srbije" };
  // {kind, day, today, city, o, next:{date,o,t}|null} → {text, next}
  function emptyLine(p) {
    const where = p.o ? "za " + acc(p.o) : CITY[p.city] || "";
    const text = `${dayWord(p.day, p.today)} nema ${KIND[p.kind]}${where ? " " + where : ""}.`;
    const next = p.next ? `Sledeće: ${shortDay(p.next.date)}${p.next.o ? ", " + p.next.o : ""}${p.next.t ? " " + p.next.t : ""}` : "";
    return { text, next };
  }
  const api = { acc, emptyLine, shortDay, dayWord, plus };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SR = api;
})(typeof window !== "undefined" ? window : globalThis);
