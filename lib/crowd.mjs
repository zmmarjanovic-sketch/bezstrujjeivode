// Prijave građana kao mreža: kad dovoljno komšija iz iste ulice javi da nema struje, vode ili grejanja,
// upozorimo i ostale koji prate tu ulicu; kad jave "vratilo se", naučimo koliko takav kvar obično traje.
import { clusterKey } from "./reports.mjs";

export const ALERT_N = 5;              // toliko različitih ljudi…
export const ALERT_MS = 15 * 60e3;     // …u ovoliko vremena
export const ALERT_QUIET_MS = 3 * 3600e3; // isto upozorenje za istu ulicu najviše jednom u 3 sata
export const MIN_DUR = 10, MAX_DUR = 8 * 60; // trajanje u minutima koje ima smisla
const KN = { e: "struje", w: "vode", h: "grejanja" };

const outages = (reports, key) => reports.filter((r) => !r.b && clusterKey(r) === key);

// da li je ovo trenutak za upozorenje komšijama (broje se različiti ljudi, ne prijave)
export function crowdAlert(reports, key, now = Date.now()) {
  const recent = outages(reports, key).filter((r) => now - r.t <= ALERT_MS);
  const people = new Set(recent.map((r) => r.who || r.t)).size;
  return people >= ALERT_N ? { n: people } : null;
}

export function crowdMessage(c, n) {
  return {
    title: `Komšije javljaju: nema ${KN[c.k]}`,
    body: `${n} ljudi iz ulice ${c.u} (${c.o}) javilo je u poslednjih 15 minuta da nema ${KN[c.k]}. Služba to još nije objavila.`,
    tag: ("kom-" + c.k + "-" + c.u).slice(0, 64),
    url: "/?grad=" + (c.c || "bg") + "#reports",
  };
}

// "vratilo se": koliko je prošlo od prve prijave u ovoj ulici (u minutima), ili null
export function durationSample(reports, key, now = Date.now(), windowMs = MAX_DUR * 60e3) {
  const first = outages(reports, key).filter((r) => now - r.t <= windowMs).reduce((m, r) => Math.min(m, r.t), Infinity);
  if (!isFinite(first)) return null;
  const min = Math.round((now - first) / 60e3);
  return min >= MIN_DUR && min <= MAX_DUR ? min : null;
}

// ključevi pod kojima pamtimo trajanje: opština i ceo grad, za svaku vrstu
export const durKeys = (r) => [[r.k, r.c, String(r.o).toLowerCase()].join("|"), [r.k, r.c].join("|")];
export function addSample(dur = {}, r, min, cap = 40) {
  const out = { ...dur };
  for (const k of durKeys(r)) out[k] = [...(out[k] || []), min].slice(-cap);
  return out;
}
// medijana, tek kad ima bar 3 slučaja
export function typical(dur = {}, minN = 3) {
  const out = {};
  for (const [k, v] of Object.entries(dur)) {
    if (!Array.isArray(v) || v.length < minN) continue;
    const s = [...v].sort((a, b) => a - b), m = s.length >> 1;
    out[k] = { min: Math.round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2), n: s.length };
  }
  return out;
}
