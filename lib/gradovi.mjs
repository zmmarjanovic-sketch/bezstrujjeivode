// Vodovodi i toplane po gradovima, i Srbijagas. Svaki izvor piše obaveštenja običnim rečenicama
// ("Zbog kvara… u utorak od 8 do 14 časova bez vode će biti potrošači u ulici…"), pa jedan čitač
// iz rečenice vadi datum, vreme i mesto, a posebna pravila imaju samo Kragujevac, Kruševac, Niš i Zrenjanin.
// Kad mesto ne može da se izdvoji, ostaje cela rečenica: bolje duži tekst nego propušteno isključenje.
import "../public/addr.js";
import { lat, decode, text, tidy } from "./scrape.mjs";
const { PLACES, nrm } = globalThis.Addr;

// ---------- tekst ----------
// HTML → redovi latinicom (jedan pasus, stavka spiska ili naslov = jedan red)
export function lines(html) {
  const s = String(html).replace(/\[\/?vc_[^\]]*\]/g, "\n").replace(/<(style|script|figure)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|h\d|li|div|ul|ol|tr)>|<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "");
  return lat(decode(s)).replace(/[  \u200b]/g, " ").split("\n").map((x) => x.replace(/\s+/g, " ").replace(/\bveceras\b/gi, "večeras").trim()).filter(Boolean);
}
// spisak koji počinje dvotačkom vraća se u isti red ("…sledećih ulica:" + stavke)
function joinLists(L) {
  const out = [];
  let open = false;
  for (const l of L) {
    if (open && !NOISE.test(l) && !/^(prekid|takođe|bez vode)/i.test(l) && l.length < 160) { out[out.length - 1] += (/[:,;]$|\si$/.test(out[out.length - 1]) || /^i\s/i.test(l) ? " " : ", ") + l.replace(/^[-–*•]\s*/, ""); if (/[^\d]\.$/.test(l)) open = false; continue; }
    out.push(l); open = /:$/.test(l);
  }
  return out;
}
const NOISE = /^(obaveštenje (?:o|za)|za informacij|za dodatn|zahvalj|molimo|mole se|nakon|po završetku|po zavrsetku|sanacija|ekip[ae]|normalizacija|završetak|zavrsetak|poštovan|fotografija|ilustracija|jkp|jp |prilikom|vodosnabdevanje će|potrošačima|usled stabil|za sve|u ostalim|unapred|posle |s poštovanjem|naredna|kontakt|služba|dežurn|obaveštenje potrošač|u slučaju|u slucaju|ukoliko|procena|zbog specifičnosti terena|zbog obima|upravo|jp „srbijagas“ [–-])/i;
// rečenice: tačka iza broja ("7. jula", "16. divizije") i skraćenice nisu kraj
export function sentences(l) {
  return l.replace(/(\d)\.\s+(?=(?:Zbog|Usled|Sanacij|Ekip|Prekid|Normaliz|Molimo|Mole|Nakon|Potroša|Zahval|U toku|Tokom|Takođe|U ostalim|Voda|Radovi|Očekuje|Procen))/g, "$1.\n").replace(/([.!?])\s+(?=[„"(]?\p{Lu})/gu, (m, p, at) => (/(?<!\p{L})(?:ul|Ul|br|Br|dr|Dr|sv|Sv|god|prof|Prof|gen|sl|tzv|\p{Lu})$|\d$/u.test(l.slice(0, at)) && !/\b20\d\d$/.test(l.slice(0, at)) ? m : p + "\n"))
    .split("\n").map((x) => x.trim()).filter(Boolean);
}

// ---------- datum ----------
const MON = ["jan", "feb", "mar", "apr", "maj", "jun", "jul", "avg", "sep", "okt", "nov", "dec"];
const iso = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
export const plusDay = (d, n) => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const NUMD = /(?<![\d.\/])(\d{1,2})\s?[.\/]\s?(\d{1,2})\s?[.\/]\s?(20\s?\d\s?\d)(?!\d)\.?/g;
const WORDD = /(?:(ponedelj\p{L}*|utor\p{L}*|sred\p{L}*|četvrt\p{L}*|pet(?:ak|ka)|subot\p{L}*|nedelj\p{L}*|dana|danas|od|do|i)\s*,?\s*)?(\d{1,2})\s?\.\s?(jan|feb|mar|apr|maj|jun|jul|avg|sep|okt|nov|dec)\p{L}*(?:\s+(20\d\d))?\.?/giu;
// svi datumi iz teksta, u razumnom rasponu oko dana objave (naziv ulice "29. novembra" nije datum)
export function datesOf(s, posted) {
  const ok = (d) => d >= plusDay(posted, -4) && d <= plusDay(posted, 21), out = [];
  for (const m of s.matchAll(NUMD)) { const d = iso(m[3].replace(/\s/g, ""), +m[2], +m[1]); if (+m[2] <= 12 && ok(d)) out.push({ d, at: m.index, end: m.index + m[0].length }); }
  for (const m of s.matchAll(WORDD)) {
    if (!m[1] && !m[4]) continue;
    const mo = MON.indexOf(m[3].toLowerCase()) + 1;
    for (const y of m[4] ? [m[4]] : [+posted.slice(0, 4), +posted.slice(0, 4) + 1]) { const d = iso(y, mo, +m[2]); if (ok(d)) { out.push({ d, at: m.index, end: m.index + m[0].length }); break; } }
  }
  return out.sort((a, b) => a.at - b.at);
}

// ---------- vreme ----------
const H = "(\\d{1,2})(?:\\s?[.:,]\\s?(\\d{2}))?(?!\\d)";
const U = "\\s*(?:časova|časa|čas|sati|sata|sat|h|x|č)(?!\\p{L})\\.?";
const R_RANGE = new RegExp(`(?:od\\s+)?(?<![\\d.\\/])${H}(?:${U}(?:\\s*30\\s*[′'’])?)?(?:\\s+(?:ujutru|večeras))?\\s*,?\\s*(?:pa\\s+(?:sve\\s+)?)?(?:do|[-–])\\s*${H}(?:${U}(?:\\s+ujutru(?:\\s+narednog dana)?)?|\\s+ujutru)`, "iu");
const R_END = new RegExp(`(?:najkasnije\\s+|najverovatnije\\s+)?(?<!\\p{L})do\\s+(?:večeras\\s+(?:do|u)\\s+)?(?:${H}${U}|(\\d{1,2}):(\\d{2})(?!\\d))`, "iu");
const R_ETA = new RegExp(`(?<!\\p{L})(?:oko|posle)\\s+${H}${U}`, "iu"); // samo uz "očekuje se", "biće završeni"
const R_START = new RegExp(`(?:počev\\s+)?(?<!\\p{L})(?:od|u|oko)\\s+${H}(?:\\s+i\\s+(\\d{2}))?${U}`, "iu");
const R_START2 = /(?:počev\s+)?(?<!\p{L})od\s+(\d{1,2})[:.](\d{2})(?=\s*(?:,?\s*(?:pa\s+)?do\s+(?:završetka|kraja)|$))/iu;
const DONE = /(?:,?\s*(?:pa\s+)?do\s+završetka\s+radova)/i;
const hm = (h, m) => (+h > 24 || +(m || 0) > 59 ? null : `${String(h).padStart(2, "0")}:${m || "00"}`);
// → { t, strip }: vreme za prikaz i tekst bez vremena
export function timeOf(s, { fault = false, eta = false } = {}) {
  let rest = s, t = null, start = null, end = null, m = s.match(R_RANGE);
  if (m && hm(m[1], m[2]) && hm(m[3], m[4])) { start = hm(m[1], m[2]); end = hm(m[3], m[4]); rest = rest.replace(m[0], " "); }
  else {
    m = rest.match(R_END) || (eta ? rest.match(R_ETA) : null);
    if (m) { const h = m[1] || m[3], mi = m[2] || m[4]; if (hm(h, mi)) { end = /večeras/i.test(s) && +h === 12 ? "24:00" : hm(h, mi); rest = rest.replace(m[0], " "); } }
    m = rest.match(R_START) || rest.match(R_START2)?.map((x, i) => (i === 3 ? undefined : x)); if (m && hm(m[1], m[3] || m[2])) { start = hm(m[1], m[3] || m[2]); rest = rest.replace(m[0], " "); }
  }
  for (let i = 0; i < 3; i++) rest = rest.replace(R_RANGE, " ").replace(R_END, " ").replace(R_START, " ").replace(R_START2, " "); // isto vreme ponovljeno uz drugo mesto
  const open = DONE.test(rest);
  rest = rest.replace(new RegExp(DONE, "gi"), " ").replace(/\bu (?:vremenskom )?(?:periodu|vremenu|terminu|razdoblju)(?= (?:od )?(?:\s|,|$|bez|dođe|doći|biće|a\b))/gi, " ");
  if (start && end) t = `${start}–${end}`; else if (end) t = "do " + end; else if (start) t = "od " + start;
  else t = fault ? "do otklanjanja" : open ? "do kraja radova" : "tokom dana";
  return { t, start, end, rest: rest.replace(/\s+/g, " ") };
}

// ---------- mesto ----------
const OUT = {
  w: /bez\s+(?:pijaće\s+)?vod(?:e|osn\p{L}+)|bez\s+(?=\s*biće)|p[re]{1,3}kid\p{L}*\s+(?:(?:u|pri)\s+)?(?:vodosn\p{L}+|snabdevanj\p{L}+\s+vod\p{L}+|distribucij\p{L}+(?:\s+\p{L}+){0,2}\s+vode)|prekid\p{L}*\s+(?:do\s+)?|(?:prekinut\p{L}*|prekinuti|obustavljen\p{L}*)\s+(?:im\s+)?(?:je\s+)?(?:vodosn\p{L}+|distribucij\p{L}+(?:\s+zdrave)?(?:\s+pijaće)?\s+vode)|isključenj\p{L}+\s+vode/iu,
  h: /bez\s+(?:redovnog\s+|regularnog\s+)?(?:grejanja|snabdevanja(?:\s+top\p{L}+\s+energijom)?|isporuke\s+toplotne\s+energije)|prekid\p{L}*\s+(?:u\s+)?(?:isporu\p{L}+|snabdevanj\p{L}+)(?:\s+toplotn\p{L}+\s+energij\p{L}+)?|(?:obustavljena|prekinuta)\s+(?:je\s+)?isporuka(?:\s+toplotne\s+energije)?|sa\s+sistema\s+biti\s+isključeni/iu,
  g: /bez\s+(?:redovne\s+)?isporuke\s+(?:prirodnog\s+)?gasa/iu,
};
const NOT = /zahvalj|strpljenj|neće biti prekida|nije prekidan|nema (?:planiran|plansk|najavljen)|bez prekida|prekid saobraćaja|puštena u mrežu|je normalizovan|ponovo uspostavljen|otklonjen problem|može doći do (?:kratkotrajn|blagog|pojave)|izbegnu|sprečiti|da nema/i;
const FILL = /^(?:[,.:;–-]+|za|će|ce|je|su|bi|biće|biti|bit|ćebiti|ostati|osta(?:o|li|la|lo|le)|vodosn\p{L}+|ostaje|ostaju|ostaće|dok|trenutno|privremeno|privremen[ao]g?|danas|sutra|večeras|jutros|od jutros|noćas|ili|u režimu umanjenog pritiska|svi|sve|deo potrošača|potrošač[ia]|korisni(?:ci|ka|cima)|građani|građanima|meštani|kupci|kućn\p{L}+|koji se (?:prirodnim gasom\s+)?snabdevaju|i to|to|jer|usled|na par sati|u toku dana|tokom dana|ovog dana|ovog jutra|mogućeg|potpunog|vode|u gradu|a|i)(?=[\s,.:;]|$)\s*/iu;
const TAIL = /[\s,;:.–-]*(?:(?<![\p{L}\d\/])(?:a|i|u|od|do|će|najkasnije|najkasnije do|odnosno|godine|večeras|u periodu|u vremenu|počev|biće|ujutru|narednog dana|danas|sutra|trenutno|časova|privremeno|dana|da|da je|da će))?[\s,;:.–-]*$/iu;
const WEEKD = /(?:\bza\s+|\bu\s+)?(?:\bdana\s+|\bdanas\s*,?\s*)?(?:(?:ponedeljak|utorak|sredu|četvrtak|petak|subotu|nedelju)\s*,?\s*)?/iu;
const stripDates = (s, posted) => {
  let r = s; for (const x of datesOf(s, posted).reverse()) r = r.slice(0, x.at) + " " + r.slice(x.end);
  return r.replace(/\s*\bgodine\b/gi, " ").replace(new RegExp(`(?:\\b(?:za|u|do)\\s+)?\\b(?:ponedeljak|utorak|sredu|srede|četvrtak|petak|petka|subotu|subote|nedelju|nedelje)\\b\\s*,?(?=\\s|$)`, "giu"), " ").replace(/\bdana\s+(?=[,.]|do\b|bez\b|doći\b|zbog\b|$)/gi, " ").replace(/\s+/g, " ").replace(/\s+,/g, ",").replace(/(,\s*)+,/g, ",");
};
// "u Zetskoj ulici…" → "Zetskoj ulici…"; naziv ostaje u padežu, prepoznavanje ulice to podnosi
export function trimPlace(s) {
  let r = s.trim(), p;
  do { p = r; r = r.replace(FILL, "").replace(/^(?:u|na)\s+(?=(?:sledeć\p{L}+|ulic\p{L}+[\s:]|ul\.|sl\.|naseljen\p{L}+))/iu, "")
    .replace(/^(?:sledeć\p{L}+|sl\.)\s+(?:ulica\p{L}*|ulici|ulice|selima|naseljima|adresama|lokacijama|objektima|delovima|mestima)(?:\s+(?:u gradu|isporuke))?\s*[:–-]?\s*/iu, "").replace(/^(?:ulici|ulicama|ulica(?= i | \p{Lu}\p{L}+ (?:i|,))|ulice(?= \p{Lu}[^,]* i )|ul\.)\s*:?\s+(?=\p{Lu}|\d|„|dr\b)/u, "").trim(); } while (r !== p);
  do { p = r; r = r.replace(TAIL, "").trim(); } while (r !== p);
  return r.replace(/\(\s+/g, "(").replace(/\s+\)/g, ")").replace(/\s+([,.;])/g, "$1").replace(/;\s*,/g, ";").replace(/,?\s*dok se u ostalim.*$/i, "").replace(/(\si),\s/g, "$1 ");
}
/* Početak u nominativu, da se čita kao naziv: "u delu Zetske ulice" → "Deo Zetske ulice", "u Avalskoj ulici" → "Avalska ulica",
   "na prostoru od…" → "Prostor od…". Imena sela u padežu ostaju sa predlogom: "U Deguriću i Žabarima". */
export function nominative(u) {
  u = u.replace(/^(?:(?:u|na)\s+)?(?:pomenut|naveden)\p{L}+\s+(?=\p{Lu})/iu, "").replace(/^(?:u\s+)?NOV$/, "Ulica NOV");
  if (/^(?:naselja|sela)\s+(?!.*(?:,|\si\s))/i.test(u)) return u.replace(/^naselja/i, "Naselje").replace(/^sela/i, "Selo");
  const F = [[/^(?:u|na)\s+delu\s+/iu, "Deo "], [/^na\s+(širem\s+)?prostoru\s+/iu, (m, a) => (a ? "Širi prostor " : "Prostor ")], [/^na\s+potezu\s+/iu, "Potez "], [/^na\s+uglu\s+/iu, "Ugao "], [/^u\s+naselju\s+/iu, "Naselje "], [/^u\s+naseljima\s+/iu, "Naselja "], [/^u\s+selu\s+/iu, "Selo "], [/^u\s+selima\s+/iu, "Sela "], [/^u\s+celom\s+naselju\s+/iu, "Celo naselje "], [/^u\s+celom\s+selu\s+/iu, "Celo selo "]];
  for (const [a, b] of F) if (a.test(u)) { u = u.replace(a, b); break; }
  u = u.replace(/^(?:u|na)\s+(?=(?:\p{Lu}\p{L}+\s+(?:i\s+)?){0,2}\p{Lu}\p{L}+oj\s+ulici)/iu, "").replace(/^dela\s+/i, "Deo ").replace(/^ulicu\s+/i, "Ulica ")
    .replace(/^(\p{Lu}\p{L}*(?:sk|čk|šk|ov|ev|in))e\s+ulice(?=\s*(?:,|br|i\s|\d|$))/u, "$1a ulica");
  if (/^(?:u|na)\s/i.test(u)) return u;
  u = u.replace(/(?<!(?:^|\s)(?:u|na)\s)(\p{Lu}\p{L}+)oj\s+ulici(?!\p{L})/gu, "$1a ulica");
  return u.replace(/(?<=^|,\s|\si\s)(\p{Lu}\p{L}*(?:sk|čk|šk|ov|ev|in))oj(?=\s*(?:,|;|\(|$|i\s|sa poprečn|od\s|br))/gu, "$1a");
}
const ANAPH = /^(?:u\s+|na\s+)?(?:(?:deo|delu|dela)\s+)?(?:potrošača\s+)?(?:te|tog|toj|tih|naveden\p{L}+|pomenut\p{L}+)\s+(?:ulic\p{L}+|sel\p{L}+|naselj\p{L}+|lokacij\p{L}+)/iu;
// mesto radova iz uzroka: "na mreži u ulici Save Kovačevića, bez vode…", "iskop u Zetskoj ulici, kod broja 41."
const causeOf = (s) => {
  const m = s.match(/(?:mreži|vezi|iskop|radovi|radova|intervencija|interveniše|interveniše se|priključka|vodu)\s*(?:“|")?\s*((?:u|na)\s+(?!mreži|priključnoj|vodovodnoj|kanalizacionoj).+?)(?:(?<!\d)[.](?=\s|$)|[,\s]+(?:bez|zbog|radi|doći)\s|$)/iu);
  return m ? trimPlace(m[1]) : "";
};
const hasName = (u) => /\p{Lu}|\d/u.test(u);

// jedna rečenica → { u } ili null kad ne govori o isključenju
export function placeOf(s, k, posted, cause = "") {
  const m = s.match(OUT[k]); if (!m) return null;
  const { rest } = timeOf(stripDates(s, posted)), r = rest.match(OUT[k]); if (!r) return null;
  if (/u (?:celom|čitavom) gradu|(?:ceo|čitav) grad\b|teritoriji (?:celog )?grada/i.test(rest)) return "Ceo grad";
  let tail = rest.slice(r.index + r[0].length);
  // spisak iza dvotačke je tačniji od rečenice pre njega
  const col = tail.indexOf(":"); if (col >= 0 && hasName(tail.slice(col + 1)) && tail.slice(col + 1).trim().length > 3 && !/\d$/.test(tail.slice(0, col))) tail = tail.slice(col + 1);
  let u = trimPlace(tail.replace(/,?\s*zbog\s+[^,]*$/i, (z) => (hasName(tail.replace(z, "")) ? "" : z)));
  u = u.replace(/^naseljenom mestu ([^,]+?) ostal\p{L}+\s+/iu, "$1, ").replace(/^zbog\s+.*?(?:mreži|radova|kvara|kvarova)\s+(?=(?:u|na)\s)/iu, "");
  u = trimPlace(u);
  const an = u.match(ANAPH);
  if (an && cause) { const more = u.slice(an[0].length).replace(/^\s*,\s*/, ", "); u = cause + (/^\s*(?:i|kao i)\s+okoln/i.test(more) ? (/sel/i.test(an[0]) ? " i okolna sela" : " i okolne ulice") : more); }
  else if (an) u = "";
  else if (!hasName(u) && cause) u = cause;
  if (!hasName(u)) { // mesto je ispred: "u Avalskoj ulici biti prekinuto vodosnabdevanje"
    const b = rest.slice(0, r.index), pre = b.match(/(?<!\p{L})((?:naselja|sela|naseljenog mesta)\s+\p{Lu}[^,]*?)\s+(?:da|u)\s/u) || b.match(/(?<!\p{L})((?:u|na)\s+(?:ulici\s+|naselju\s+|selu\s+|delu\s+)?\p{Lu}[^,]*?)\s*(?:,|\sda\s|\sće\s|\sbiti\s|\sbiće\s|$)/u);
    if (pre) u = trimPlace(pre[1]);
  }
  return hasName(u.replace(/^(?:u|na)\s/i, "")) ? tidy(nominative(u)).slice(0, 900) : null;
}

// cisterne: "Auto-cisterne će biti stacionirane na lokacijama: …"
const cistern = (tx) => { const m = tx.match(/cistern\p{L}*[^.:]*?(?:(?:lokacijam?a?|mestima)\s*:?|postavljen\p{L}*)\s*:?\s*(.{4,260}?)(?:\.(?=\s|$)|$)/iu); return m && hasName(m[1]) ? "Cisterna sa vodom: " + trimPlace(m[1].replace(/\s*;\s*[-–]?\s*/g, ", ").replace(/^[-–]\s*/, "").replace(/,?\s*(?:kako bi|da bi).*$/i, "")) : ""; };
const FAULT = /kvar|havarij|ošteć|pukl|puknuć|pucanj|hitn|iznenad/i;

/* Opšti čitač. posts: [{ date, title, html, link }], base: { k, reg, o } → stavke */
export function readPosts(posts, base, { skip = null, only = null } = {}) {
  const out = [];
  for (const p of posts) {
    const posted = String(p.date).slice(0, 10), title = lat(text(p.title || ""));
    if ((skip && skip.test(title)) || (only && !only.test(title))) continue;
    // slovne greške iz objava: "u uli. Milana Mijalkovića", "okolnim ulicamau periodu"
    const L = joinLists(lines(p.html)).map((l) => l.replace(/(?<!\p{L})uli\.\s*(?=\p{Lu})/gu, "ulicama ").replace(/(ulicama)u(?=\s+period)/gi, "$1 u")), all = L.join(" ");
    if (/^\s*\d{1,2}[:.]\d{2}\s*[-–].{0,40}(?:puštena|normaliz)/i.test(all)) continue; // voda je već vraćena
    const n = cistern(all), titleDate = datesOf(title.replace(/(\d{1,2})[/](\d{1,2})[/]/g, "$1.$2."), posted)[0]?.d;
    let cause = "", carry = null, made = 0;
    for (const l of L) for (const s of sentences(l)) {
      const c = causeOf(s); if (c && hasName(c)) cause = c;
      const ds = datesOf(s, posted); if (ds.length) carry = ds[0].d;
      if (NOISE.test(s) && !/bez vode/i.test(s) && !(/^(?:jkp|jp)\s/i.test(s) && OUT[base.k].test(s))) continue;
      if (NOT.test(s) || !OUT[base.k].test(s)) {
        // vreme u sledećoj rečenici: "Prekid će trajati od 8 do 12 časova", "Normalizacija se očekuje do 13 sati"
        continue;
      }
      let u = placeOf(s, base.k, posted, cause);
      const fault = FAULT.test(all.slice(0, all.indexOf(s) + s.length)) || FAULT.test(title);
      let { t, start, end } = timeOf(stripDates(s, posted), { fault });
      if (!end) { const nx = all.slice(all.indexOf(s) + s.length, all.indexOf(s) + s.length + 420).match(/(?:prekid\p{L}*[^.]{0,30}trajati|očekuje se|se očekuje|normaliz\p{L}+|biti završeni)[^.]{0,60}?(?=(?:do|od|oko|posle)\s+\d)(.{4,60})/iu);
        if (nx) { const q = timeOf(nx[1], { fault, eta: true }); if (q.end) { start = start || q.start; end = q.end; t = start && start < end ? `${start}–${end}` : "do " + end; } else if (q.start && !start) ({ t, start } = q); } }
      if (!u) { if (made) continue; if (/^\s*(?:najava|obaveštenje)\b.{0,50}$/i.test(s)) continue; // ponovljen naslov
        u = tidy(s.replace(/^\s*Obaveštavamo\s+(?:sve\s+)?(?:potrošače|korisnike|građane)\s+(?:da\s+)?(.{5,70}?)\s+da će\s+/i, "$1: ").replace(/^\p{Ll}/u, (c) => c.toUpperCase())).slice(0, 320); if (!hasName(u.slice(1))) continue; }
      if (made && /^prekid\p{L}*\s.{0,40}obuhvat/iu.test(s)) { out[out.length - 1].u = u; continue; } // tačniji spisak ulica u sledećoj rečenici
      if (made && out[out.length - 1].u === u) continue;
      let date = /\bsutra\b/i.test(s) && !ds.length ? plusDay(posted, 1) : ds[0]?.d || carry || titleDate || posted;
      const last = /najkasnije do/i.test(s) && ds.length ? ds[ds.length - 1].d : null; // "najkasnije do subote, 28.11. do 12 časova"
      const it = { k: base.k, s: fault ? "k" : "p", c: base.c || "rs", reg: base.reg, ogr: base.o, o: base.o, date, t, u, src: p.link };
      if (last && last > posted) { it.date = posted; it.to = last; it.t = "do " + last.slice(8, 10) + "." + last.slice(5, 7) + "."; }
      if (n) it.n = n;
      out.push(it); made++;
    }
  }
  return dedup(out);
}
// Kikinda piše vest, a ne spisak: uzimaju se cele rečenice o prekidu, da ulica može da se nađe u tekstu
export function readNews(posts, base) {
  const out = [];
  for (const p of posts) {
    const posted = String(p.date).slice(0, 10), title = lat(text(p.title)), S = lines(p.html).flatMap(sentences);
    const pick = S.filter((s) => !NOISE.test(s) && !/zahvalj|strpljenj|preporuč|zamuć|informacij/i.test(s) && (OUT.w.test(s) || /ulic|naselj/i.test(s))); if (!pick.length) continue;
    const all = S.join(" "), d = datesOf(title + " " + all, posted)[0]?.d || (/\bsutra\b/i.test(title) ? plusDay(posted, 1) : posted), fault = FAULT.test(title);
    out.push({ k: base.k, s: fault ? "k" : "p", c: "rs", reg: base.reg, ogr: base.o, o: base.o, date: d, t: timeOf(all, { fault }).t, u: tidy(pick.join(" ")).slice(0, 600), src: p.link });
  }
  return dedup(out);
}
export function dedup(items) {
  const seen = new Set();
  for (const x of items) x.u = x.u.replace(/[“”"„]\s*([^“”"„]{2,40}?)\s*[“”"]/g, "„$1“"); // “ Dragačevac“ → „Dragačevac“
  return items.filter((x) => { const key = [x.date, x.k, x.o, x.t, x.u].join("|"); if (seen.has(key)) return false; seen.add(key); return true; });
}
export const wp = (posts) => posts.map((p) => ({ date: p.date, title: p.title.rendered, html: p.content.rendered, link: p.link }));

// ---------- Kragujevac: "Korićani, ul. Slavka Krunića ( od 12:45 do 12:00 časova ), popravka ulične linije." ----------
const KG = { k: "w", reg: "kg", o: "Kragujevac" };
export function parseKragujevac(posts) {
  const out = [], rest = [];
  for (const p of wp(posts)) {
    const title = lat(text(p.title));
    if (!/havarijska isključenja/i.test(title)) { if (/isključenj|havarij|prekid/i.test(title)) rest.push(p); continue; }
    const date = datesOf(title, p.date.slice(0, 10))[0]?.d || p.date.slice(0, 10);
    for (const l of lines(p.html)) {
      const m = l.match(/^(?:([^,(]+),\s*)?(.+?)\s*\(\s*od\s+(\d{1,2})[:.](\d{2})\s+do\s+(\d{1,2})[:.](\d{2})\s*(?:časova|h)?\s*\)/i);
      if (!m) continue;
      const a = `${m[3].padStart(2, "0")}:${m[4]}`, b = `${m[5].padStart(2, "0")}:${m[6]}`;
      const st = m[2].replace(/^ul\.\s*/i, "").replace(/\s+/g, " ").trim(), area = (m[1] || "").trim();
      // "od 17:15 do 12:00": kvar od juče, voda se vraća u podne
      out.push({ ...rec(KG, p), s: "k", date, t: b <= a ? "do " + b : `${a}–${b}`, u: tidy(st) + (area && !/^centar$/i.test(area) ? ` (${area})` : "") });
    }
  }
  return dedup([...out, ...readPosts(rest, KG)]);
}
const rec = (b, p) => ({ k: b.k, s: "p", c: b.c || "rs", reg: b.reg, ogr: b.o, o: b.o, src: p.link });

// ---------- Kruševac, vodovod (JSON sa njihovog sajta): "…bez vode će biti Bivolje - Metohijska, Milana Rakića; Šanac; Pasjak." ----------
const KS = { k: "w", reg: "ks", o: "Kruševac" };
export function parseKrusevac(list, src = "https://vodovodks.rs/sr") {
  const out = [];
  for (const p of list) {
    const L = lines(p.content), all = L.join(" ");
    for (const [i, l] of L.entries()) for (const s of sentences(l)) {
      const m = s.match(/bez vode će biti\s+(.+?)\.?$/i); if (!m) continue;
      const cause = s.slice(0, m.index), date = datesOf(cause, p.date)[0]?.d || p.date, { t } = timeOf(stripDates(cause, p.date), { fault: FAULT.test(cause) });
      const next = all.slice(all.indexOf(s) + s.length).match(/^\s*(?:Za korisnike[^]*?)?(?:Normalizacija|Ponovno uspostavljanje)[^.]*sutrašnjeg dana[^\d]*(\d{1,2}\.\d{1,2}\.20\d\d)/i);
      // cisterne su nabrojane odmah ispod isključenja na koje se odnose
      const under = []; for (let j = i + 1; j < L.length && /cistern|^[-–]/i.test(L[j]); j++) under.push(L[j]);
      const n = cistern(joinLists(under).join(" ")), villages = [];
      for (const part of m[1].split(/\s*;\s*/)) {
        const q = part.match(/^([\p{L}\d .]+?)\s+[-–]\s+(.+)$/u);
        if (!q) { villages.push(part.trim()); continue; }
        const town = q[1].trim(), u = /^kruševac$/i.test(town) ? tidy(q[2]) : /^\p{Ll}/u.test(q[2]) ? `${town}, ${q[2]}` : `${tidy(q[2])} (${town})`;
        const it = { ...rec(KS, { link: src }), s: FAULT.test(cause) ? "k" : "p", date, t, u };
        const to = next && datesOf(next[1], p.date)[0]?.d; if (to && to > date) { it.to = to; it.t = "do " + to.slice(8, 10) + "." + to.slice(5, 7) + "."; }
        if (n) it.n = n;
        out.push(it);
      }
      if (villages.length) out.push({ ...rec(KS, { link: src }), s: FAULT.test(cause) ? "k" : "p", date, t, u: tidy(villages.join(", ")) });
    }
  }
  return dedup(out);
}

// ---------- Niš, Naissus: naslov + pasus po kvaru ----------
const NI = { k: "w", reg: "ni", o: "Niš" };
export function parseNaissus(posts) {
  const out = [];
  for (const p of wp(posts)) {
    const title = lat(text(p.title)), posted = p.date.slice(0, 10);
    if (/kanalizacion/i.test(title) || !/kvarov|prekid|radov|havarij|najava/i.test(title)) continue;
    const plan = /najava|planiran/i.test(title), L = lines(p.html);
    let head = "";
    for (const l of L) {
      if (l === l.toUpperCase()) { head = l; continue; } // "INTERVENCIJA U NASELJU ČALIJE"
      if (!/prekid\p{L}*|bez vode/iu.test(l) || /neće biti prekida|obustavlja saobraćaj/i.test(l)) continue;
      const date = datesOf(l, posted)[0]?.d || posted;
      const valve = l.match(/(?:prvih ventila|ventila)\s+(?:u|na)\s+(?:ulicama|ulicaма|ulici|adresama|lokacijama)?\s*:?\s*(.+?)\.\s+Zbog intervencij/iu);
      const S = sentences(l), hit = S.find((s) => /prekid\p{L}*|bez vode/iu.test(s) && /\d/.test(s)) || S.find((s) => /prekid|bez vode/i.test(s));
      const { t } = timeOf(stripDates(hit, posted), { fault: !plan });
      let u;
      if (valve) u = tidy(valve[1].replace(/\s*,?\s*(?:kao\s+i\s+)?u (?:naselju|selu|vikend naselju)\s+/gi, ", ").replace(/\s+[–-]\s+/g, ": "));
      else {
        const cause = causeOf(S[0]) || causeOf(l), clean = timeOf(stripDates(hit, posted)).rest;
        let tail = clean.replace(/^.*?prekid\p{L}*(?:\s+(?:u\s+)?vodosn\p{L}+)?/iu, "").replace(/,?\s*(?:ali|a)\s+(?:zbog radova[^,]*?\s+)?(?:je\s+)?mogu[ćć]\p{L}*\s+(?:je\s+)?prekid\p{L}*\s+i?\s*/giu, ", moguće i ").replace(/^\s*vodosn\p{L}+/iu, "").replace(/\s+i\s+moguć\p{L}*\s+prekid\s+/iu, ", moguće i ");
        u = trimPlace(tail.replace(/^\s*u kraćem vremenskom intervalu/i, ""));
        const an = u.match(ANAPH); if (an && cause) u = cause + u.slice(an[0].length); else if (an && /^\s*(?:\d|\p{Lu})/u.test(u.slice(an[0].length))) u = u.slice(an[0].length).trim(); else if (!hasName(u)) u = cause;
        const list = l.match(/Bez vode biće(?: naselja)?\s*:?\s*(.+?)\.(?=\s|$)/i); if (list) u = trimPlace(list[1]) + (hasName(u) ? "; " + nominative(u).replace(/^./, (c) => c.toLowerCase()) : "");
        u = tidy(nominative(u));
      }
      if (!u || !hasName(u.replace(/^(?:u|na)\s/i, "")) || ANAPH.test(u)) {
        const h = head.match(/\s(?:U|NA)\s+(.{3,60})$/);
        u = h ? tidy(h[1]).replace(/^Selu /, "Selo ").replace(/^Naselju /, "Naselje ").replace(/^Opštini /, "Opština ") : tidy(hit).slice(0, 320);
      }
      const it = { ...rec(NI, p), s: plan ? "p" : "k", date, t, u: u.slice(0, 900) }, n = cistern(l); if (n) it.n = n;
      out.push(it);
    }
  }
  return dedup(out);
}

// ---------- Zrenjanin: "ELEMIR – radovi na vodovodnoj mreži, prekid vodosnabdevanja u celom naseljenom mestu do 14:30." ----------
const ZR = { k: "w", reg: "zr", o: "Zrenjanin" };
export function parseZrenjanin(posts) {
  const out = [], rest = [];
  for (const p of wp(posts)) {
    const title = lat(text(p.title)), posted = p.date.slice(0, 10), html = p.html.split(/Прочитајте још|Pročitajte još/i)[0];
    if (!/RADOVI NA VODOVODNOJ MREŽI NA DAN/i.test(title)) { if (/prekid|radovi|kvar|normaliz|bez vode/i.test(title) && !/kanaliz/i.test(title)) rest.push({ ...p, html }); continue; }
    const date = datesOf(title, posted)[0]?.d || posted;
    for (const l of lines(html)) {
      const m = l.match(/^(.{3,80}?)\s+[–-]\s+(.*prekid\p{L}*\s+vodosn.*)$/iu); if (!m) continue;
      const head = m[1].replace(/\(\s*zrenjanin\s*\)/i, "").trim(), town = /zrenjanin/i.test(m[1]), { t, rest: r } = timeOf(m[2], { fault: true });
      const whole = /celom naseljenom mestu/i.test(r);
      let u = trimPlace(r.replace(/^.*?prekid\p{L}*\s+vodosn\p{L}+/iu, "").replace(/,?\s*prekid vodosn\p{L}+\s*$/iu, "").replace(/^.*celom naseljenom mestu/i, "").replace(/\s+i\s+ulicama koje pripadaju pomenutim naseljima/i, ""));
      const H = tidy(head);
      u = !town ? H + (whole || !hasName(u) ? ", celo naselje" : ": " + u) : hasName(u) ? u + (nrm(u).includes(nrm(H).slice(0, 8)) || /^deo /i.test(H) ? "" : ` (${H})`) : H;
      out.push({ ...rec(ZR, p), s: /kvar|havarij/i.test(r) ? "k" : "p", date, t, u: tidy(nominative(u)) });
    }
  }
  return dedup([...out, ...readPosts(rest, ZR)]);
}

// ---------- strane bez WordPress-a ----------
// Leskovac: jedna strana sa više saopštenja
export function parseLeskovac(html, src) {
  const box = html.split("NOVA SAOPSTENJA BEGIN")[1]?.split("NOVA SAOPSTENJA END")[0]; if (box == null) throw new Error("nepoznat izgled stranice");
  const posts = [...box.matchAll(/<b>\s*(\d{1,2}\.\d{1,2}\.\d{4})\.?\s*<\/b>([\s\S]*?)(?=<h3>|$)/g)].map((m) => { const [d, mo, y] = m[1].split("."); return { date: iso(y, +mo, +d), title: "", html: m[2], link: src }; });
  return readPosts(posts, { k: "w", reg: "le", o: "Leskovac" });
}
// Požarevac: kartice sa naslovom "Kvar na mreži - Naselje Busije - 22.12.2026"
export function parsePozarevac(html, src) {
  const cards = html.split(/<h3[^>]*>/).slice(1).map((c) => ({ title: text(c.split("</h3>")[0]), html: (c.match(/<div class="prose[^>]*>([\s\S]*?)<\/div>/) || [])[1] || "" })).filter((c) => c.html);
  if (!cards.length) throw new Error("nepoznat izgled stranice");
  const posts = cards.map((c) => { const m = c.title.match(/(\d{1,2})\.(\d{1,2})\.(20\d\d)/); return m && { date: iso(m[3], +m[2], +m[1]), title: c.title, html: c.html, link: src }; }).filter(Boolean);
  return readPosts(posts, { k: "w", reg: "po", o: "Požarevac" });
}
// Sombor: lista sa celim tekstom i datumom objave
export function parseSombor(html, base) {
  const arts = html.split(/<article/).slice(1); if (!arts.length) throw new Error("nepoznat izgled stranice");
  const posts = arts.map((a) => { const h = a.match(/<h1[^>]*>\s*<a href="([^"]+)">([\s\S]*?)<\/a>/), d = a.match(/Objavljeno:\s*(\d{1,2})\.(\d{1,2})\.(\d{4})|Објављено:\s*(\d{1,2})\.(\d{1,2})\.(\d{4})/), b = a.match(/<div class="post_content">([\s\S]*?)<\/div>/); const q = d && d.slice(1).filter(Boolean); return h && d && b && { date: iso(q[2], +q[1], +q[0]), title: h[2], html: b[1], link: new URL(h[1], base).href }; }).filter(Boolean);
  return readPosts(posts, { k: "w", reg: "so", o: "Sombor" }, { only: /p[re]{1,3}kid|kvar|bez vode/i });
}
// Užice: spisak naslova, tekst je na posebnoj strani; datum je u naslovu
export const uziceLinks = (html, base) => [...new Set([...html.matchAll(/href="([^"]*\/vesti\/[a-z_0-9]+\/[^"]*(?:prekid|kvar)[^"]*)"/g)].map((m) => new URL(m[1], base).href))].slice(0, 4);
export function parseUzice(html, link, now) {
  const title = text(html.match(/<h2[^>]*>\s*<a[^>]*>([\s\S]*?)<\/a>/)?.[1] || ""), body = (html.split(/<div class="post-meta">/)[1] || "").split(/<\/article>/)[0].replace(/^[\s\S]*?<\/div>/, "");
  const day = +(html.match(/<span class="day">(\d+)<\/span>/)?.[1] || 0), mo = MON.indexOf(lat(html.match(/<span class="month">([^<]+)<\/span>/)?.[1] || "").trim().toLowerCase().replace("may", "maj").replace("aug", "avg").replace("oct", "okt").slice(0, 3)) + 1;
  if (!day || !mo) return [];
  let date = iso(now.slice(0, 4), mo, day); if (date > plusDay(now, 1)) date = iso(+now.slice(0, 4) - 1, mo, day);
  return readPosts([{ date, title, html: "<p>" + lines(body).join(" ") + "</p>", link }], { k: "w", reg: "ue", o: "Užice" });
}
// Toplana Bor: spisak sa datumom, tekst na posebnoj strani
export const borLinks = (html, base) => [...html.matchAll(/<time datetime="(\d{4}-\d{2}-\d{2})[^"]*">[\s\S]*?<a href="(\/vesti\/[^"]+)">([^<]*)<\/a>/g)].map((m) => ({ date: m[1], link: new URL(m[2], base).href, title: m[3] })).filter((x) => /prekid|kvar|havarij|bez grejanja|obustav/i.test(x.title));
export const borPost = (html) => (html.split('<div class="prose">')[1] || "").split("</div>")[0];

// ---------- Srbijagas ----------
// mesto iz teksta u bilo kom padežu: "KOVAČICI" → Kovačica, "Aranđelovcu" → Aranđelovac
const st = (w) => nrm(w).replace(/ac$/, "c").replace(/(oj|om|im|og|a|e|i|o|u)$/, "").replace(/ac$/, "c");
const ALL = [...PLACES.bg.map((o) => ["bg", o]), ...PLACES.ns.map((o) => ["ns", o]), ...PLACES.rs.map((o) => ["rs", o])].filter(([, o]) => !["Ub", "Bor", "Brus", "Bač", "Ada", "Kula", "Topola"].includes(o)).sort((a, b) => b[1].split(" ").length - a[1].split(" ").length);
export function placesIn(s) {
  const W = (s.match(/\p{L}+/gu) || []).map((w) => ({ w, s: st(w), cap: /^\p{Lu}/u.test(w) })), used = new Set(), out = [];
  for (const [c, o] of ALL) { const q = o.split(" ").map(st); for (let i = 0; i + q.length <= W.length; i++) if (q.every((x, j) => W[i + j].cap && !used.has(i + j) && (W[i + j].s === x || (o === "Šabac" && W[i + j].s === "sapc")))) { q.forEach((_, j) => used.add(i + j)); out.push({ c, o, at: i }); break; } }
  return out.sort((a, b) => a.at - b.at);
}
export function parseGas(posts) {
  const out = [];
  for (const p of wp(posts)) {
    const title = lat(text(p.title)), posted = p.date.slice(0, 10);
    if (!/gas/i.test(title) || !/bez (?:redovne )?isporuke|prekid|prekinut|isključen|obustav/i.test(title) || /nastavak|nastavlja|otklonjen|normaliz|uspostavljen/i.test(title)) continue;
    const L = joinLists(lines(p.html.split(/Последње вести|Poslednje vesti/)[0])), all = L.join(" ").replace(/JP „Srbijagas“,? Novi Sad/g, "Srbijagas");
    let pl = placesIn(title.replace(/^.*?(?:GMRS|GRČ)\S*\s+\p{L}+,/u, "")); const more = placesIn((all.match(/kupce prirodnog gasa(.{0,160})/i) || [])[1] || "");
    if (!pl.length && !more.length) pl = placesIn(title);
    const at = pl[0] || more[0] || (/beograd/i.test(title + all.slice(0, 400)) ? { c: "bg", o: "Beograd" } : { c: "rs", o: "Ostala mesta" });
    const s = sentences(all).find((x) => /u periodu|u vremenu|časova/i.test(x) && /\d/.test(x)) || all.slice(0, 500);
    const ds = datesOf(all.slice(0, 900), posted).sort((a, b) => a.d.localeCompare(b.d)).filter((x, i, a) => !i || x.d !== a[i - 1].d), open = /do daljnjeg|do stvaranja uslova/i.test(all), fault = open || /hitn|eksplozij|požar|havarij|kvar|ošteć/i.test(all.slice(0, 900));
    const w = all.match(/Bez redovne isporuke prirodnog gasa(?:, do daljnjeg,)?\s+(?:ostaće|ostali su|su\s+ostali|biće)\s+(.+?)(?:\.(?=\s|$)|\s+(?:JP )?„?Srbijagas“? [–-]|$)/i);
    let u = w ? trimPlace(w[1].replace(/^(?:svi\s+)?(?:potrošači|kupci)\s*/i, "").replace(/^koji se prirodnim gasom snabdevaju\s*/i, "").replace(/^(?:sa|na)\s+(?:sledećim\s+)?(?:lokacij\p{L}+|mest\p{L}+ isporuke)\s*:?\s*/iu, "")) : "";
    u = !hasName(u) || at.o === "Ostala mesta" ? tidy(title) : nrm(u).replace(/[^a-z ]/g, "").trim() === nrm(at.o) ? "Ceo kraj na gasnoj mreži" : tidy(nominative(u));
    const time = timeOf(stripDates(s, posted), { fault });
    const it = { k: "g", s: fault ? "k" : "p", c: at.c, reg: "gas", ogr: at.o, o: at.o, date: open ? posted : ds[0]?.d || posted, t: open ? "do daljeg" : time.t, u: u.slice(0, 500), src: p.link };
    if (open) it.to = plusDay(posted, 2);
    else if (ds[1] && ds[1].d > it.date && /u periodu od|od (?:utor|sred|četvr|pet|sub|ned|pon)/i.test(all.slice(0, 900))) { it.to = ds[1].d; it.t = "do " + ds[1].d.slice(8, 10) + "." + ds[1].d.slice(5, 7) + "."; }
    out.push(it);
  }
  return dedup(out);
}

// ---------- Čačak: jedan članak koji se svaki dan prepravlja, datum je u naslovu ----------
export function parseCacak(posts) {
  return readPosts(wp(posts).filter((p) => /radovi na mreži|kvar/i.test(lat(text(p.title)))).map((p) => {
    const title = lat(text(p.title)), m = title.match(/(\d{1,2})\.?\s+(jan|feb|mar|apr|maj|jun|jul|avg|sep|okt|nov|dec)\p{L}*\.?\s+(20\d\d)/iu); if (!m) return null;
    const date = iso(m[3], MON.indexOf(m[2].toLowerCase()) + 1, +m[1]), tx = lines(p.html).join(" "), w = tx.match(/kvar\p{L}* na vodovodnoj mreži\s+(.+?)\./iu);
    return w && { date, title, link: p.link, html: `<p>Zbog kvara bez vode su ${w[1]}.</p>` };
  }).filter(Boolean), { k: "w", reg: "ca", o: "Čačak" });
}

// ---------- spisak izvora ----------
const W = (host, n = 10, extra = "") => `https://${host}/wp-json/wp/v2/posts?per_page=${n}&_fields=date,link,title,content${extra}`;
const js = (f) => (h) => f(JSON.parse(h));
const gen = (reg, o, opt, k = "w") => js((x) => readPosts(wp(x), { k, reg, o }, opt));
export const CITY_SOURCES = [
  { id: "vik-ni", o: "Niš", k: "w", url: W("jkpnaissus.co.rs"), page: "https://jkpnaissus.co.rs/", who: "JKP Naissus", parse: js(parseNaissus) },
  { id: "vik-kg", o: "Kragujevac", k: "w", url: W("jkpvik-kg.com"), page: "https://jkpvik-kg.com/iskljucenja/", who: "Vodovod i kanalizacija", parse: js(parseKragujevac) },
  { id: "vik-ks", o: "Kruševac", k: "w", url: "https://vodovodks.rs/api/info-servis", page: "https://vodovodks.rs/sr", who: "Vodovod Kruševac", parse: js((x) => parseKrusevac(x.slice(0, 12))), old: js((x) => parseKrusevac(x.slice(0, 40))) },
  { id: "vik-pa", o: "Pančevo", k: "w", url: W("www.vodovodpa.rs"), page: "https://www.vodovodpa.rs/najava-iskljucenja/", who: "Vodovod i kanalizacija", parse: gen("pa", "Pančevo") },
  { id: "vik-zr", o: "Zrenjanin", k: "w", url: W("vikzr.rs"), page: "https://vikzr.rs/", who: "Vodovod i kanalizacija", parse: js(parseZrenjanin) },
  { id: "vik-va", o: "Valjevo", k: "w", url: W("vodovodva.co.rs"), page: "https://vodovodva.co.rs/category/vesti/", who: "Vodovod Valjevo", parse: gen("va", "Valjevo") },
  { id: "vik-vr", o: "Vranje", k: "w", url: W("vodovodvranje.rs"), page: "https://vodovodvranje.rs/", who: "Vodovod Vranje", parse: gen("vr", "Vranje") },
  { id: "vik-le", o: "Leskovac", k: "w", url: "https://vodovodle.rs/servisne-informacije.php", page: "https://vodovodle.rs/servisne-informacije.php", who: "Vodovod Leskovac", parse: (h) => parseLeskovac(h, "https://vodovodle.rs/servisne-informacije.php") },
  { id: "vik-ja", o: "Jagodina", k: "w", url: W("jpstandard.rs"), page: "https://jpstandard.rs/obavestenja/", who: "JP Standard", parse: gen("ja", "Jagodina") },
  { id: "vik-po", o: "Požarevac", k: "w", url: "https://vodovod012.rs/vesti?per_page=9", page: "https://vodovod012.rs/vesti", who: "Vodovod i kanalizacija", parse: (h) => parsePozarevac(h, "https://vodovod012.rs/vesti") },
  { id: "vik-sm", o: "Sremska Mitrovica", k: "w", url: W("vodovodsm.rs"), page: "https://vodovodsm.rs/", who: "Vodovod Sremska Mitrovica", parse: gen("sm", "Sremska Mitrovica", { only: /bez vode|prekid|intervencij|otežano/i, skip: /završen|normaliz/i }) },
  { id: "vik-so", o: "Sombor", k: "w", url: "https://www.vodokanal.co.rs/aktuelnosti/?page=1", page: "https://www.vodokanal.co.rs/aktuelnosti/?page=1", who: "Vodokanal", parse: (h) => parseSombor(h, "https://www.vodokanal.co.rs") },
  { id: "vik-in", o: "Inđija", k: "w", url: W("www.vodovodindjija.co.rs"), page: "https://www.vodovodindjija.co.rs/", who: "Vodovod Inđija", parse: gen("in", "Inđija", { only: /prekid|vodosnabdevanj|bez vode/i }) },
  { id: "vik-ki", o: "Kikinda", k: "w", url: W("www.jpkikinda.rs", 15), page: "https://www.jpkikinda.rs/vodovod-i-kanalizacija/", who: "JP Kikinda", parse: js((x) => readNews(wp(x).filter((p) => { const t = lat(text(p.title)); return /bez vode|vodosnabdevanj|isključenj/i.test(t) && !/zaštitit|smrzav|normaliz|završen/i.test(t); }), { k: "w", reg: "ki", o: "Kikinda" })) },
  { id: "vik-ca", o: "Čačak", k: "w", url: W("vodovodca.rs", 5, "&orderby=modified"), page: "https://vodovodca.rs/kvarovi-na-mrezi/", who: "Vodovod Čačak", parse: js(parseCacak) },
  { id: "vik-ue", o: "Užice", k: "w", url: "https://www.vodovod-ue.co.rs/vesti/", page: "https://www.vodovod-ue.co.rs/vesti/", who: "Vodovod Užice", follow: async (h, get, now) => (await Promise.all(uziceLinks(h, "https://www.vodovod-ue.co.rs").map((l) => get(l).then((x) => parseUzice(x, l, now)).catch(() => [])))).flat() },
  { id: "vik-bo", o: "Bor", k: "w", url: W("vodovodbor.com"), page: "https://vodovodbor.com/category/obavestenja/", who: "Vodovod Bor", parse: gen("bo", "Bor", { only: /prekid|zatvaranj|bez vode/i }) },
  { id: "top-ks", o: "Kruševac", k: "h", url: W("toplanakrusevac.rs"), page: "https://toplanakrusevac.rs/", who: "Gradska toplana", parse: gen("ks", "Kruševac", { skip: /javni poziv|video/i }, "h") },
  { id: "top-pa", o: "Pančevo", k: "h", url: W("www.grejanje-pancevo.co.rs"), page: "https://www.grejanje-pancevo.co.rs/", who: "JKP Grejanje", parse: gen("pa", "Pančevo", { only: /havarij|prekid|kvar|obustav/i }, "h") },
  { id: "top-bo", o: "Bor", k: "h", url: "https://toplanabor.rs/vesti", page: "https://toplanabor.rs/vesti", who: "Toplana Bor", follow: async (h, get, now) => { const L = borLinks(h, "https://toplanabor.rs").filter((x) => x.date >= plusDay(now, -3)).slice(0, 4); return readPosts(await Promise.all(L.map(async (x) => ({ ...x, html: borPost(await get(x.link)) }))), { k: "h", reg: "bo", o: "Bor" }); } },
  { id: "gas", o: "Srbija", k: "g", url: "https://www.srbijagas.com/?rest_route=/wp/v2/posts&per_page=8&_fields=date,link,title,content", page: "https://www.srbijagas.com/?page_id=15093", who: "Srbijagas", parse: js(parseGas) },
];
