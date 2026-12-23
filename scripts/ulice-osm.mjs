// Pravi public/data/ulice.json (spisak ulica za predloge i strane ulica) iz OpenStreetMap-a. © OpenStreetMap saradnici, ODbL.
// Pokreće se ručno, otprilike jednom godišnje: node scripts/ulice-osm.mjs
// Javni Overpass serveri su često zauzeti, zato ide opština po opština, sa pauzama i ponavljanjem.
import { writeFileSync } from "node:fs";

export const AREAS = { "Stari Grad": 2027114, "Vračar": 5731335, "Savski Venac": 5892891, "Novi Beograd": 3085749, "Zemun": 3085750, "Zvezdara": 6930224, "Voždovac": 7737268, "Palilula": 7737269, "Čukarica": 7727516, "Rakovica": 7728561, "Surčin": 3085424, "Grocka": 3065611, "Barajevo": 3065610, "Lazarevac": 3059654, "Mladenovac": 2223784, "Obrenovac": 3059655, "Sopot": 3065612, "Sremski Karlovci": 1649677 };
export const NOVI_SAD = 1649672; // naselja su u okviru grada, admin_level 9
export const query = (id) => `[out:csv("name:sr-Latn",name;false;"|")][timeout:60];way(area:${3600000000 + id})["highway"]["name"];out;`;

// raw: { mesto: "latinica|ћирилица\n…" } → { v, src, p, s }
export function buildList(raw, order, v) {
  const C = { А: "A", Б: "B", В: "V", Г: "G", Д: "D", Ђ: "Đ", Е: "E", Ж: "Ž", З: "Z", И: "I", Ј: "J", К: "K", Л: "L", Љ: "Lj", М: "M", Н: "N", Њ: "Nj", О: "O", П: "P", Р: "R", С: "S", Т: "T", Ћ: "Ć", У: "U", Ф: "F", Х: "H", Ц: "C", Ч: "Č", Џ: "Dž", Ш: "Š" };
  const lat = (s) => s.replace(/[\u0400-\u04ff]/g, (c) => { const u = c.toUpperCase(), r = C[u] || ""; return c === u ? r : r.toLowerCase(); });
  const slug = (s) => s.toLowerCase().replace(/đ/g, "dj").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const SKIP = /\b(most|tunel|petlja|obilaznica|auto-?put|autoput|pasarela|nadvožnjak|podvožnjak|parking|staza|stepenice|garaža|okretnica|rampa|kružni tok|trim|krug|pruga|peroni?|aerodrom|odmorište|biciklistička)\b/i;
  const p = order.filter((o) => raw[o]), m = new Map();
  p.forEach((o, i) => {
    for (const line of raw[o].split("\n")) {
      const [a, b] = line.split("|");
      const n = lat((a || "").trim() || (b || "").trim()).replace(/\s+/g, " ").replace(/^(ulica|ul\.)\s+(?=\S{3,})/i, "").replace(/\s+ulica$/i, "").replace(/\s+\d+\.?\s*(deo|prilaz|prolaz)\b.*$/i, "").trim().replace(/^./, (c) => c.toUpperCase());
      if (n.length < 3 || n.length > 48 || /^\d+\.?$/.test(n) || SKIP.test(n) || /[|/;:(),\\]|\s[–-]\s/.test(n)) continue;
      const k = slug(n); if (!k) continue;
      const e = m.get(k) || m.set(k, { n: {}, i: new Set() }).get(k); e.n[n] = (e.n[n] || 0) + 1; e.i.add(i);
    }
  });
  const s = [...m.values()].map((e) => [Object.entries(e.n).sort((x, y) => y[1] - x[1])[0][0], [...e.i].sort((x, y) => x - y)]).sort((x, y) => x[0].localeCompare(y[0], "sr"));
  return { v, src: "© OpenStreetMap saradnici, ODbL", p, s: s.map(([n, i]) => n + "|" + i.join(",")) };
}

const EP = ["https://overpass-api.de/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function ask(q) {
  for (let i = 0, w = 15000; i < 12; i++, w = Math.min(w * 1.5, 60000)) {
    for (const u of EP) {
      try { const r = await fetch(u, { method: "POST", body: "data=" + encodeURIComponent(q), headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "BezStrujeIVode/1.0" }, signal: AbortSignal.timeout(70000) }); const t = await r.text(); if (r.ok && !/^\s*</.test(t) && t.length > 40) return t; } catch (e) { /* sledeći server */ }
      await sleep(4000);
    }
    await sleep(w);
  }
  throw new Error("Overpass ne odgovara");
}
if (process.argv[1] && import.meta.url.endsWith("/scripts/ulice-osm.mjs") && process.argv[1].endsWith("ulice-osm.mjs")) {
  const raw = {}, lat = (await import("../lib/scrape.mjs")).lat;
  for (const [o, id] of Object.entries(AREAS)) { raw[o] = await ask(query(id)); console.log(o); await sleep(3000); }
  const ns = await ask(`[out:csv(::id,"name:sr-Latn",name;false;"|")][timeout:60];area(${3600000000 + NOVI_SAD})->.n;rel(area.n)["boundary"="administrative"]["admin_level"="9"];out;`);
  for (const l of ns.split("\n").filter(Boolean)) { const [id, a, b] = l.split("|"), o = (a || lat(b)).replace(/^Stari (?=Ledinci)/, ""); raw[o] = (raw[o] ? raw[o] + "\n" : "") + (await ask(query(+id))); console.log(o); await sleep(3000); }
  const { PLACES } = globalThis.Addr, d = buildList(raw, [...PLACES.bg, ...PLACES.ns], new Date().toISOString().slice(0, 10));
  writeFileSync(new URL("../public/data/ulice.json", import.meta.url), JSON.stringify(d));
  console.log(d.s.length, "ulica");
}
