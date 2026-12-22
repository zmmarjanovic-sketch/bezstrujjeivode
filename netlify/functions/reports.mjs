// GET  /api/reports → grupe prijava iz poslednja 3 sata i koliko kvarovi obično traju
// POST /api/reports {k, c, o, u} → nova prijava "nemam ni ja"
// POST /api/reports {k, c, o, u, back: true} → "vratilo se" (iz toga učimo koliko kvar traje)
// Kad troje različitih ljudi iz iste ulice prijavi u 15 minuta, a služba nije ništa objavila,
// obaveštenje dobiju svi koji prate tu ulicu.
// Anonimno: čuva se samo skraćeni hash IP adrese i slučajne oznake pregledača (za zaštitu od spama), ne sama adresa.
import { getStore } from "@netlify/blobs";
import { createHash, randomBytes } from "node:crypto";
import { validate, summarize, clusterKey, street, WINDOW_MS, KEEP_MS } from "../../lib/reports.mjs";
import { crowdAlert, crowdMessage, durationSample, addSample, typical, ALERT_QUIET_MS, MAX_DUR } from "../../lib/crowd.mjs";
import { matches } from "../../lib/history.mjs";
import { local, isQuiet } from "../../lib/notify.mjs";
import { sendCrowd } from "../../lib/send-push.mjs";

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
});

async function recent(store, now) {
  const { blobs } = await store.list({ prefix: "r/" });
  const live = [], old = [];
  for (const b of blobs) {
    const t = +b.key.slice(2).split("-")[0];
    (now - t > KEEP_MS ? old : now - t <= WINDOW_MS ? live : []).push(b.key);
  }
  // čišćenje starih prijava
  await Promise.all(old.slice(0, 50).map((k) => store.delete(k)));
  return (await Promise.all(live.map((k) => store.get(k, { type: "json" })))).filter(Boolean);
}

export default async (req, context) => {
  const store = getStore("prijave");
  const now = Date.now();

  if (req.method === "GET") {
    const list = await recent(store, now);
    return json({ now, clusters: summarize(list, now), typical: typical((await store.get("dur", { type: "json" })) || {}) });
  }

  if (req.method !== "POST") return json({ error: "Metod nije podržan" }, 405);
  let body; try { body = await req.json(); } catch { return json({ error: "Neispravan zahtev" }, 400); }
  const { report, error } = validate(body);
  if (error) return json({ error }, 400);

  const ip = context?.ip || req.headers.get("x-nf-client-connection-ip") || "";
  const hash = (v) => createHash("sha256").update(v + "|" + (process.env.REPORT_SALT || "bez-struje")).digest("hex").slice(0, 16);
  // komšije na istom vaj-faju ili mobilnoj mreži imaju istu IP adresu, pa ih razlikuje oznaka pregledača
  const who = hash(ip), p = hash(ip + "|" + String(body?.cid || "").slice(0, 40));
  const list = await recent(store, now);
  const ipHour = list.filter((r) => r.who === who && now - r.t < 3600e3), mine = list.filter((r) => (r.p || r.who) === p);
  if (ipHour.length >= 20 || mine.filter((r) => now - r.t < 3600e3).length >= 6) return json({ error: "Previše prijava sa iste adrese. Pokušaj kasnije." }, 429);

  const key = clusterKey(report);
  const tag = createHash("sha256").update(key).digest("hex").slice(0, 24);
  if (!mine.some((r) => clusterKey(r) === key && !!r.b === !!report.b)) {
    const r = { ...report, t: now, who, p };
    await store.setJSON(`r/${now}-${randomBytes(4).toString("hex")}`, r);
    list.push(r);
    try {
      if (report.b) await learn(store, list, report, key, tag, now);
      else await warnNeighbours(store, list, report, key, tag, now);
    } catch (e) { console.error("Prijave:", e.message); }
  }
  return json({ now, clusters: summarize(list, now) });
};

// "vratilo se": jednom po kvaru zapamti koliko je trajao (od prve prijave)
async function learn(store, list, report, key, tag, now) {
  const mark = await store.get("d/" + tag, { type: "json" });
  if (mark && now - mark.t < MAX_DUR * 60e3) return;
  const min = durationSample(list, key, now);
  if (min === null) return;
  await store.setJSON("dur", addSample((await store.get("dur", { type: "json" })) || {}, report, min));
  await store.setJSON("d/" + tag, { t: now, min });
}

// dovoljno komšija u kratkom roku, a nema najave službe → obaveštenje onima koji prate ulicu
async function warnNeighbours(store, list, report, key, tag, now) {
  const hit = crowdAlert(list, key, now);
  if (!hit) return;
  const mark = await store.get("a/" + tag, { type: "json" });
  if (mark && now - mark.t < ALERT_QUIET_MS) return;
  const c = { k: report.k, c: report.c, o: report.o, u: street(report.u) };
  const latest = (await getStore("iskljucenja").get("latest", { type: "json" })) || {};
  const { today, hour } = local(new Date(now));
  if (isQuiet(hour)) return; // noću ne budimo ljude; ujutru sledeća prijava pokreće proveru
  const official = (latest.items || []).some((x) => x.k === c.k && (x.to || x.date) >= today && x.date <= today && matches(x, c.u + ", " + c.o));
  await store.setJSON("a/" + tag, { t: now, n: hit.n, official });
  if (official) return; // ljudi koji prate ulicu već su dobili obaveštenje službe
  console.log("Upozorenje komšijama:", c, await sendCrowd(getStore("push"), c, crowdMessage(c, hit.n)));
}

export const config = { path: "/api/reports" };
