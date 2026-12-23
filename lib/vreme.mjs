// Zvanična upozorenja na vreme: Republički hidrometeorološki zavod, preko Meteoalarma.
// Uslovi korišćenja: navesti RHMZ i vreme izdavanja, link na www.meteoalarm.org, upozoriti na moguće
// kašnjenje i ne kasniti više od 10 minuta. Zato ovo ne ide kroz preuzimanje na sat vremena, nego posebno.
export const METEO_URL = "https://feeds.meteoalarm.org/api/v1/warnings/feeds-serbia";

const par = (i, n) => (i.parameter || []).find((p) => p.valueName === n)?.value || "";
// "MAGLA - Horizontalna vidljivost manja od 200m" → "Horizontalna vidljivost manja od 200 m"
const clean = (s) => { const t = String(s || "").replace(/\s+/g, " ").replace(/^[\p{Lu}\s]{4,} [-–] /u, "").replace(/(\d)(mm|cm|km|m)(?!\p{L})/gu, "$1 $2").trim(); return t && t[0].toUpperCase() + t.slice(1); };

// JSON iz Meteoalarma → [{r, ev, ty, lv, from, to, d, i, sent}], samo žuto i jače, bez isteklih
export function parseMeteo(json, now = new Date()) {
  const last = new Map();
  for (const w of json?.warnings || []) {
    const a = w.alert || {};
    if (a.status && a.status !== "Actual") continue;
    const I = (a.info || []).find((x) => x.language === "sr-Latn"); if (!I) continue;
    const r = I.area?.[0]?.geocode?.find((g) => g.valueName === "EMMA_ID")?.value, lv = +par(I, "awareness_level")[0], ty = par(I, "awareness_type").split(";")[0];
    if (!r || !lv || !I.onset || !I.expires) continue;
    // novija objava za istu oblast, pojavu i dan zamenjuje staru, i kad je upozorenje ukinuto (zeleno)
    const k = [r, ty, I.onset.slice(0, 10)].join("|"), old = last.get(k);
    if (old && old.sent > a.sent) continue;
    last.set(k, { r, ev: String(I.event).replace(/\s+\p{Lu}\p{Ll}+ nivo$/u, ""), ty: +ty, lv: a.msgType === "Cancel" ? 1 : lv, from: I.onset.slice(0, 16), to: I.expires.slice(0, 16), end: I.expires, d: clean(I.description), i: clean(I.instruction), sent: a.sent });
  }
  return [...last.values()].filter((x) => x.lv > 1 && new Date(x.end) > now).map(({ end, ...x }) => x).sort((a, b) => a.from.localeCompare(b.from) || a.r.localeCompare(b.r));
}
export async function getMeteo() {
  const r = await fetch(METEO_URL, { headers: { accept: "application/json", "user-agent": "BezStrujeIVode/1.0 (nezavisan servis; kontakt preko sajta)" }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error("Meteoalarm " + r.status);
  const j = await r.json(); if (!Array.isArray(j.warnings)) throw new Error("Meteoalarm: nema spiska (promenjen oblik?)");
  return parseMeteo(j);
}
