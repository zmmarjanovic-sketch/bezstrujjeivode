// Dodatni izvori za Beograd: Sekretarijat za javni prevoz (izmene linija zbog radova), Putevi Srbije,
// radovi na toplovodu (Beogradske elektrane) i vesti BVK-a. Čitači bez mreže: lako se testiraju.
import "../public/addr.js";
import { ULICE as GEN } from "./stranice.gen.mjs";
import { lat, decode, text, tidy, wordDate, belgradeDay } from "./scrape.mjs";
const Addr = globalThis.Addr, low = Addr.nrm;

export const BGP_LIST = "https://www.bgprevoz.rs/linije/aktuelne-izmene";
export const BEO_RADOVI = "https://beoelektrane.co.rs/planirani-radovi/radovi-na-toplovodnoj-mrezi/";
export const PUTEVI = "https://www.putevi-srbije.rs/stanje/radovi-sajt.php";
export const BVK_RSS = "https://www.bvk.rs/feed/";

const cap = (s) => s && s[0].toUpperCase() + s.slice(1);
const pad = (n) => String(n).padStart(2, "0");
const iso = (d, m, y) => `${y}-${pad(m)}-${pad(d)}`;
const plus = (d, n) => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const dm = (d) => `${+d.slice(8, 10)}. ${+d.slice(5, 7)}.`;
// "0 8 . 09 . 202 6" → "08.09.2026": sajt u editoru cepa brojeve i prvo slovo ("Т оком") na delove
const glue = (s) => s.replace(/(\d)\s+(?=[\d.])/g, "$1").replace(/\.\s+(?=\d)/g, ".").replace(/^([А-ШЂЈЉЊЋЏ])\s+(?=[а-шђјљњћџ]{3})/u, "$1").replace(/([а-шђјљњћџ]) ([aeo])(?=[ ,.])/g, "$1$2").replace(/Попo вића/g, "Поповића");
const paras = (h) => (h.match(/<p[^>]*>[\s\S]*?<\/p>/gi) || h.split(/<br\s*\/?>|<\/(?:div|li|h\d)>/i)).map(text).map(glue).filter((x) => x.length > 15);

// ---------- ulica → opština (spisak ulica sa sajta, OpenStreetMap) ----------
let IDX = null;
export function setUlice(u) {
  IDX = null; if (!u) return;
  IDX = new Map(); const bg = new Set(Addr.PLACES.bg);
  for (const s of u.s) { const [n, ids] = s.split("|"), o = ids.split(",").map((i) => u.p[+i]).filter((p) => bg.has(p)); if (o.length) IDX.set(low(n), o); }
}
setUlice(GEN);
// "Mitrovdanskoj ulici" → "mitrovdanska"
const forms = (s) => { const k = low(s).replace(/^(?:u\s+)?(?:ulic\p{L}\s+)?/u, "").replace(/\s+ulic\p{L}*$/u, "").replace(/\s+(?:br\.?\s*)?\d+\p{L}?$/u, "").trim(); return [k, k.replace(/oj(?=\s|$)/g, "a"), k.replace(/e(?=\s|$)/, "a")]; };
const placesFor = (s) => { if (IDX) for (const f of forms(s)) if (IDX.has(f)) return IDX.get(f); return null; };
// streets: glavna ulica; hints: ulice sa kojima se ukršta. Vraća opštinu samo kad je jednoznačna.
// prva cifra autobuske linije govori o kom kraju je reč: služi samo kad su dve opštine izjednačene
const LINES = { 1: ["Palilula"], 3: ["Grocka", "Zvezdara"], 4: ["Voždovac", "Barajevo", "Mladenovac", "Sopot"], 5: ["Čukarica", "Barajevo", "Lazarevac"], 6: ["Zemun", "Surčin", "Novi Beograd"], 7: ["Zemun", "Novi Beograd", "Surčin"], 8: ["Obrenovac"] };
export function opstinaOf(streets, hints = [], lines = []) {
  const sets = streets.map(placesFor).filter(Boolean); if (!sets.length) return null;
  if (sets.length === 1 && sets[0].length === 1) return sets[0][0];
  const score = {}; for (const o of sets[0]) score[o] = 0;
  for (const h of [...sets.slice(1), ...hints.map(placesFor).filter(Boolean)]) for (const o of h) if (o in score) score[o]++;
  const r = Object.entries(score).sort((a, b) => b[1] - a[1]);
  if (r[0][1] > 0 && (r.length === 1 || r[0][1] > r[1][1])) return r[0][0];
  const near = new Set(lines.filter((l) => /^\d{3}/.test(l)).flatMap((l) => LINES[l[0]] || [])), tie = r.filter((x) => x[1] === r[0][1] && near.has(x[0]));
  return r[0][1] > 0 && tie.length === 1 ? tie[0][0] : null;
}
// opština ili poznato mesto napisano u samom tekstu
const NAMED = [["Savski Venac", /Savsk\p{L}+ trg/iu], ["Novi Beograd", /Nov\p{L}+ Beograd/iu], ["Zemun", /Zemun(?!sk)/i], ["Obrenovac", /Obrenov/i], ["Mladenovac", /Mladenov/i], ["Lazarevac", /Lazarev/i], ["Grocka", /\bGrock/i], ["Surčin", /Surčin(?!sk)|aerodrom/i], ["Čukarica", /Sremčic|Ostružni/i], ["Palilula", /Krnjač|Bogoslovij|Pančevačk\p{L}* most/iu], ["Zemun", /Batajni/i], ["Voždovac", /Bubanj potok/i], ["Barajevo", /Barajev/i], ["Sopot", /\bSopot/i]];
const named = (s) => NAMED.find(([, re]) => re.test(s))?.[0] || null;

// ---------- Sekretarijat za javni prevoz ----------
// spisak: naslov, vrsta, "22/12/2026 - 27/12/2026", linije. Ceo spisak je na jednoj strani (nema stranica).
export function parseBgpList(html) {
  const rows = html.match(/<tr class="aktuelne_izmene"[\s\S]*?<\/tr>/g) || [];
  if (!rows.length) { if (/tip_izmene/.test(html)) return []; throw new Error("nema tabele izmena (promenjen izgled?)"); }
  const out = [];
  for (const r of rows) {
    const id = r.match(/aktuelne-izmene\/(\d+)"/)?.[1], td = (r.match(/<t[dh][^>]*>[\s\S]*?<\/t[dh]>/g) || []).map(text);
    const d = r.match(/(\d{2})\/(\d{2})\/(\d{4})\s*-\s*(\d{2})\/(\d{2})\/(\d{4})/); if (!id || !d) continue;
    const title = td.find((x) => /^Информациј/i.test(x)) || td[1] || "", type = td[2] || "";
    // samo radovi: manifestacije, protesti, zadušnice i slično ne ulaze
    if (!/^радови$/i.test(type) && !/радов/i.test(title)) continue;
    const lines = [...r.matchAll(/smer-[ab]\/[^"]*"[^>]*>\s*([^<]+?)\s*</g)].map((m) => lat(decode(m[1])).toUpperCase()).filter((x) => /^[A-ZČĆŠŽĐ]{0,3}\d+[A-ZČĆŠŽĐ]{0,2}\d?$/.test(x));
    out.push({ id, title: glue(title), from: iso(d[1], d[2], d[3]), to: iso(d[4], d[5], d[6]), lines: [...new Set(lines)] });
  }
  return out;
}
// strana jedne izmene: čuvamo samo pasuse o radovima (bez opisa kuda koja linija ide)
// tekst izmene, do spiska linija i njihovih novih trasa
export function parseBgpText(html) {
  const p = [];
  for (const x of paras(html)) {
    if (/^[-–•]?\s*(?:возил\S*|линиј\S*)\s+(?:са\s+)?(?:лин|бр)/i.test(x) || /^У смеру/i.test(x)) break;
    p.push(x.slice(0, 900)); if (p.length > 7) break;
  }
  return p;
}
// strana sa spiskom nosi i podatke za njihovu mapu: tekst, tačku i (kad je ucrtana) deonicu svake izmene
export function parseBgpMap(html) {
  const s = html.indexOf("let izmene ="), i = html.indexOf("[", s); if (s < 0 || i < 0) throw new Error("nema podataka za mapu izmena (promenjen izgled?)");
  let d = 0, q = false, k = i;
  for (; k < html.length; k++) { const c = html[k]; if (q) { if (c === "\\") k++; else if (c === '"') q = false; } else if (c === '"') q = true; else if (c === "[" || c === "{") d++; else if ((c === "]" || c === "}") && --d === 0) break; }
  const near = (la, ln) => la > 44.1 && la < 45.2 && ln > 19.8 && ln < 21.1, r5 = (v) => Math.round(v * 1e5) / 1e5, out = {};
  for (const x of JSON.parse(html.slice(i, k + 1))) {
    const la = +x.lokacija_sirina, ln = +x.lokacija_duzina; let z = [];
    try { z = (JSON.parse(x.zona_radova || "{}").coordinates || []).filter((c) => near(c.lat, c.lng)).map((c) => [r5(c.lng), r5(c.lat)]); } catch {}
    out[x.id] = { det: parseBgpText(x.tekst || ""), ...(near(la, ln) ? { p: [r5(ln), r5(la)] } : {}), ...(z.length > 1 ? { z } : {}) };
  }
  return out;
}
const STREET = "(?:улиц\\S*|ул\\.)\\s+(?!са\\s|у\\s|и\\s)";
const NAME = "([А-ШЂЈЉЊЋЏ][\\p{L}.]*(?:\\s+(?:[А-ШЂЈЉЊЋЏ0-9][\\p{L}.]*|за|краља|кнеза|војводе|деспота|маршала|генерала|пут|венац|улица|и(?=\\s+[А-Ш][а-ш]+\\s+улиц)))*)";
const streetsIn = (s) => [...s.matchAll(new RegExp(STREET + NAME, "gu"))].map((m) => lat(m[1]).replace(/\s+(?:Radovi|Tokom)$/, "").trim());
// koja faza važi danas; bez faza → svi pasusi
function activeText(p, today) {
  const ph = p.filter((x) => /^Фаза\s*\d/i.test(x)); if (ph.length < 1) return p.join(" ");
  const ext = p[0].match(/оквиру фазе\s*(\d+)/i)?.[1];
  const one = ext ? ph.find((x) => new RegExp("^Фаза\\s*" + ext + "\\b", "i").test(x)) : ph.length === 1 ? ph[0] : ph.find((x) => { const m = x.match(/од (\d{1,2})\.(\d{1,2})\.?(?:(\d{4}))?.{0,12}?до (\d{1,2})\.(\d{1,2})\.(\d{4})/); return m && iso(m[1], m[2], m[3] || m[6]) <= today && today <= iso(m[4], m[5], m[6]); });
  return one || "";
}
// "на делу од зоне раскрснице са улицом X до зоне раскрснице са улицом Y" → "Od ugla sa ulicom X do ugla sa ulicom Y"
function section(tx) {
  const m = tx.replace(/\s*\([^)]*\)/g, "").match(/на делу\s+((?:од|између)\s+.+?)(?=,|;|\.\s|\.$|:| у периоду| у дужини| при чему| доћи| ће )/iu); if (!m) return "";
  const s = lat(m[1]).replace(/\s+/g, " ").replace(/zone (?:raskr?snice|raskrsnica) sa ulic(om|ama)/gi, "ugla sa ulic$1").replace(/zone raskrsnice sa/gi, "raskrsnice sa").replace(/kružnog tok(?= )/g, "kružnog toka").replace(/Crnogroska/g, "Crnogorska").trim();
  return s.length < 170 ? cap(s) : "";
}
const closure = (tx) => (/деониц\S*[^.]{0,60}?(?:затв|зато)\S*\s+за саобраћај|затварањ\S*\s+предметн[^.]{0,14}\s+за саобраћај|потпун\S*\s+затв|целе ширине/i.test(tx) ? "zatvoreno za saobraćaj" : /заузећ|(?:затв\S*|леве|десне)[^.]{0,40}траке/i.test(tx) ? "zauzeta saobraćajna traka" : "");
const label = (t) => {
  t = t.replace(/^Информациј\S*\s+о\s+/i, "").replace(/^радовима\s/i, "Радови ");
  const m = t.match(/током извођења\s+(?:нове фазе\s+)?радов(?:а|има)\s+(.+)$/iu), d = t.match(/због\s+(.+)$/iu), stop = t.match(/укидању\s+стајалишта\s+„([^“”"]+)[“”"]/iu);
  let s = lat(m ? "Радови " + m[1] : d ? cap(d[1]) : t).replace(/\s+/g, " ").replace(/\s*[-–]\s*(Faza|Deonica)/gi, ", $1").replace(/,\s*(Faza|Deonica)/g, (x, a) => ", " + a.toLowerCase()).replace(/^Radovi (?!na |u |kod )/, "Radovi: ").replace(/\s+–\s+(?=\d+\. etapa)/, ", ").replace(/^Oštećenja /, "Oštećenje ");
  s = s.replace(/\s*[-–]\s*(?:Opština|GO)\s+.*$/i, "").replace(/\s*\((?:GO|Opština)[^)]*\)/i, "").replace(/ u ulici gola bara/i, " u Ulici Gola bara").replace(/ u ulici (?=\p{Lu})/gu, " u ulici ").trim();
  return (stop ? `Ukinuto stajalište „${lat(stop[1])}“, ` + s[0].toLowerCase() + s.slice(1) : s).slice(0, 200);
};
// spisak + sačuvane strane → stavke za sajt
// "Od ugla sa ulicom Cara Dušana do ugla sa ulicom Niška" → ["Cara Dušana", "Niška"]
const endsOf = (sec) => { const m = /^Od (.+?) do (.+)$/.exec(sec || ""); if (!m) return []; return [m[1], m[2]].map((t) => { const x = /^(?:ugla sa ulic\p{L}+|raskrsnice sa(?: ulic\p{L}+)?|ugla sa|ulic\p{L}+)\s+(\p{Lu}.*)$/u.exec(t); return x ? x[1].split(/\s+i\s+(?=\p{Lu})/u)[0].trim() : ""; }); };
export function bgpItems(list, det = {}, today = belgradeDay()) {
  return list.filter((x) => x.to >= today).map((x) => {
    const g = det[x.id] || {}, p = g.det || [], tx = activeText(p, today), sec = section(tx), cl = closure(tx);
    const st = [...new Set([...streetsIn(x.title), ...(streetsIn(x.title).length ? [] : streetsIn(p.join(" ").split(/саобраћа(?:ти|ће)|режим\S* рада|због чега/i)[0]).slice(0, 1))])];
    const hints = streetsIn((tx || p.join(" ")).slice(0, 900)).filter((s) => !st.includes(s));
    const own = named(lat((x.title.match(/\((?:ГО\s+)?[^)]+\)|општина \S+/i) || [""])[0])) || named(lat((p.join(" ").match(/\((?:ГО\s+)?(?:Нови Београд|Земун|Обреновац|Младеновац|Лазаревац|Гроцка|Сурчин|Палилула|Чукарица)\)/) || [""])[0]));
    const o = own || opstinaOf(st, hints, x.lines) || named(lat(x.title + " " + (p[0] || "") + " " + (p[1] || "")).replace(/ka Mladenovcu/g, "").slice(0, 420)) || "Beograd";
    const lines = x.lines.length ? `${x.lines.length > 1 ? "Linije" : "Linija"} ${x.lines.slice(0, 10).join(", ")}${x.lines.length > 10 ? ` i još ${x.lines.length - 10}` : ""}` : "";
    const where = sec && st[0] && !streetsIn(x.title).length ? `${st[0]}: ${sec[0].toLowerCase()}${sec.slice(1)}` : sec;
    const n = [[where, cl].filter(Boolean).join(", "), lines].filter(Boolean).map(cap).join(". ");
    const [a, b] = endsOf(sec), two = /улицама\s+(\p{Lu}[^,]+?)\s+и\s+(\p{Lu}[^,]+)/u.exec(x.title), own2 = [...new Set([...(two ? [lat(two[1]), lat(two[2])] : []), ...st])];
    const m = g.p || g.z ? { id: x.id, p: g.p || g.z[Math.floor(g.z.length / 2)], ...(g.z ? { z: g.z } : {}), ...(own2.length ? { n: own2.slice(0, 3) } : {}), ...(a ? { a } : {}), ...(b ? { b } : {}) } : null;
    return { k: "r", s: "p", c: "bg", reg: "bg", ogr: "Beograd", o, date: x.from, to: x.to, t: "do " + x.to.slice(8) + "." + x.to.slice(5, 7) + ".", u: label(/радов|због/i.test(x.title) ? x.title : (p.find((s) => /^Током извођења радова/i.test(s)) || x.title).split(/\s*[(,]|\s+у периоду/)[0]), n, src: BGP_LIST + "/" + x.id, ...(m ? { m } : {}), q: st, ...(placesFor(st[0] || "")?.length > 1 ? { ng: 1 } : {}), rd: roads(x.title + " " + p.slice(0, 3).join(" ")) };
  });
}
// osveži spisak najviše dvaput dnevno, a svaku stranu preuzmi jednom i zapamti. st: { at, list, det }
export async function refreshBgp(st, get, { now = Date.now(), every = 11.5 * 36e5 } = {}) {
  let err = null;
  if (!st.list || !st.map || now - (st.at || 0) >= every) {
    try { const h = await get(BGP_LIST), list = parseBgpList(h), map = list.length ? parseBgpMap(h) : {}; st.list = list; st.map = Object.fromEntries(list.filter((x) => map[x.id]).map((x) => [x.id, map[x.id]])); st.at = now; delete st.det; delete st.miss; } catch (e) { err = e; } // neuspeh: probaj opet za sat
  }
  if (err) throw err;
  return bgpItems(st.list, st.map || {}, belgradeDay(new Date(now)));
}

// ---------- brojevi puteva ("II A reda broj 147", "IIA-147", "IM12") ----------
export const roads = (s) => [...new Set([...lat(s).matchAll(/\b(I{1,2})\s?([ABM])(?:\s*reda)?\s*(?:broj|br\.?|-)?\s*(\d{1,3})\b/g)].map((m) => (m[1] + m[2] + m[3]).toLowerCase()))];

// ---------- Putevi Srbije ----------
const NEAR = /beograd|gazela|pančevačk\p{L}* most|surčin|ostružnic|aerodrom|\bzmaj|bubanj potok|bogoslovij|krnjač|batajnic|lazarevac|mladenovac|obrenovac|\bgrock|obilaznic/iu;
const dmy = "(\\d{1,2})\\.\\s?(\\d{1,2})\\.\\s?(\\d{4})";
// objava nema koordinate; mostovi se ne pomeraju, pa njihovo mesto znamo (OpenStreetMap)
const BRIDGES = [["pancevacki-most", /Pančevačk\p{L}+ most/iu, [20.49211, 44.82933], [[20.49287, 44.8342], [20.49108, 44.82449]]], ["gazela", /Gazel/i, [20.44169, 44.80233]]];
export const bridge = (t) => { const b = BRIDGES.find((x) => x[1].test(t)); return b ? { m: { id: b[0], p: b[2], ...(b[3] ? { z: b[3] } : {}), n: [t.match(b[1])[0]] } } : {}; };
export function parsePutevi(html, today = belgradeDay()) {
  const all = [...html.matchAll(/<dt>([\s\S]*?)<\/dt>\s*<dd>([\s\S]*?)<\/dd>/gi)];
  if (!all.length) throw new Error("nema spiska radova (promenjen izgled?)");
  const out = [];
  for (const [, dt, dd] of all) {
    const head = lat(text(dt)).trim(), body = lat(text(dd)), icon = dt.match(/znaci\/(\w+)\.png/)?.[1] || "";
    const pub = head.match(new RegExp("^" + dmy)), title = head.replace(/^[\d.\s]+/, "").trim();
    if (!NEAR.test(title) || (/obilaznic/i.test(title) && !/beograd|surčin|ostružnic|bubanj|batajnic/i.test(title))) continue;
    if (icon === "zabrana_kamione") continue; // stalna zabrana za kamione, nisu radovi
    const one = body.match(new RegExp("^\\s*(?:Danas\\s*,?\\s*)?" + dmy + "\\.?\\s*(?:godine|g\\.)?\\s*,", "i")), rng = body.match(new RegExp("\\bod\\s+(?:\\p{L}+,\\s*)?" + dmy, "iu")), till = body.match(new RegExp("\\bdo\\s+(?:\\p{L}+,\\s*)?" + dmy, "iu"));
    const D = (m) => (m ? iso(m[1], m[2], m[3]) : null);
    const from = D(one) || D(rng) || D(pub), to = D(till) || (D(one) ? D(one) : null); if (!from) continue;
    if (to && to < today) continue;
    const h = body.match(/od\s+(\d{1,2})(?:[.:](\d{2}))?\s*(?:do|[-–])\s*(\d{1,2})(?:[.:](\d{2}))?\s*(?:čas|sat|h\b)/i), until = !h && body.match(/^.{0,40}?\d{4}\.?\s*(?:godine)?\s*,\s*do\s+(\d{1,2})(?:[.:](\d{2}))?\s*(?:čas|sat|h\b)/i), hrs = h ? `${h[1].padStart(2, "0")}:${h[2] || "00"}–${h[3].padStart(2, "0")}:${h[4] || "00"}` : until ? `do ${until[1].padStart(2, "0")}:${until[2] || "00"}` : "";
    const road = title.match(/\b(I{1,2})\s?([ABM])\s*reda\s*broj\s*(\d+)/), rest = title.replace(/^.*?reda\s+broj\s+\d+\s*,?\s*/i, "").replace(/^(?:na\s+)?deonic[aei]\s+/i, "").replace(/\s+,/g, ",").replace(/,?\s*obustava saobraćaja(?=\s+u smeru)/i, "").trim();
    const stop = /^zabrana$/.test(icon) || /obustav/i.test(title);
    const lane = body.match(/zauze[^.]{0,30}?(desn|lev|zaustavn|preticajn|voz)\p{L}*\s+saobraćajn\p{L}*\s+trak/iu) || body.match(/zatvorena\s+(?:krajnja\s+)?(desna|leva|preticajna)\s+saobraćajna\s+traka/i);
    const day1 = from === to;
    const smer = stop && title.match(/obustava saobraćaja\s+(u smeru .+)$/i), two = /zatvoren[ae]?\s+(?:su\s+)?vozna i preticajna/i.test(body), n = [stop ? "Zatvoreno " + (smer ? smer[1].replace(/\s+-\s+/g, " – ").trim() : "za saobraćaj") : two ? "Zauzete dve saobraćajne trake" : lane ? "Zauzeta saobraćajna traka" : /izmen\p{L}* režim/iu.test(body) ? "Izmenjen režim saobraćaja" : "", hrs && !day1 ? `Radi se ${h && +h[3] < +h[1] ? "noću, " : ""}od ${hrs.replace(/:00/g, "").replace("–", " do ").replace(/(^| )0(\d)/g, "$1$2")} h${/neće izvoditi|izuzetak/i.test(body) ? ", osim nekih dana" : ""}` : "", to ? "" : "Kraj radova nije objavljen"].filter(Boolean).join(". ");
    out.push({
      k: "r", s: "p", c: "bg", reg: "bg", ogr: "Beograd", o: named(title.replace(/Beograd \(Bogoslovija\)/, "Bogoslovija")) || "Beograd", date: from,
      ...(day1 ? {} : { to: to || plus(today, 7) }), ...(to ? {} : { op: 1 }), t: day1 ? hrs || "tokom dana" : to ? "do " + to.slice(8) + "." + to.slice(5, 7) + "." : "do daljeg",
      u: `${stop ? "Obustava saobraćaja" : "Radovi"}, ${road ? `državni put ${road[1]} ${road[2]} reda broj ${road[3]}: ` : ""}${rest.replace(/„([^”“"]+)[”"]/g, "„$1“").replace(/\s+-\s+/g, " – ")}`.slice(0, 260), n, src: PUTEVI, ...bridge(title), q: [], rd: roads(title),
    });
  }
  return out;
}

// ---------- isti radovi iz više izvora ----------
const over = (a, b) => a.date <= (b.to || b.date) && b.date <= (a.to || a.date);
const keysOf = (x) => { const u = x.u.replace(/^Radovi[^:]*?\bu\s+(?:ulic\p{L}+\s+)?/iu, "").replace(/\s+ulic\p{L}\s*$/iu, ""); return (x.q?.length ? x.q : u.split(/\s+i\s+|,\s*/)).flatMap((s) => forms(s)).filter((s) => s.length > 3); };
// Prednost ima Sekretarijat (deonica i produženi rokovi), pa beograd.rs, pa Putevi Srbije.
export function dedupeRadovi(items) {
  const rank = { "bg-prevoz": 0, "bg-saobracaj": 1, putevi: 2 }, R = items.filter((x) => x.sid in rank).sort((a, b) => rank[a.sid] - rank[b.sid]), drop = new Set();
  for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
    const a = R[i], b = R[j]; if (a.sid === b.sid || drop.has(a) || drop.has(b) || !over(a, b)) continue;
    const ka = new Set(keysOf(a)); if (keysOf(b).some((k) => ka.has(k)) || (a.rd || roads(a.u)).some((r) => (b.rd || roads(b.u)).includes(r))) drop.add(b);
  }
  return items.filter((x) => !drop.has(x));
}

// ---------- Beogradske elektrane ----------
const HOLD = 7; // posle toliko dana bez novog izveštaja stari više ne prikazujemo (npr. kraj grejne sezone)
const postedAt = (html) => { const m = html.match(/Posted at\s*(\d{1,2}):(\d{2})/i); return m ? `${+m[1]}:${m[2]}` : ""; };
// poslednji izveštaj o kvarovima važi dok ne stigne noviji; "as" je natpis "stanje od 22. 12. u 7:27"
export function holdReport(items, html, today = belgradeDay()) {
  const at = postedAt(html);
  return items.filter((x) => x.date && x.date >= plus(today, -HOLD)).map((x) => ({ ...x, u: x.u.replace(/\.{2,}$/, "."), as: dm(x.date) + (at ? " u " + at : ""), ...(x.date < today ? { old: 1, date: today } : {}) }));
}
// isto pravilo kad sajt toplane ne odgovori: sačuvani izveštaj prelazi u novi dan
export function carryReport(x, today = belgradeDay()) {
  if (x.sid !== "beo-elektrane" && x.sid !== "beo-toplovod") return x;
  const m = /^(\d+)\. (\d+)\./.exec(x.as || ""); if (!m || x.date >= today) return x;
  let d = iso(m[1], m[2], today.slice(0, 4)); if (d > today) d = iso(m[1], m[2], +today.slice(0, 4) - 1);
  return d >= plus(today, -HOLD) ? { ...x, date: today, old: 1 } : x;
}
// "Radovi na toplovodnoj mreži – Zemun" pa redovi "-Radovi na izgradnji toplovoda duž Ulice Teodora Hercla."
export function parseToplovod(html, today = belgradeDay()) {
  const art = html.match(/<article[\s\S]*?<\/article>/i)?.[0]; if (!art) throw new Error("nema članka (promenjen izgled?)");
  const date = wordDate(text(art.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i)?.[1] || "")); if (!date || date < plus(today, -HOLD)) return [];
  const as = dm(date) + (postedAt(art) ? " u " + postedAt(art) : ""), out = []; let o = "Beograd";
  for (const [, tag, inner] of art.matchAll(/<(h[2-5]|p)[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const t = lat(text(inner));
    if (/^h/i.test(tag)) { const m = t.match(/[–-]\s*([\p{Lu}][\p{L} ]+)$/u); if (m && /toplovod/i.test(t)) o = Addr.PLACES.bg.find((p) => low(p) === low(m[1].trim())) || "Beograd"; continue; }
    if (!/^[–-]/.test(t)) continue;
    const u = t.replace(/^[–-]\s*/, "").replace(/\.\s*$/, "").replace(/^Radovi na (?:toplovodnoj mreži|izgradnji toplovod\p{L}*(?: mreže)?)\s+/iu, "").replace(/^(?:u|duž)\s+/i, (m) => cap(m));
    out.push({ k: "h", s: "p", c: "bg", reg: "bg", ogr: "Beograd", o, date: today, t: "radovi u toku, mogući prekidi", u: "Radovi na toplovodu: " + u[0].toLowerCase() + u.slice(1), as, may: 1, src: BEO_RADOVI });
  }
  return out;
}

// ---------- vesti BVK-a (WordPress RSS) ----------
const WD = ["недеље", "понедељка", "уторка", "среде", "четвртка", "петка", "суботе"];
export function parseBvkVesti(xml, now = new Date()) {
  if (!/<rss[\s>]/.test(xml)) throw new Error("nije RSS");
  const today = belgradeDay(now), out = [], posts = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, x]) => ({ title: text(x.match(/<title>([\s\S]*?)<\/title>/)?.[1] || "").replace(/^<!\[CDATA\[|\]\]>$/g, ""), link: x.match(/<link>([\s\S]*?)<\/link>/)?.[1].trim(), at: new Date(x.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] || 0) }));
  const fixed = posts.filter((p) => p.at <= now && /нормализациј|поправљен|отклоњен|завршен/i.test(p.title));
  for (const p of posts) {
    if (!/без воде|прекид|искључењ/i.test(p.title) || fixed.includes(p)) continue;
    const day = belgradeDay(p.at); if (now - p.at > 3 * 864e5 || p.at > now) continue;
    const T = lat(p.title), os = [...new Set(NAMED.concat([["Zvezdara", /Zvezdar/i], ["Voždovac", /Voždov/i], ["Vračar", /Vračar/i], ["Rakovica", /Rakovic/i], ["Čukarica", /Čukaric/i], ["Palilula", /Palilul/i], ["Stari Grad", /Star\p{L}+ grad/iu], ["Savski Venac", /Savsk\p{L}+ v[ae]n/iu]]).filter(([, re]) => re.test(T)).map(([o]) => o))];
    const st = [...T.matchAll(/[Uu]lic\p{L}*\s+(\p{Lu}[\p{L}.]*(?:\s+\p{Lu}[\p{L}.]*)*)/gu)].map((m) => m[1].replace(/oj$/, "a"));
    // kasnija vest "u toku normalizacija" ili "popravljen kvar" za isto mesto ili ulicu: gotovo
    if (fixed.some((f) => f.at > p.at && (os.some((o) => named(lat(f.title)) === o) || st.some((s) => low(lat(f.title)).includes(low(s).slice(0, -2)))))) continue;
    if (!os.length) { const o = opstinaOf(st); os.push(o || "Beograd"); }
    const e = p.title.match(/до\s+(?:(недеље|понедељка|уторка|среде|четвртка|петка|суботе)\s+)?(?:у\s+)?(\d{1,2})(?:[.:](\d{2}))?\s*(?:час|сат|h)/i);
    let to = null, hm = "";
    if (e) { let n = e[1] ? (WD.indexOf(e[1].toLowerCase()) - new Date(day + "T12:00:00Z").getUTCDay() + 7) % 7 : 0; to = plus(day, n); hm = `${e[2].padStart(2, "0")}:${e[3] || "00"}`; }
    if (to && (to < today || (to === today && new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Belgrade", hour: "2-digit", minute: "2-digit" }).format(now) >= hm))) continue;
    for (const o of os) out.push({ k: "w", s: "k", c: "bg", reg: "bg", ogr: "Beograd", o, date: today, t: to === today ? "do " + hm : "do daljeg", u: tidy(T), as: dm(day) + " u " + new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Belgrade", hour: "numeric", minute: "2-digit" }).format(p.at).replace(/^0/, ""), ...(day < today ? { old: 1 } : {}), src: p.link, q: st });
  }
  return out;
}
// vest o ulici koja je već u planiranim radovima ili među kvarovima istog dana ne ide dvaput
export function dedupeVesti(items) {
  const other = items.filter((x) => /^bvk-(planirani|kvarovi)$/.test(x.sid));
  return items.filter((x) => x.sid !== "bvk-vesti" || !x.q?.length || !other.some((y) => y.date === x.date && x.q.some((s) => Addr.look(y, forms(s)[1]).hit)));
}
