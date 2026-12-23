// Strana jedne ulice (/ulica/vracar/krunska/): isti izgled kao početna, a najave i istorija su već upisane u HTML.
import "../public/addr.js";
import "../public/sr.js";
import { countFor, faults } from "./history.mjs";
import { fixPlace } from "./place.mjs";
import { streetScore } from "./score.mjs";
const Addr = globalThis.Addr, SR = globalThis.SR;

export const slug = (s) => String(s).toLowerCase().replace(/đ/g, "dj").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const PLACES = [...Addr.PLACES.bg, ...Addr.PLACES.ns];
export const placeBySlug = (s) => PLACES.find((p) => slug(p) === s) || null;
export const urlOf = (name, place) => `/ulica/${slug(place)}/${slug(name)}/`;
export const placeUrl = (place) => (Addr.cityOf(place) === "ns" ? "/novi-sad/" : `/beograd/${slug(place)}/`);

// spisak ulica po mestu: { Vračar: Map(slug → naziv) }
let IDX = null, SRC = null;
export function index(ulice) {
  if (SRC === ulice && IDX) return IDX;
  IDX = {}; SRC = ulice;
  for (const r of ulice?.s || []) { const i = r.lastIndexOf("|"), name = r.slice(0, i); for (const n of r.slice(i + 1).split(",")) { const p = ulice.p[+n]; (IDX[p] = IDX[p] || new Map()).set(slug(name), name); } }
  return IDX;
}

// ulice koje se pojavljuju u objavama, sa brojem različitih događaja: [{name, place, n}]
export function streetsIn(days, items, ulice) {
  const idx = index(ulice), hit = new Map();
  const add = (name, place, ev) => {
    const real = idx[place]?.get(slug(name)); if (!real) return;
    const k = place + "|" + real; (hit.get(k) || hit.set(k, new Set()).get(k)).add(ev);
  };
  const plan = (x) => { const g = Addr.parse(x.u); if (g) for (const z of g) for (const s of z.streets) add(s.name, x.o, x.date + x.k); };
  for (const d of days) for (const y of d.items || []) if (y.s !== "k" && y.k !== "r") plan(fixPlace(y));
  for (const x of items) if (x.s !== "k" && x.k !== "r") plan(fixPlace(x));
  for (const f of faults(days)) { const a = f.u.split(/\s+[–-]\s+|\s*\(/)[0].replace(/\s+\d.*$/, "").trim(); add(a, f.o, f.from + f.k + f.u); }
  return [...hit].map(([k, ev]) => { const [place, name] = k.split("|"); return { name, place, n: ev.size }; }).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, "sr"));
}

const pl = (n, a, b, c) => { const t = n % 10, h = n % 100; return n + " " + (t === 1 && h !== 11 ? a : t >= 2 && t <= 4 && (h < 12 || h > 14) ? b : c); };
const KN = { e: "Struja", w: "Voda", h: "Grejanje", g: "Gas", r: "Radovi" };
const dm = (iso) => `${+iso.slice(8, 10)}. ${+iso.slice(5, 7)}.`;

export function streetPage({ tpl, site, name, place, loc, days, since, items, today, more = [] }) {
  const w = `${name}, ${place}`, c = Addr.cityOf(place), url = site + urlOf(name, place);
  const up = items.map(fixPlace).filter((x) => (x.to || x.date) >= today && Addr.look(x, w).hit).sort((a, b) => a.date.localeCompare(b.date) || String(a.t).localeCompare(String(b.t)));
  const h = countFor(days, w), sc = streetScore(h);
  const facts = [h.faults ? pl(h.faults, "kvar", "kvara", "kvarova") : "", h.planned ? pl(h.planned, "planirano isključenje", "planirana isključenja", "planiranih isključenja") : ""].filter(Boolean).join(" i ");
  const hist = h.total ? `Od ${dm(since)} do danas: ${facts}. Ocena ulice: ${sc.grade} (${sc.word}).` : `Od ${dm(since)} do danas nije objavljeno nijedno isključenje. Ocena ulice: 5 (odličan).`;
  const lines = up.slice(0, 8).map((x) => { const r = Addr.look(x, w); return `<div class="wl"><span class="dot ${x.k}" aria-hidden="true"></span><div><strong>${x.k === "r" ? "Radovi na putu" : KN[x.k]}</strong> ${esc(x.to ? SR.timeText(x, today) : x.may ? x.t : (x.date === today ? "danas" : SR.shortDay(x.date) + ".") + " " + x.t)} · ${esc(x.o)}<small class="wn">${esc(r.name)}${r.nums ? " " + esc(Addr.pretty(r.nums).slice(0, 160)) : ""}</small></div></div>`; }).join("");
  const next = up.find((x) => x.k !== "r");
  const title = `${name}, ${place}: isključenja struje i vode · Bez struje i vode`;
  const desc = `${next ? `${KN[next.k]}: ${SR.shortDay(next.date)}. ${next.t}. ` : "Nema najava za naredna 4 dana. "}${hist}`;
  let out = tpl;
  const sw = (re, b) => { const m = re.exec(out); if (!m) throw new Error("Šablon se promenio: " + re); out = out.slice(0, m.index) + b + out.slice(m.index + m[0].length); };
  sw(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  sw(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(desc)}">`);
  sw(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(w)}: struja, voda i grejanje">`);
  sw(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(desc)}">`);
  sw(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${url}">\n<link rel="canonical" href="${url}">${h.total + up.length ? "" : '\n<meta name="robots" content="noindex,follow">'}`);
  sw(/<h1 class="display">[\s\S]*?<\/h1>/, `<h1 class="display ul${name.length > 20 ? " dug" : ""}">${esc(name)}<br><span>${esc(place)}</span></h1>`);
  sw(/<p class="lead">[\s\S]*?<\/p>/, `<p class="lead">Najave i kvarovi za struju, vodu i grejanje u ovoj ulici. Osveženo svakog sata.</p>`);
  sw(/<div id="guest"[^>]*><\/div>/, `<div id="guest" aria-live="polite"><div class="guest"><div class="wgrp${up.length ? " bad" : ""}"><div class="wh"><b>${esc(w)}</b></div>${lines || '<p class="wnone">Nema najavljenih isključenja u naredna 4 dana.</p>'}<p class="wn">${esc(hist)}</p></div></div></div>`);
  if (more.length) sw(/<section class="band sim" id="obavestenja">/, `<section class="band"><div class="in"><h2>Još ulica ${esc(loc)}</h2><nav class="ulist" aria-label="Još ulica">${more.map((s) => `<a href="${urlOf(s.name, s.place)}">${esc(s.name)}</a>`).join("")}<a href="${placeUrl(place)}">Sva isključenja ${esc(loc)}</a></nav></div></section>\n<section class="band sim" id="obavestenja">`);
  return out.replaceAll("__PRESET__", JSON.stringify({ c, o: c === "bg" ? place : null, u: w }).replace(/</g, "\\u003c"));
}
