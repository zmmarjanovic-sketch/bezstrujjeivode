// Ko dobija koje obaveštenje i kada. Bez slanja: samo odluka (lako se testira).
// Pravila: jedna poruka po isključenju za praćenu ulicu, dopuna samo kad se vreme promeni,
// ništa od 22 do 7 (stiže u 7 ako i dalje važi) i ništa za kvar koji pogađa samo lokale.
import "../public/addr.js";
import { faultParts, onlyLokal } from "./history.mjs";
import { fixPlace } from "./place.mjs";
const Addr = globalThis.Addr;

export const TZ = "Europe/Belgrade";
export const EVENING_HOUR = 19; // planirana isključenja za sutra šaljemo posle 19h
export const QUIET = [22, 7];
const KN = { e: "struje", w: "vode", h: "grejanja", g: "gasa" };

// lokalni datum i sat u Beogradu
export function local(now = new Date()) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
  const p = Object.fromEntries(f.formatToParts(now).map((x) => [x.type, x.value]));
  const today = `${p.year}-${p.month}-${p.day}`;
  const t = new Date(today + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + 1);
  return { today, tomorrow: t.toISOString().slice(0, 10), hour: +p.hour % 24, min: (+p.hour % 24) * 60 + +p.minute };
}
export const isQuiet = (hour) => hour >= QUIET[0] || hour < QUIET[1];

const dayDiff = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 864e5);
const mins = (s) => { const m = String(s).match(/(\d{1,2})[:.](\d{2})/); return m ? +m[1] * 60 + +m[2] : null; };
// kraj isključenja u minutima ("08:00–15:00", "do 22:00"), null kad ga objava ne navodi
export function endOf(t) {
  const p = String(t).split(/[–-]/);
  if (p.length === 2 && mins(p[0]) !== null && mins(p[1]) !== null) return mins(p[1]) <= mins(p[0]) ? 1440 : mins(p[1]);
  return /^do\b/.test(t) ? mins(t) : null;
}
const oldKey = (x) => [x.date, x.k, x.o, x.t, x.u].join("|").slice(0, 300); // zapis iz verzije do 22.12.2026.
const cut = (s, n) => (s.length > n ? s.slice(0, n).replace(/[\s,;:–-]+\S*$/, "") + "…" : s);

// "Vračar: Krunska 62–80, 75": prvo ulica koju čovek prati, pa njeni brojevi
export function bodyFor(x, w, r) {
  const { street } = Addr.splitWatch(w), name = /\p{Lu}/u.test(street) ? street : r.name;
  if (!Addr.parse(x.u) && x.u.length <= 140) return `${x.o}: ${x.u}`;
  return cut(`${x.o}: ${name}${r.nums ? " " + Addr.pretty(r.nums) : ""}`, 160);
}

// sub: { streets, log, sent? } → { messages, log, changed }
// log: { "krunska 62, vracar|e|2026-12-24": { d, t, up } }: šta je za koju ulicu već poslato
export function pickNotifications(sub, items, now = new Date()) {
  const { today, tomorrow, hour, min } = local(now);
  const old = new Set(sub.sent || []), log = { ...(sub.log || {}) }, before = JSON.stringify(log), messages = [], tags = new Set();
  const done = () => {
    // zapis starijih od 40 dana više ne treba
    for (const k in log) if (dayDiff(log[k].d, today) > 40) delete log[k];
    return { messages, log, changed: !!sub.sent || JSON.stringify(log) !== before };
  };
  const live = items.map(fixPlace).filter((x) => x.date && !onlyLokal(x) && !x.old && !x.may); // jučerašnji izveštaj i "mogući prekidi" se ne javljaju

  // prelaz sa starog zapisa: ono što je već poslato ne šaljemo ponovo
  if (sub.sent && !sub.log) for (const k of old) {
    const [d, kind, o, t, ...u] = k.split("|"), x = { date: d, k: kind, o, t, u: u.join("|"), s: /^do\b/.test(t) && kind !== "r" ? "k" : "p" };
    for (const w of sub.streets || []) if (Addr.look(x, w).hit) {
      const id = Addr.nrm(w) + "|" + kind + (x.s === "k" ? "|k" : kind === "r" ? "|" + Addr.nrm(x.u).slice(0, 60) : "|" + d);
      if (!log[id] || log[id].d <= d) log[id] = { d, t };
    }
  }
  if (isQuiet(hour)) return sub.sent && !sub.log ? done() : { messages, log: sub.log || {}, changed: false };

  const send = (id, entry, m) => {
    if (tags.has(m.tag)) { log[id] = entry; return; } // ista ulica upisana dvaput
    if (messages.length >= 5) return; // ostalo sledećeg sata
    tags.add(m.tag); messages.push(m); log[id] = entry;
  };
  for (const w of sub.streets || []) {
    const wn = Addr.nrm(w), bare = Addr.nrm(Addr.splitWatch(w).street);
    const seen = (suffix) => log[wn + suffix] || log[bare + suffix];
    const plan = new Map();
    for (const x of live) {
      if (x.s === "k" && x.k !== "r") {
        if (x.date !== today) continue;
        for (const u of faultParts(x)) {
          const y = { ...x, u }, r = Addr.look(y, w); if (!r.hit) continue;
          const sfx = "|" + x.k + "|k", p = seen(sfx), end = endOf(x.t), pe = p ? endOf(p.t) : null;
          if (end !== null && end <= min) break;
          const m = { body: bodyFor(y, w, r), tag: ["k", x.k, x.c, bare].join("-").slice(0, 64), url: "/?grad=" + (x.c || "bg") + "#alert" };
          if (end === null) { // "do otklanjanja": javi jednom, pa ćuti dok kvar traje
            if (p && dayDiff(p.d, today) <= 3) log[wn + sfx] = { ...p, d: today };
            else send(wn + sfx, { d: today, t: x.t }, { ...m, title: `Danas bez ${KN[x.k]} · ${x.t}` });
          } else if (!p || p.d !== today || (pe !== null && pe <= min)) send(wn + sfx, { d: today, t: x.t }, { ...m, title: `Danas bez ${KN[x.k]} · ${x.t}` });
          else if (pe !== null && end > pe && !p.up) send(wn + sfx, { d: today, t: x.t, up: 1 }, { ...m, title: `Produženo · bez ${KN[x.k]} ${x.t}` });
          break; // jedna poruka po ulici i vrsti
        }
        continue;
      }
      if (x.date !== today && x.date !== tomorrow) continue;
      const r = Addr.look(x, w); if (!r.hit) continue;
      if (x.k === "r") {
        const sfx = "|r|" + Addr.nrm(x.u).slice(0, 60);
        if (seen(sfx) || old.has(oldKey(x)) || (x.date === tomorrow && hour < EVENING_HOUR)) continue;
        send(wn + sfx, { d: today, t: x.t }, { title: `${x.date === today ? "Od danas" : "Od sutra"} radovi na putu · ${x.t}`, body: `${x.o}: ${cut(x.u, 140)}`, tag: ("r-" + Addr.nrm(x.u)).slice(0, 64), url: "/?grad=" + (x.c || "bg") + "#alert" });
        continue;
      }
      const id = "|" + x.k + "|" + x.date;
      (plan.get(id) || plan.set(id, []).get(id)).push({ x, r });
    }
    for (const [sfx, rows] of plan) {
      const x = rows[0].x, isToday = x.date === today, p = seen(sfx);
      const times = [...new Set(rows.map((h) => h.x.t))].sort(), t = times.join(" i ");
      if (isToday && times.every((q) => endOf(q) !== null && endOf(q) <= min)) continue;
      if (!isToday && hour < EVENING_HOUR) continue;
      if (!p && rows.some((h) => old.has(oldKey(h.x)))) { log[wn + sfx] = { d: x.date, t }; continue; }
      if (p && (p.t === t || p.up)) continue;
      send(wn + sfx, { d: x.date, t, ...(p ? { up: 1 } : {}) }, {
        title: `${p ? "Novo vreme · " + (isToday ? "danas" : "sutra") : isToday ? "Danas" : "Sutra"} bez ${KN[x.k]} · ${t}`,
        body: bodyFor(x, w, rows[0].r),
        tag: ["p", x.k, x.c, x.date, bare].join("-").slice(0, 64),
        url: "/?grad=" + (x.c || "bg") + "#alert",
      });
    }
  }
  return done();
}
