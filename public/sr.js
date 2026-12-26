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
  // koju uslugu gde pratimo; van ovoga ne pišemo "nema isključenja", jer to ne znamo
  // (isti spisak kao CITY_SOURCES u lib/gradovi.mjs, test proverava da se slažu)
  const COVER = {
    w: { bg: "sve", ns: "sve", rs: ["Bor", "Čačak", "Inđija", "Jagodina", "Kikinda", "Kragujevac", "Kruševac", "Leskovac", "Niš", "Pančevo", "Požarevac", "Sombor", "Sremska Mitrovica", "Subotica", "Užice", "Valjevo", "Vranje", "Zrenjanin"] },
    h: { bg: "sve", ns: "sve", rs: ["Bor", "Kruševac", "Niš", "Pančevo"] },
  };
  const OWN = ["Lazarevac", "Mladenovac", "Obrenovac"]; // svoj vodovod i svoja toplana, ne gradski
  let DOWN = []; // [["w", "Kragujevac"]]: služba postoji, ali njen sajt sada ne odgovara
  const setDown = (a) => { DOWN = Array.isArray(a) ? a : []; };
  const isDown = (kind, o) => DOWN.some((d) => d[0] === kind && d[1] === o);
  function covers(kind, city, o) {
    if (o && isDown(kind, o)) return false;
    if (kind === "r") return city !== "rs";
    if (!COVER[kind] || !o) return true;
    const a = COVER[kind][city]; return a === "sve" ? !OWN.includes(o) : !a || a.includes(o);
  }
  // "Vodu i grejanje za Loznicu još ne pratimo."
  function gapLine(city, o, only) {
    const out = ["w", "h"].filter((x) => (!only || x === only) && !covers(x, city, o)), N = { w: "vodu", h: "grejanje" }, up = (t) => t[0].toUpperCase() + t.slice(1);
    const no = out.filter((x) => !isDown(x, o)), dn = out.filter((x) => isDown(x, o));
    return [...dn.map((x) => `${up(N[x])} za ${acc(o)} sada ne možemo da proverimo, jer sajt ${x === "w" ? "vodovoda" : "toplane"} ne odgovara.`),
      no.length ? `${up(no.map((x) => N[x]).join(" i "))} za ${acc(o)} još ne pratimo.` : ""].filter(Boolean).join(" ");
  }
  const KIND = { e: "planiranih isključenja struje", w: "najavljenih isključenja vode", h: "najavljenih prekida grejanja", g: "najavljenih prekida gasa", r: "radova na putu" };
  const CITY = { bg: "u Beogradu", ns: "u Novom Sadu", rs: "u ostatku Srbije" };
  // {kind, day, today, city, o, next:{date,o,t}|null} → {text, next}
  function emptyLine(p) {
    const where = p.o ? "za " + acc(p.o) : p.city === "rs" && COVER[p.kind] ? "u gradovima koje pratimo" : CITY[p.city] || "";
    const text = `${dayWord(p.day, p.today)} nema ${KIND[p.kind]}${where ? " " + where : ""}.`;
    const next = p.next ? `Sledeće: ${shortDay(p.next.date)}${p.next.o ? ", " + p.next.o : ""}${p.next.t ? " " + p.next.t : ""}` : "";
    return { text, next };
  }
  // vreme u spisku: radovi koji traju više dana "u toku do 1. 6. 2027.", ostalo kako piše u objavi
  const dmy = (d) => `${+d.slice(8, 10)}. ${+d.slice(5, 7)}. ${d.slice(0, 4)}.`;
  function timeText(x, today) {
    if (!x.to) return x.t;
    if (x.date > today) return x.op ? `od ${dmy(x.date)}` : `od ${+x.date.slice(8, 10)}. ${+x.date.slice(5, 7)}. do ${dmy(x.to)}`;
    return x.op ? "u toku" : `u toku do ${dmy(x.to)}`;
  }
  // radovi i kvarovi bez poznate opštine idu u svoju grupu, na kraj spiska
  const placeLabel = (x) => (x.c === "bg" && x.o === "Beograd" ? "Beograd, ostalo" : x.o);
  const byPlace = (a, b) => (a === "Beograd, ostalo") - (b === "Beograd, ostalo") || a.localeCompare(b, "sr");
  // kratko ime mesta radova za sklopljeni red: "Radovi u ulici Banatska" → "Banatska"
  function roadName(u) {
    const s = String(u).replace(/^Radovi,\s*/, "").replace(/,\s*(?:faza|deonica|\d+\. etapa).*$/i, "");
    let m = s.match(/(?:ulic[aei]|ulicama|Ulici)\s+(?:od\s+)?(\p{Lu}[^,]*?)(?=\s+(?:prema|do|u naselju)\s|,|$)/u) || s.match(/u\s+(\p{Lu}[^,]*?)\s+ulici/u);
    if (m) return m[1].replace(/^(\p{Lu}\p{L}*sk)oj$/u, "$1a");
    const up = (t) => t.replace(/^\p{Ll}/u, (c) => c.toUpperCase());
    if ((m = s.match(/put[au]?\s+I+\s?[AB]\s+reda\s+broj\s+\d+:\s*(.+)$/u))) return up(m[1].split(",").pop().trim().replace(/^mesto\s+/, "").replace(/^buduća petlja/, "petlja"));
    if ((m = s.match(/^Radovi na (izgradnj|rekonstrukcij|uređenj|uklanjanj)[iu]\s+(.+)$/iu))) return up(m[1]) + (/^(izgradnj|rekonstrukcij)/i.test(m[1]) ? "a " : "e ") + m[2];
    return up(s.replace(/^Radovi\s+(?:na|u)\s+/u, "").replace(/^državnom putu/i, "Državni put").replace(/^Putu za/, "Put za"));
  }
  // jedna stavka u nekoliko reči, za sklopljen red opštine
  function brief(x) {
    if (x.k === "r") {
      const t = /tunelsk\p{L}+ vez\p{L}+ od ulice (\p{L}+) do Dunavske padine/iu.exec(x.u), b = /mosta u naselju (\p{Lu}\p{L}+)/u.exec(x.u), r = roadName(x.u);
      return t ? "Tunel " + t[1] + " – Dunavska padina" : b ? "Most u naselju " + b[1] : /^Državni put/.test(r) && x.m && x.m.n ? x.m.n[0] : r;
    }
    let u = String(x.u).replace(/^Naselj[ea]\s+[^:]+:\s*/u, "").replace(/^Radovi na toplovodu:\s*(?:duž\s+|u\s+)?(?:Ulic[ei]\s+)?/u, "").replace(/^(?:U|u) ulic(?:i|ama)\s+/u, "").replace(/^(\p{Lu}\p{L}+)oj ulici/u, "$1a");
    if (x.k === "e") { const n = [...u.matchAll(/(?:^|,\s*)(\p{Lu}[^:,]*?)\s*:/gu)].map((m) => m[1].trim()); if (n.length) return n.slice(0, 2).join(", "); }
    u = u.split(/\s+[–-]\s+(?=\p{L})|\s*[(,;]/u)[0].trim(); if (x.k === "e") u = u.replace(/\s+\d.*$/, "");
    return u.length > 38 ? u.slice(0, 36).replace(/\s+\S*$/, "") + "…" : u;
  }
  const KORD = ["e", "w", "h", "g", "r"], KNAME = { e: "struja", w: "voda", h: "grejanje", g: "gas", r: "radovi na putu" };
  // sadržaj opštine kad je sklopljena: brojevi po vrsti i prvih nekoliko ulica
  function groupSum(items) {
    const cnt = {}; items.forEach((x) => (cnt[x.k] = (cnt[x.k] || 0) + 1));
    const names = [], seen = new Set(); let used = 0;
    for (const x of items) { const b = brief(x); if (seen.has(b)) { used++; continue; } if (names.length >= 3) continue; seen.add(b); names.push(b); used++; }
    return { counts: KORD.filter((k) => cnt[k]).map((k) => ({ k, n: cnt[k], name: KNAME[k] })), names, more: items.length - used };
  }
  function groupHead(o, items, esc) {
    const g = groupSum(items);
    return `<summary class="gh"><h3>${esc(o)}</h3><span class="gs">${esc(g.names.join(", "))}${g.more > 0 ? ` <span class="mut2">i još ${g.more}</span>` : ""}</span><span class="gn">${g.counts.map((c) => `<span class="gk ${c.k}"><span class="sr">${c.name} </span>${c.n}</span>`).join("")}</span></summary>`;
  }
  const api = { brief, groupSum, groupHead, roadName, timeText, placeLabel, byPlace, acc, emptyLine, shortDay, dayWord, plus, covers, gapLine, setDown, COVER };
  if (typeof module === "object" && module.exports) module.exports = api;
  root.SR = api;
})(typeof window !== "undefined" ? window : globalThis);
