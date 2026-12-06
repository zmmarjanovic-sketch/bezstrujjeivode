// GET  /api/reports → grupe prijava iz poslednja 3 sata
// POST /api/reports {k, c, o, u} → nova prijava "nemam ni ja"
// Anonimno: čuva se samo skraćeni hash IP adrese (za zaštitu od spama), ne sama adresa.
import { getStore } from "@netlify/blobs";
import { createHash, randomBytes } from "node:crypto";
import { validate, summarize, clusterKey, WINDOW_MS, KEEP_MS } from "../../lib/reports.mjs";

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
    return json({ now, clusters: summarize(list, now) });
  }

  if (req.method !== "POST") return json({ error: "Metod nije podržan" }, 405);
  let body; try { body = await req.json(); } catch { return json({ error: "Neispravan zahtev" }, 400); }
  const { report, error } = validate(body);
  if (error) return json({ error }, 400);

  const ip = context?.ip || req.headers.get("x-nf-client-connection-ip") || "";
  const who = createHash("sha256").update(ip + "|" + (process.env.REPORT_SALT || "bez-struje")).digest("hex").slice(0, 16);
  const list = await recent(store, now);
  const mine = list.filter((r) => r.who === who);
  if (mine.filter((r) => now - r.t < 3600e3).length >= 6) return json({ error: "Previše prijava sa iste adrese. Pokušaj kasnije." }, 429);

  const key = clusterKey(report);
  if (!mine.some((r) => clusterKey(r) === key)) {
    const r = { ...report, t: now, who };
    await store.setJSON(`r/${now}-${randomBytes(4).toString("hex")}`, r);
    list.push(r);
  }
  return json({ now, clusters: summarize(list, now) });
};

export const config = { path: "/api/reports" };
