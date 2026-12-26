// Preuzimanje i parsiranje isključenja: Elektrodistribucija Srbije (struja), BVK (voda, Beograd), Novi Sad, Subotica, Niš.
// Vodovodi i toplane ostalih gradova i Srbijagas su u gradovi.mjs.
// Bez zavisnosti: radi u Node 18+ (Netlify Functions) jer koristi ugrađeni fetch.
import { enrichBelgrade } from "./geo.mjs";
import { fixPlace } from "./place.mjs";
import { CITY_SOURCES } from "./gradovi.mjs";
import { BEO_RADOVI, PUTEVI, BVK_RSS, refreshBgp, parsePutevi, bridge, parseToplovod, holdReport, carryReport, parseBvkVesti, dedupeRadovi, dedupeVesti } from "./beograd.mjs";

export const EDS_BASE = "https://elektrodistribucija.rs";
export const EDS_PAGES = {
  bg: "/planirana-iskljucenja-beograd/Dan_%d_Iskljucenja.htm",
  ns: "/planirana-iskljucenja-srbija/NoviSad_Dan_%d_Iskljucenja.htm",
  kv: "/planirana-iskljucenja-srbija/Kraljevo_Dan_%d_Iskljucenja.htm",
  kg: "/planirana-iskljucenja-srbija/Kragujevac_Dan_%d_Iskljucenja.htm",
  ni: "/planirana-iskljucenja-srbija/Nis_Dan_%d_Iskljucenja.htm",
};
export const EDS_DAYS = 4;
export const BVK_KVAROVI = "https://www.bvk.rs/kvarovi-na-mrezi/";
export const BVK_PLANIRANI = "https://www.bvk.rs/planirani-radovi/";
export const BEO_KVAROVI = "https://beoelektrane.co.rs/poremecaji-u-snabdevanju/izvestaj-o-toplotnim-izvorima-i-predajnim-stanicama-kod-kojih-je-doslo-do-privremenog-prekida-u-isporuci-toplotne-energije/";
export const VIKNS_API = "https://www.vikns.rs/wp-json/wp/v2/posts?per_page=15&_fields=date,link,title,content";
export const BG_SAOBRACAJ = "https://www.beograd.rs/cir/servisne-informacije/saobracaj-i-prevoz/";
export const NS_GSP = "http://www.gspns.co.rs/aktuelno";
export const SUBOTICA_VIK = "https://vodovodsu.rs/informacije/8-servisne-informacije";
export const NIS_TOPLANA = "https://nitoplana.rs/posts/categories/obavestenja-o-radovima-i-prekidima-u-snabdevanju";
export const NSTOPLANA_API = "https://nstoplana.rs/wp-json/wp/v2/posts?per_page=10&_fields=date,link,title,content";

// ---------- pomoćne funkcije ----------
const CYR = { А:"A",Б:"B",В:"V",Г:"G",Д:"D",Ђ:"Đ",Е:"E",Ж:"Ž",З:"Z",И:"I",Ј:"J",К:"K",Л:"L",Љ:"Lj",М:"M",Н:"N",Њ:"Nj",О:"O",П:"P",Р:"R",С:"S",Т:"T",Ћ:"Ć",У:"U",Ф:"F",Х:"H",Ц:"C",Ч:"Č",Џ:"Dž",Ш:"Š" };
export const lat = (s) => s.replace(/[Ѐ-ӿ]/g, (ch) => {
  const up = ch.toUpperCase(); const r = CYR[up] ?? ch;
  return ch === up ? r : r.toLowerCase();
});
const ENT = { bdquo: "„", ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’", ndash: "–", mdash: "—", hellip: "…", amp:"&", lt:"<", gt:">", quot:'"', apos:"'", nbsp:" " };
export const decode = (s) => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
export const text = (html) => decode(html.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

const LOWER = new Set("potrošači potrošača kupci svi vikend naselja naselje naseljenog mesta mesto sela selo deo dela delovi ulice ulica ul reonu sporednih iz nje centra centar oko ostaju ostaje bez napona je put prilaz prol pr deo kraja kod broj br zaseok zaseoci područje kompletno ka".split(" "));
const UPPER = new Set("TS CS MZ JNA KV EDB SO".split(" "));
// Tekst pisan VELIKIM slovima pretvara u "Naslovna Slova"; mešoviti tekst ostavlja kakav jeste.
// današnji datum po beogradskom vremenu (server radi u UTC)
export const belgradeDay = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Belgrade", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
// smeće koje sajtovi ubacuju u tekst vesti (plejer za čitanje vesti i sl.)
const JUNK = [/Vaš pregledač ne podržava audio element\.?/gi, /Ваш претраживач не подржава аудио елемент\.?/gi, /Slušaj vest/gi, /Слушај вест/gi];
export function cleanItem(x) {
  const c = (s) => { let t = String(s); for (const r of JUNK) t = t.replace(r, " "); return t.replace(/\s{2,}/g, " ").trim(); };
  const y = { ...x, u: c(x.u || "") };
  if (x.n != null) { const n = c(x.n); if (n) y.n = n; else delete y.n; }
  return y;
}
// stavka je još važeća: njen datum ili kraj perioda nije pre danas
export const isCurrent = (x, today) => !!x.date && (x.to || x.date) >= today;

export function tidy(s) {
  s = lat(s).replace(/\s+/g, " ").replace(/^"|"$/g, "").trim();
  const letters = s.replace(/[^\p{L}]/gu, "");
  const upper = letters.replace(/[^\p{Lu}]/gu, "").length;
  if (letters.length > 3 && upper / letters.length > 0.6) {
    s = s.toLowerCase().replace(/(^|[\s(\-.,:;/])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
    s = s.replace(/\bBb\b/g, "bb").replace(/(\d)([A-ZĆČĐŠŽ])\b/g, (m, a, b) => a + b.toLowerCase());
    s = s.replace(/\b(I|U|Od|Do|Na|Za|Sa|Ka)\b/g, (w) => w.toLowerCase());
    // obične reči malim slovima, skraćenice velikim
    s = s.replace(/[\p{L}]+/gu, (w) => LOWER.has(w.toLowerCase()) ? w.toLowerCase() : UPPER.has(w.toUpperCase()) ? w.toUpperCase() : w);
    s = s.charAt(0).toUpperCase() + s.slice(1);
  }
  // razmak posle zareza između reči ("Nakučani,Šilopaj" → "Nakučani, Šilopaj"), brojeve ne diramo
  s = s.replace(/\s+,/g, ",").replace(/([\p{L}.)]),(?=\p{L})/gu, "$1, ").replace(/(\d),(?=\p{L}{2})/gu, "$1, ");
  // suvišan uvod u EDS opisima
  s = s.replace(/^bez napona (ostaju|ostaje)\s+(bez napona je\s+)?/i, "").replace(/^./, (c) => c.toUpperCase());
  return s.replace(/,\s*,/g, ",").replace(/\s+,/g, ",").replace(/,\s*$/, "").trim();
}
const titleWord = (s) => tidy(s).replace(/(^|\s)(\p{Ll})/gu, (m, a, b) => a + b.toUpperCase());

export function isoDate(s) {
  let m = s.match(/(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0];
  m = s.match(/(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4})/); if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}
const hhmm = (h, m) => `${String(h).padStart(2, "0")}:${String(m || 0).padStart(2, "0")}`;
export function timeRange(s) {
  const m = s.match(/(\d{1,2})[:.](\d{2})\s*[-–]\s*(\d{1,2})[:.](\d{2})/);
  return m ? `${hhmm(m[1], m[2])}–${hhmm(m[3], m[4])}` : s.trim();
}

const NS_SET = new Set(globalThis.Addr.PLACES.ns);
function cityOf(reg, ogr, o) {
  if (reg === "bg") return "bg";
  if (NS_SET.has(o) || ogr === "Novi Sad") return "ns";
  return "rs";
}

// ---------- Elektrodistribucija ----------
export function parseEds(html, reg, url) {
  const date = isoDate(text(html.match(/<b>([^<]*датум[^<]*)<\/b>/i)?.[1] || html));
  const out = [];
  for (const tr of html.match(/<tr[\s\S]*?<\/tr>/gi) || []) {
    const cells = (tr.match(/<td[\s\S]*?<\/td>/gi) || []).map(text);
    if (cells.length < 3 || /^(Општина|Огранак)$/.test(cells[0])) continue;
    let ogr, o, t, u;
    if (cells.length === 3) { [o, t, u] = cells; ogr = "Београд"; } else { [ogr, o, t, u] = cells; }
    const O = titleWord(o), OGR = titleWord(ogr);
    // "Novi Sad ; Ul. Kamenička", "Vršac: Danila Kiša…" → bez ponovljenog naziva mesta
    let U = tidy(u); const pre = U.match(/^([\p{L} .]{2,30}?)\s*[;:]\s*/u);
    if (pre && pre[1].trim().toLowerCase() === O.toLowerCase() && U.length > pre[0].length + 3) U = U.slice(pre[0].length).replace(/^./, (c) => c.toUpperCase());
    // "Lajkovac: …" pod Lazarevcem i "Ledinci ; …" pod Novim Sadom → pravo mesto
    out.push(fixPlace({ k: "e", s: "p", c: cityOf(reg, OGR, O), reg, ogr: OGR, o: O, date, t: timeRange(t), u: U, src: url }));
  }
  // EDS ponekad ponavlja isti red
  const seen = new Set();
  return out.filter((x) => { const key = [x.date, x.o, x.t, x.u].join("|"); if (seen.has(key)) return false; seen.add(key); return true; });
}

// ---------- BVK: kvarovi ----------
export function parseBvkKvarovi(html) {
  const out = [];
  const sections = html.split(/<section[^>]*av_toggle_section/i).slice(1);
  for (const sec of sections) {
    const date = isoDate(sec.match(/data-title="([^"]*)"/)?.[1] || "");
    let t = "";
    const tokens = sec.match(/<h\d[^>]*>[\s\S]*?<\/h\d>|<li>[\s\S]*?<\/li>/gi) || [];
    for (const tok of tokens) {
      if (/^<h/i.test(tok)) { const tt = text(tok); const m = tt.match(/(\d{1,2})[:.](\d{2})/); t = m ? `do ${hhmm(m[1], m[2])}` : tt; continue; }
      const m = tok.match(/<strong>([^<]+?):?\s*<\/strong>([\s\S]*)<\/li>/i);
      if (!m) continue;
      const o = titleWord(text(m[1]).replace(/:$/, ""));
      const u = tidy(text(m[2]).replace(/\s*–\s*/g, " – "));
      if (!u) continue;
      out.push({ k: "w", s: "k", c: "bg", reg: "bg", ogr: "Beograd", o, date, t: t || "do daljeg", u, src: BVK_KVAROVI });
    }
  }
  return out;
}

// ---------- BVK: planirani radovi ----------
const MONTHS = { јануар:1, фебруар:2, март:3, април:4, мај:5, јун:6, јул:7, август:8, септембар:9, октобар:10, новембар:11, децембар:12 };
export function parseBvkPlanirani(html, now = new Date()) {
  const out = [];
  // BVK piše "Нема планираних радова на водоводној мрежи" kad nema radova: to je ispravno prazno, nije greška
  if (/Нема\s+планираних\s+радова/i.test(html) && !/без воде ће остати/i.test(html)) return out;
  if (!/av_toggle_section/i.test(html)) throw new Error("nepoznat izgled stranice (nema spiska po danima)");
  const sections = html.split(/<section[^>]*av_toggle_section/i).slice(1);
  for (const sec of sections) {
    const titleDate = isoDate(sec.match(/data-title="([^"]*)"/)?.[1] || "");
    const body = sec.split(/toggle_content[^>]*>/i)[1] || "";
    // blokovi počinju sa <p><strong>OPŠTINA</strong></p>
    const parts = body.split(/<p>\s*<strong>([^<]{3,40})<\/strong>\s*<\/p>/i);
    for (let i = 1; i < parts.length; i += 2) {
      const name = parts[i].trim();
      if (name !== name.toUpperCase()) continue;
      const blk = parts[i + 1] || "";
      const tx = text(blk);
      let date = titleDate;
      const dm = tx.match(/(\d{1,2})\.\s*([а-ш]+)\s+(\d{4})/i);
      if (dm) { const mo = Object.entries(MONTHS).find(([k]) => dm[2].toLowerCase().startsWith(k.slice(0, 3)))?.[1]; if (mo) date = `${dm[3]}-${String(mo).padStart(2, "0")}-${dm[1].padStart(2, "0")}`; }
      const tm = tx.match(/од\s*(\d{1,2})[.:](\d{2})\s*до\s*(\d{1,2})[.:](\d{2})/i);
      const t = tm ? `${hhmm(tm[1], tm[2])}–${hhmm(tm[3], tm[4])}` : "tokom dana";
      // ulice: rečenica posle "без воде ће остати потрошачи" + stavke liste
      // "…потрошачи у Вишњичкој улици" → "U Višnjičkoj ulici" (padež ostaje, zato zadržavamo "u")
      let where = (tx.split(/без воде ће остати потрошачи/i).pop() || "").split(/За најнужније|Молимо потрошаче/)[0];
      where = where.replace(/^[\s:,]+/, "").replace(/^у\s*:\s*/i, "").replace(/\s*(НАСЕЉИМА|УЛИЦАМА)\s*:\s*/g, " ").replace(/,?\s+и\s+/g, ", ").replace(/\s*,\s*/g, ", ").replace(/[.,\s]+$/, "");
      out.push({ k: "w", s: "p", c: "bg", reg: "bg", ogr: "Beograd", o: titleWord(name), date, t, u: tidy(where) || "Delovi opštine", src: BVK_PLANIRANI });
    }
  }
  if (sections.length && !out.length) throw new Error("stranica ima radove, ali nijedan nije pročitan (promenjen izgled?)");
  // keširana kopija: svi radovi su stariji od juče → server nam je vratio staru stranicu
  const yday = belgradeDay(new Date(now.getTime() - 864e5));
  if (out.length && out.every((x) => x.date && x.date < yday)) throw new Error("stara kopija stranice (najnoviji rad " + out.map((x) => x.date).sort().pop() + ")");
  return out;
}

// ---------- zajedničko: datum napisan rečima ("2. децембра 2026", "02 дец 2026") ----------
const MON = ["јан","феб","мар","апр","мај","јун","јул","авг","сеп","окт","нов","дец"];
const MON_L = ["jan","feb","mar","apr","maj","jun","jul","avg","sep","okt","nov","dec"];
export function wordDate(s) {
  const m = s.replace(/(\d)\s+\./g, "$1.").match(/(\d{1,2})\.?\s+([\p{L}]{3,})\.?,?\s+(\d{4})/u);
  if (!m) return null;
  const p = m[2].toLowerCase().slice(0, 3);
  let i = MON.indexOf(p); if (i < 0) i = MON_L.indexOf(p); if (i < 0) return null;
  return `${m[3]}-${String(i + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

// ---------- Beogradske elektrane: dnevni izveštaj o prekidima grejanja ----------
export function parseBeoKvarovi(html, url = BEO_KVAROVI) {
  const art = html.match(/<article[\s\S]*?<\/article>/i)?.[0] || html;
  const date = wordDate(text(art.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i)?.[1] || ""));
  const out = [];
  for (const p of art.match(/<p[^>]*>[\s\S]*?<\/p>/gi) || []) {
    const line = text(p);
    if (!/^[–-]/.test(line)) continue;
    const body = line.replace(/^[–-]\s*/, "");
    const [addr, ...rest] = body.split(/\s+[–-]\s+/);
    const paren = (addr.match(/\(([^)]*)\)/) || [])[1];
    const a = tidy(addr.replace(/\s*\([^)]*\)/g, "")) + (paren ? ` (${paren.trim().toLowerCase()})` : "");
    const u = a + (rest.length ? " – " + rest.join(" – ") : "");
    out.push({ k: "h", s: "k", c: "bg", reg: "bg", ogr: "Beograd", o: "Beograd", date, t: "do otklanjanja", u, src: url });
  }
  return out;
}

// ---------- Vodovod i kanalizacija Novi Sad (WordPress API) ----------
const NS_PLACES = { "Сремским Карловцима":"Sremski Karlovci", "Каћу":"Kać", "Лединцима":"Ledinci", "Футогу":"Futog", "Ветернику":"Veternik", "Петроварадину":"Petrovaradin", "Бегечу":"Begeč", "Ковиљу":"Kovilj", "Ченеју":"Čenej", "Руменки":"Rumenka", "Кисачу":"Kisač", "Буковцу":"Bukovac", "Сремској Каменици":"Sremska Kamenica", "Будисави":"Budisava", "Степановићеву":"Stepanovićevo" };
const NS_WHOLE = Object.fromEntries(Object.values(NS_PLACES).map((v) => [v, v]));
const hours = (s) => { const m = s.match(/(\d{1,2})(?:[.:](\d{2}))?/); return m ? hhmm(m[1], m[2]) : ""; };
export function parseVikNs(posts) {
  const out = [];
  for (const p of posts) {
    if (!/najava-radova/.test(p.link)) continue;
    const date = isoDate(text(p.title.rendered)) || p.date.slice(0, 10);
    for (const para of p.content.rendered.match(/<p[^>]*>[\s\S]*?<\/p>/gi) || []) {
      const tx = text(para);
      if (!/без воде ће/i.test(tx)) continue;
      const kvar = /хавариј/i.test(tx);
      let t = "tokom dana";
      const r = tx.match(/од\s+(\d{1,2}(?:[.:]\d{2})?)\s+до\s+(\d{1,2}(?:[.:]\d{2})?)\s+сат/i);
      const d = tx.match(/(?:^|\s)до\s+(\d{1,2}(?:[.:]\d{2})?)\s+сат/i);
      if (r) t = `${hours(r[1])}–${hours(r[2])}`; else if (d) t = `do ${hours(d[1])}`;
      let where = (tx.split(/\sбити\s+/i)[1] || "").replace(/\.\s*$/, "").trim();
      let o = "Novi Sad";
      for (const [loc, name] of Object.entries(NS_PLACES)) {
        if (where.endsWith(" у " + loc)) { o = name; where = where.slice(0, -(" у " + loc).length); }
      }
      let u = tidy(where.replace(/^улице\s+/i, ""));
      if (NS_WHOLE[u]) { o = u; u = "Celo naselje"; }
      out.push({ k: "w", s: kvar ? "k" : "p", c: "ns", reg: "ns", ogr: "Novi Sad", o, date, t, u: u.charAt(0).toUpperCase() + u.slice(1), src: p.link });
    }
  }
  return out;
}

// ---------- Novosadska toplana (WordPress API) ----------
export function parseNsToplana(posts) {
  const out = [];
  for (const p of posts) {
    if (!/ПРЕКИД|PREKID/i.test(p.title.rendered)) continue;
    const html = p.content.rendered;
    const tx = text(html);
    const date = wordDate(tx) || p.date.slice(0, 10);
    const st = tx.match(/од\s+(\d{1,2}(?:[.:]\d{2})?)\s+(?:часова|сати|час)/i);
    const norm = tx.match(/Нормализација[\s\S]{0,160}?\sу\s+([\p{L}\s]+?)\s+часовима/iu)?.[1];
    let t = st ? `od ${hours(st[1])}` : "tokom dana";
    let streets = (html.match(/<li[^>]*>[\s\S]*?<\/li>/gi) || []).map(text);
    if (!streets.length) streets = (tx.match(/–\s*[^–]+?(?=\s*–|\s*Нормализација|$)/g) || []).map((x) => x.replace(/^–\s*/, ""));
    let u = tidy(streets.map((x) => x.replace(/[;.]\s*$/, "")).join(", "));
    if (norm) u += ` (grejanje se vraća u ${lat(norm).toLowerCase()} časovima)`;
    out.push({ k: "h", s: /хавариј/i.test(tx) ? "k" : "p", c: "ns", reg: "ns", ogr: "Novi Sad", o: "Novi Sad", date, t, u: u || "Delovi grada", src: p.link });
  }
  return out;
}

// ---------- opšti čitač obaveštenja pisanih kao tekst (Subotica, Niš) ----------
// "Радови ће се изводити 24.11, 25.11. и 26.11.2026. ... од 09:00 до 16:00 часова неће бити испоруке ... у следећим објектима: Мокрањчева 65, 67."
export function parseProse(tx, meta) {
  tx = tx.replace(/\s+/g, " ").trim();
  if (!/прекид|неће бити испоруке|без воде|без грејања|обуставља се испорука/i.test(tx)) return [];
  // datumi: 24.11, 25.11. и 26.11.2026  |  02.12.2026.  |  2. децембра 2026
  const dates = [];
  const yearM = tx.match(/\b(20\d{2})\b/); const year = yearM ? yearM[1] : String(new Date().getFullYear());
  for (const m of tx.matchAll(/(?<![\d.\/])(\d{1,2})\.\s?(\d{1,2})\.?(?:\s?(20\d{2}))?(?![\d\/])/g)) {
    const d = +m[1], mo = +m[2]; if (d < 1 || d > 31 || mo < 1 || mo > 12) continue;
    dates.push(`${m[3] || year}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  }
  const wd = wordDate(tx); if (wd) dates.push(wd);
  const uniq = [...new Set(dates)].sort();
  if (!uniq.length && meta.fallbackDate) uniq.push(meta.fallbackDate);
  // vreme
  let t = "tokom dana";
  const r = tx.match(/од\s+(\d{1,2}(?:[.:]\d{2})?)\s+до\s+(\d{1,2}(?:[.:]\d{2})?)\s*(?:час|сат|h)/i);
  const st = tx.match(/од\s+(\d{1,2}(?:[.:]\d{2})?)\s*(?:час|сат|h)/i);
  if (r) t = `${hours(r[1])}–${hours(r[2])}`; else if (st) t = `od ${hours(st[1])}`;
  // mesta: posle "следећим улицама/објектима:" do kraja rečenice
  let where = (tx.match(/следећ(?:им|ој)\s+(?:улицама|улици|објектима|објекту|деловима)\s*:?\s*(.+?)(?:\.\s+(?=[А-ШЂЈЉЊЋЏ])|\.?$)/) || [])[1] || "";
  const mz = (tx.match(/у\s+МЗ\s+([^,]+?),/) || [])[1];
  let u = tidy(where.replace(/,?\s+и\s+/g, ", "));
  if (mz) u += ` (MZ ${lat(mz)})`;
  if (!u) return [];
  return uniq.map((date) => ({ ...meta.base, date, t, u, src: meta.src }));
}
const absUrl = (base, href) => new URL(href, base).href;
export function listLinks(html, base, re) {
  return [...new Set([...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]).filter((h) => re.test(h)).map((h) => absUrl(base, h)))];
}
export const subOgText = (html) => decode(html.match(/property="og:description" content="([^"]*)"/)?.[1] || "");
export const nisPostText = (html) => text((html.split(/<!-- Post content -->/)[1] || "").split(/&mdash;/)[0]);
export const SUB_BASE = { k: "w", s: "p", c: "rs", reg: "su", ogr: "Subotica", o: "Subotica" };
export const NIS_BASE = { k: "h", s: "p", c: "rs", reg: "ni", ogr: "Niš", o: "Niš" };

async function scrapeList(listUrl, linkRe, toText, base, max = 6) {
  const html = await get(listUrl);
  const links = listLinks(html, listUrl, linkRe).slice(0, max);
  const out = [];
  for (const l of links) {
    try { const tx = toText(await get(l)); out.push(...parseProse(tx, { base: { ...base, s: /хавариј|квар/i.test(tx) ? "k" : "p" }, src: l })); } catch (e) { /* jedan članak ne sme da obori ostale */ }
  }
  return out;
}

// ---------- radovi na putu / zatvorene ulice ----------
const MONTH_IDX = (w) => { const p = w.toLowerCase().slice(0, 3); let i = MON.indexOf(p); if (i < 0) i = MON_L.indexOf(p); return i < 0 ? null : i + 1; };
const iso3 = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
// "од 01. до 08. децембра 2026" | "од 14. новембра до 16. децембра 2026" | "од 25. 11. до 31. 12. 2026" | "26 и 27. новембра 2026"
export function parseRange(tx, fallbackYear = new Date().getFullYear()) {
  tx = tx.replace(/\s+/g, " ");
  const M = "(?:(\\d{1,2})\\.|([\\p{L}]{3,}))";
  const re = new RegExp(`(?:од\\s+)?(\\d{1,2})\\.?\\s*(?:${M}\\s*)?(?:(\\d{4})\\.?\\s*(?:године\\s*)?)?(?:до|и)\\s+(\\d{1,2})\\.\\s*${M}\\s*(\\d{4})?`, "u");
  const m = tx.match(re);
  if (!m) return null;
  const [, d1, m1n, m1w, y1, d2, m2n, m2w, y2] = m;
  const mo2 = m2n ? +m2n : MONTH_IDX(m2w || "");
  const mo1 = m1n ? +m1n : m1w ? MONTH_IDX(m1w) : mo2;
  if (!mo1 || !mo2 || mo1 > 12 || mo2 > 12 || +d1 > 31 || +d2 > 31) return null;
  const yE = +(y2 || y1 || fallbackYear), yS = +(y1 || (mo1 > mo2 ? yE - 1 : yE));
  return { from: iso3(yS, mo1, +d1), to: iso3(yE, mo2, +d2) };
}
const ddmm = (iso) => iso.slice(8, 10) + "." + iso.slice(5, 7) + ".";
const radoviLabel = (s) => {
  s = s.replace(/\s+(од|у периоду)\s+\d.*$/u, "").replace(/[.,\s]+$/, "");
  s = s.replace(/^.*?((?:извођења\s+)?(?:радов\S*|редовн\S* одржавањ\S*|асфалтир\S*|одржавањ\S*))/iu, "$1");
  s = s.replace(/^извођења\s+/i, "").replace(/^(радов\S*|редовн\S* одржавањ\S*|асфалтир\S*|одржавањ\S*)\s*/iu, "Радови ");
  return lat(s).trim();
};
const BG_GO = /\(?\s*ГО\s+([\p{Lu}][\p{L}]+(?:\s+[\p{Lu}][\p{L}]+)?)/u;

// Grad Beograd, Servisne informacije → Saobraćaj i prevoz (jedan članak)
export function parseBgSaobracaj(html, url) {
  const title = text(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || "").replace(/^САОБРАЋАЈ И ПРЕВОЗ:\s*/i, "");
  const paras = (html.match(/<p[^>]*>[\s\S]*?<\/p>/gi) || []).map(text).filter((p) => p.length > 40).slice(0, 5);
  const body = paras.join(" ");
  if (!/радов|одржавањ|асфалтир|затвар|обустав|заузећ/i.test(title + " " + body)) return [];
  const r = parseRange(title + " " + body);
  if (!r) return [];
  const u = radoviLabel(title);
  if (!/радов/i.test(lat(u).replace(/Radovi/, "радов"))) return [];
  const go = (body.match(BG_GO) || [])[1];
  const detail = (paras.find((p) => /затвор|заузећ|затварањ|онемогућ/i.test(p)) || "").replace(/\s*у периоду\s+од[^.]*\./g, ".").match(/[^.:]*(?:затвор|заузећ|затварањ|онемогућ)[^.:]*[.:]/i)?.[0].replace(/,?\s*због чега.*$|:$/, ".").replace(/\.\.$/, ".") || "";
  return [{ k: "r", s: "p", c: "bg", reg: "bg", ogr: "Beograd", o: go ? titleWord(go) : "Beograd", date: r.from, to: r.to, t: "do " + ddmm(r.to), u, n: detail ? lat(detail).trim().slice(0, 220) : "", src: url }];
}

// JGSP Novi Sad → "Измене у саобраћају" (jedna strana sa više vesti)
export function parseNsGsp(html, url = NS_GSP) {
  const out = [];
  for (const blk of html.split(/<div class=vest>/i).slice(1)) {
    const ptx = (blk.match(/<p[^>]*>[\s\S]*?<\/p>/gi) || []).map(text);
    const p = ptx.find((x) => /У складу са решењем/i.test(x));
    if (!p) continue;
    const r = parseRange(p); if (!r) continue;
    const why = (p.match(/због\s+(.+?)\.?$/) || [])[1]; if (!why) continue;
    const lines = (p.match(/линија\s+број\s+([^,]*?(?:,\s*[\dА-Яа-яA-Za-z]+)*(?:\s+и\s+[\dА-Яа-яA-Za-z]+)?)\s+(?:због|привремено)/) || [])[1];
    out.push({ k: "r", s: "p", c: "ns", reg: "ns", ogr: "Novi Sad", o: "Novi Sad", date: r.from, to: r.to, t: "do " + ddmm(r.to), u: radoviLabel(why), n: lines ? "Izmenjene trase autobuskih linija " + lat(lines) : "", src: url });
  }
  return out;
}

// ---------- preuzimanje ----------
// Netlify zakazanoj funkciji daje 30 s, pa nijedan izvor ne sme da čeka duže od 10 s
async function get(url, { fresh = false, until = "", ms = 8000 } = {}) {
  // fresh: zaobiđi keš sajta (BVK je serverima vraćao kopiju staru više od dva meseca)
  const u = fresh ? url + (url.includes("?") ? "&" : "?") + "nc=" + Date.now() : url;
  const headers = { "user-agent": "BezStrujeIVode/1.0 (+https://bezstrujeivode.rs)" };
  if (fresh) Object.assign(headers, { "cache-control": "no-cache", pragma: "no-cache" });
  const r = await fetch(u, { headers, cache: "no-store", signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  if (!until || !r.body) return r.text();
  // velike strane (bgprevoz.rs ima i po 3 MB mapa): čitaj samo do traženog teksta
  const rd = r.body.getReader(), dec = new TextDecoder(); let s = "";
  for (;;) { const { done, value } = await rd.read(); if (done) return s + dec.decode(); const n = s.length; s += dec.decode(value, { stream: true }); if (s.indexOf(until, Math.max(0, n - 100)) >= 0) { rd.cancel().catch(() => {}); return s; } }
}

// Stranica kvarova uvek nosi današnji ili jučerašnji datum. Ako je najnoviji datum stariji
// od 2 dana, dobili smo zastarelu kopiju: bolje prijaviti grešku (vidi se na /status) nego tiho
// prikazivati stare kvarove.
export function assertFresh(items, label, maxDays = 2, now = new Date()) {
  if (!items.length) return items;
  const newest = items.map((x) => x.date).filter(Boolean).sort().pop();
  if (!newest) return items;
  const age = (now - new Date(newest + "T12:00:00")) / 864e5;
  if (age > maxDays) throw new Error(`${label} vraća staru stranicu (najnoviji datum ${newest})`);
  return items;
}

const readCity = async (s, url = s.url, parse = s.parse) => { const h = await get(url); return s.follow ? s.follow(h, get, belgradeDay()) : parse(h); };

// Jednom, posle uvođenja novih gradova: stare objave od početka brojanja, da ocena ulice i lista
// "Gde je najviše kvarova" ne krenu od nule. Vraća samo prošle dane.
export async function cityPast(from) {
  const today = belgradeDay();
  const all = await Promise.all(CITY_SOURCES.filter((s) => s.k !== "g").map((s) => readCity(s, s.url.replace(/per_page=\d+/, "per_page=40"), s.old || s.parse).catch(() => [])));
  return all.flat().map(cleanItem).filter((x) => x.date && x.date >= from && x.date < today);
}

// Izvor koji ovog sata nije odgovorio: zadrži njegove prošle najave koje i dalje važe, da ne nestanu sa sajta.
export function keepFailed(data, prev, today = belgradeDay()) {
  const bad = new Set(Object.entries(data.sources || {}).filter(([, s]) => s.err).map(([id]) => id));
  const key = (x) => [x.date, x.k, x.o, x.t, x.u].join("|"), have = new Set(data.items.map(key));
  const kept = (prev?.items || []).filter((x) => bad.has(x.sid)).map((x) => carryReport(x.sid === "putevi" && !x.m ? { ...x, ...bridge(x.u) } : x, today)).filter((x) => isCurrent(x, today) && !have.has(key(x)));
  if (kept.length) { data.items = dedupeRadovi([...data.items, ...kept]); data.items.sort((a, b) => a.date.localeCompare(b.date) || a.c.localeCompare(b.c) || a.o.localeCompare(b.o, "sr")); data.count = data.items.length; }
  return kept.length;
}

// Netlify zakazanu funkciju posle 15 s smatra neuspelom i pušta je ponovo, zato nijedan izvor ne čeka duže od ovoga.
// Ko ne stigne, čeka sledeći sat, a njegove prošle najave ostaju na sajtu (keepFailed).
// Izuzetak su Putevi Srbije: njihova strana se otvara tek posle 7–8 s, pa ima svoj rok i čeka se uporedo sa opštinama.
const SOURCE_MS = 9000, SLOW_MS = 12000;
const inTime = (p, ms = SOURCE_MS) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error("predugo čeka odgovor")), ms); })]).finally(() => clearTimeout(t)); };

export async function scrapeAll({ geoCache, bgp = {} } = {}) {
  const t0 = Date.now();
  const items = [], errors = [];
  const jobs = [], late = [];
  // stanje po izvoru za nadzor: koliko stavki je doneo i da li je pukao
  const sources = {};
  const track = (id, p, label, slow) => {
    sources[id] = sources[id] || { n: 0, err: null };
    (slow ? late : jobs).push(inTime(p, slow ? SLOW_MS + 200 : SOURCE_MS).then((x) => { for (const i of x) i.sid = id; (slow || items).push(...x); sources[id].n += x.length; })
      .catch((e) => { const m = (label ? label + ": " : "") + e.message; errors.push(m); sources[id].err = m; }));
  };
  for (const [reg, p] of Object.entries(EDS_PAGES)) {
    sources["eds-" + reg] = { n: 0, err: null };
    for (let d = 0; d < EDS_DAYS; d++) {
      const url = EDS_BASE + p.replace("%d", d);
      // stranice za dalje dane ponekad ne postoje (404), to nije greška
      track("eds-" + reg, get(url).then((h) => parseEds(h, reg, url)).catch((e) => { if (/^404/.test(e.message)) return []; throw e; }), "EDS " + reg);
    }
  }
  track("bvk-kvarovi", get(BVK_KVAROVI, { fresh: true }).then(parseBvkKvarovi).then((x) => assertFresh(x, "BVK kvarovi")), "BVK kvarovi");
  track("bvk-planirani", get(BVK_PLANIRANI, { fresh: true }).then(parseBvkPlanirani), "BVK planirani");
  track("bvk-vesti", get(BVK_RSS, { fresh: true }).then((x) => parseBvkVesti(x)), "BVK vesti");
  track("beo-elektrane", get(BEO_KVAROVI).then((h) => holdReport(parseBeoKvarovi(h), h)), "Beogradske elektrane");
  track("beo-toplovod", get(BEO_RADOVI).then((h) => parseToplovod(h)), "Radovi na toplovodu");
  track("bg-prevoz", refreshBgp(bgp, get), "Sekretarijat za javni prevoz");
  const spori = []; track("putevi", get(PUTEVI, { ms: SLOW_MS }).then((h) => parsePutevi(h)), "Putevi Srbije", spori);
  track("vik-ns", get(VIKNS_API).then((h) => parseVikNs(JSON.parse(h))), "ViK Novi Sad");
  track("vik-subotica", scrapeList(SUBOTICA_VIK, /\/8-servisne-informacije\/[^"]+/, subOgText, SUB_BASE), "Subotica");
  track("nis-toplana", scrapeList(NIS_TOPLANA, /nitoplana\.rs\/posts\/(?!categories)/, nisPostText, NIS_BASE), "Niš toplana");
  track("bg-saobracaj", (async () => {
    const list = await get(BG_SAOBRACAJ);
    const links = listLinks(list, BG_SAOBRACAJ, /saobracaj-i-prevoz\/a\d+\//).slice(0, 12);
    if (!links.length) throw new Error("nema članaka na stranici (promenjen izgled?)");
    // članci se preuzimaju istovremeno, ne jedan po jedan
    const res = await Promise.all(links.map((l) => get(l).then((h) => parseBgSaobracaj(h, l)).catch(() => [])));
    return res.flat();
  })(), "Beograd saobraćaj");
  track("gsp-ns", get(NS_GSP).then(parseNsGsp), "GSP Novi Sad");
  track("ns-toplana", get(NSTOPLANA_API).then((h) => parseNsToplana(JSON.parse(h))), "Novosadska toplana");
  for (const s of CITY_SOURCES) track(s.id, readCity(s), s.o + " " + s.who);
  await Promise.all(jobs);
  // opštine za adrese Beogradskih elektrana (sa kešom, da se ista adresa ne traži ponovo)
  // bez prošlih stavki i bez smeća iz teksta (isto pravilo kao na sajtu)
  const today = belgradeDay();
  const kept = items.map(cleanItem).filter((x) => isCurrent(x, today));
  items.length = 0; items.push(...dedupeVesti(dedupeRadovi(kept)));
  if (geoCache) { try { await enrichBelgrade(items, geoCache, { maxLookups: 8, deadline: t0 + 10500 }); } catch (e) { errors.push("geo: " + e.message); } }
  await Promise.all(late);
  if (spori.length) { const all = dedupeRadovi([...items, ...spori.map(cleanItem).filter((x) => isCurrent(x, today))]); items.length = 0; items.push(...all); }
  for (const x of items) { delete x.q; delete x.rd; delete x.ng; } // pomoćna polja za prepoznavanje
  items.sort((a, b) => (a.date || "").localeCompare(b.date || "") || a.c.localeCompare(b.c) || a.o.localeCompare(b.o, "sr"));
  return { fetched: new Date().toISOString(), count: items.length, errors, sources, items };
}
