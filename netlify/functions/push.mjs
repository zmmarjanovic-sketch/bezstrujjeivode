// Prijava na obaveštenja (Web Push)
// GET    /api/push            → { publicKey }
// POST   /api/push  { subscription, streets }   → prijava ili izmena ulica
// POST   /api/push  { subscription, admin }     → upozorenja o izvorima za vlasnika (admin = ADMIN_KEY)
// DELETE /api/push  { endpoint }                → odjava
import { getStore } from "@netlify/blobs";
import { createHash } from "node:crypto";
import webpush from "web-push";

const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
export const subKey = (endpoint, p = "s/") => p + createHash("sha256").update(endpoint).digest("hex").slice(0, 32);
const same = (a, b) => { const x = createHash("sha256").update(String(a)).digest(), y = createHash("sha256").update(String(b)).digest(); return x.equals(y); };
const clean = (s) => String(s ?? "").replace(/[<>\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, 80);

export default async (req) => {
  if (req.method === "GET") {
    if (!process.env.VAPID_PUBLIC_KEY) return json({ error: "Obaveštenja još nisu podešena." }, 503);
    return json({ publicKey: process.env.VAPID_PUBLIC_KEY });
  }
  let b; try { b = await req.json(); } catch { return json({ error: "Neispravan zahtev" }, 400); }
  const store = getStore("push");

  if (req.method === "DELETE") {
    if (b?.endpoint) { await store.delete(subKey(b.endpoint)); await store.delete(subKey(b.endpoint, "a/")); }
    return json({ ok: true });
  }
  if (req.method !== "POST") return json({ error: "Metod nije podržan" }, 405);

  const s = b?.subscription;
  if (!s?.endpoint || !/^https:\/\//.test(s.endpoint) || !s.keys?.p256dh || !s.keys?.auth) return json({ error: "Neispravna prijava" }, 400);
  if (b.admin !== undefined) {
    if (!process.env.ADMIN_KEY || !same(b.admin, process.env.ADMIN_KEY)) return json({ error: "Pogrešan ključ" }, 403);
    await store.setJSON(subKey(s.endpoint, "a/"), { subscription: { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } }, created: Date.now() });
    return json({ ok: true, admin: true });
  }
  const streets = (Array.isArray(b.streets) ? b.streets : []).map(clean).filter((x) => x.length >= 3).slice(0, 10);
  const k = subKey(s.endpoint);
  const old = (await store.get(k, { type: "json" })) || {};
  await store.setJSON(k, { subscription: { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } }, streets, ...(old.log ? { log: old.log } : { sent: old.sent || [] }), created: old.created || Date.now(), updated: Date.now() });
  // potvrda na telefonu odmah posle uključivanja, da korisnik vidi da radi
  let hello = false;
  if (b.hello && streets.length && process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    try {
      webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:kontakt@example.com", process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
      await webpush.sendNotification(s, JSON.stringify({ title: "Obaveštenja su uključena", body: "Javićemo ti kad se najavi isključenje za: " + streets.join("; "), tag: "dobrodoslica", url: "/" }), { TTL: 600 });
      hello = true;
    } catch (e) { console.error("Potvrda nije poslata:", e.statusCode || e.message); }
  }
  return json({ ok: true, streets, hello });
};

export const config = { path: "/api/push" };
