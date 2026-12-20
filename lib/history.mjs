// Istorija isključenja: čuvamo objave po danu i brojimo koliko puta se neka ulica pojavila.

import "../public/addr.js";
const Addr = globalThis.Addr;
const C2L = { а: "a", б: "b", в: "v", г: "g", д: "d", ђ: "dj", е: "e", ж: "z", з: "z", и: "i", ј: "j", к: "k", л: "l", љ: "lj", м: "m", н: "n", њ: "nj", о: "o", п: "p", р: "r", с: "s", т: "t", ћ: "c", у: "u", ф: "f", х: "h", ц: "c", ч: "c", џ: "dz", ш: "s" };
const norm = (s) => String(s).toLowerCase().replace(/[\u0400-\u04ff]/g, (c) => C2L[c] ?? c).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "dj");
const itemKey = (x) => [x.date, x.k, x.o, x.t, x.u].join("|");

// Spaja nove stavke sa već sačuvanim za isti dan (bez duplikata)
export function mergeDay(existing = [], incoming = []) {
  const seen = new Set(existing.map(itemKey));
  const out = existing.slice();
  for (const x of incoming) if (!seen.has(itemKey(x))) { seen.add(itemKey(x)); out.push({ date: x.date, k: x.k, c: x.c, o: x.o, t: x.t, u: x.u, s: x.s }); }
  return out;
}

// Ista pravila kao "Prati svoju ulicu" na sajtu: sve reči duže od 2 slova moraju da se nađu
// "Višnjička" treba da pogodi i "Višnjičkoj ulici", "Bulevar oslobođenja" i "Bulevaru oslobođenja":
// duže reči se porede bez padežnog nastavka
export const stem = (p) => (p.length >= 5 ? p.replace(/(oj|om|im|ih|oga|og|a|e|i|o|u)$/, "") : p);
const words = (s) => norm(s).split(/[ ,]+/).filter((t) => t.length > 2).map(stem);
// "Dragiše Vasića" pogađa i skraćeno "D. Vasića"
const hasAll = (h, p) => p.every((s, i) => h.includes(s) || (i < p.length - 1 && new RegExp("(^|[^a-z])" + s[0] + "\\.\\s*" + p[i + 1].replace(/[^a-z0-9]/g, "\\$&")).test(h)));
const sameStreet = (name, street) => { const n = norm(name); const w = words(street); return w.length > 0 && hasAll(n, w); };
// query: "Višnjička" ili sa brojem "Ivka Milosavljevića 30" (broj se proverava u EDS spisku kućnih brojeva)
export function matches(x, query) {
  const { street, num } = Addr.splitWatch(query);
  const parts = words(street);
  if (!parts.length) return false;
  const g = Addr.parse(x.u); // skraćenice ("M.Mil.") su u spisku raspisane
  const hay = norm(x.o + " " + x.u + (g ? " " + g.flatMap((n) => n.streets.map((s) => s.name)).join(" ") : ""));
  if (!hasAll(hay, parts)) return false;
  if (num && Addr.numberStatus(x.u, query, sameStreet) === false) return false; // ulica jeste, ali tvoj broj nije na spisku
  return true;
}

// days: [{date, items}] → { total, byKind, recent }
// trajanje iz "09:00–14:00" u satima (null kad vreme nije navedeno)
export function hoursOf(t) {
  const m = String(t || "").match(/(\d{1,2})[:.](\d{2})\s*[–-]\s*(\d{1,2})[:.](\d{2})/);
  if (!m) return null;
  let a = +m[1] * 60 + +m[2], b = +m[3] * 60 + +m[4];
  if (b <= a) b += 1440;
  return (b - a) / 60;
}
export function countFor(days, query) {
  const hits = [], seen = new Set();
  for (const d of days) for (const x of d.items || []) {
    if (x.k === "r" || !matches(x, query)) continue;
    const k = [x.date, x.k, x.o, x.t].join("|"); // isto isključenje navedeno više puta
    if (seen.has(k)) continue; seen.add(k); hits.push(x);
  }
  hits.sort((a, b) => b.date.localeCompare(a.date));
  const byKind = { e: 0, w: 0, h: 0 }, hours = { e: 0, w: 0, h: 0 };
  for (const x of hits) { byKind[x.k] = (byKind[x.k] || 0) + 1; const h = hoursOf(x.t); if (h) hours[x.k] = (hours[x.k] || 0) + h; }
  for (const k in hours) hours[k] = Math.round(hours[k] * 10) / 10;
  const faults = hits.filter((x) => x.s === "k").length;
  return { total: hits.length, days: new Set(hits.map((x) => x.date)).size, byKind, hours, faults, planned: hits.length - faults, recent: hits.slice(0, 5).map((x) => ({ date: x.date, k: x.k, o: x.o, t: x.t })) };
}
export function byDate(items) {
  const m = {};
  for (const x of items) if (x.date) (m[x.date] = m[x.date] || []).push(x);
  return m;
}
