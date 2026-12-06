// Ko dobija koje obaveštenje i kada. Bez slanja: samo odluka (lako se testira).
import { matches } from "./history.mjs";

export const TZ = "Europe/Belgrade";
export const EVENING_HOUR = 19; // planirana isključenja za sutra šaljemo posle 19h
const KN = { e: "struje", w: "vode", h: "grejanja" };
const ICON = { e: "⚡", w: "💧", h: "♨" };

// lokalni datum i sat u Beogradu
export function local(now = new Date()) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hour12: false });
  const p = Object.fromEntries(f.formatToParts(now).map((x) => [x.type, x.value]));
  const today = `${p.year}-${p.month}-${p.day}`;
  const t = new Date(today + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + 1);
  return { today, tomorrow: t.toISOString().slice(0, 10), hour: +p.hour % 24 };
}

const key = (x) => [x.date, x.k, x.o, x.t, x.u].join("|").slice(0, 300);

// sub: { streets: [..], sent: [..] }  items: sveže stavke
// vraća { messages, sent } — sent je novi spisak već poslatih
export function pickNotifications(sub, items, now = new Date()) {
  const { today, tomorrow, hour } = local(now);
  const sent = new Set(sub.sent || []);
  const messages = [];
  for (const x of items) {
    if (!(sub.streets || []).some((s) => matches(x, s))) continue;
    const k = key(x);
    if (sent.has(k)) continue;
    const isKvarToday = x.date === today && x.s === "k";
    const isPlanToday = x.date === today && x.s !== "k";
    const isTomorrowEvening = x.date === tomorrow && hour >= EVENING_HOUR;
    if (!(isKvarToday || isPlanToday || isTomorrowEvening)) continue;
    const when = x.date === today ? "Danas" : "Sutra";
    messages.push({
      title: x.k === "r" ? `🚧 ${when === "Danas" ? "Od danas" : "Od sutra"} radovi na putu · ${x.t}` : `${ICON[x.k]} ${when} bez ${KN[x.k]} · ${x.t}`,
      body: `${x.o}: ${x.u.length > 140 ? x.u.slice(0, 140) + "…" : x.u}`,
      tag: k.slice(0, 64),
      url: "/?grad=" + (x.c || "bg") + "#spisak",
    });
    sent.add(k);
  }
  // čuvamo samo poslednjih 300 da zapis ne raste beskonačno
  return { messages: messages.slice(0, 5), sent: [...sent].slice(-300) };
}
