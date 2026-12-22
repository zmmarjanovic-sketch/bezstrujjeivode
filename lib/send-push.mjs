// Slanje obaveštenja svim prijavljenima (poziva ga zakazana funkcija posle preuzimanja).
import webpush from "web-push";
import { pickNotifications } from "./notify.mjs";
import { matches } from "./history.mjs";

export async function sendAll(pushStore, items, now = new Date()) {
  const { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv, VAPID_SUBJECT: subject } = process.env;
  if (!pub || !priv) return { skipped: "VAPID ključevi nisu podešeni" };
  webpush.setVapidDetails(subject || "mailto:kontakt@example.com", pub, priv);

  const { blobs } = await pushStore.list({ prefix: "s/" });
  let sent = 0, removed = 0;
  for (const b of blobs) {
    const sub = await pushStore.get(b.key, { type: "json" });
    if (!sub?.subscription) continue;
    const { messages, log, changed } = pickNotifications(sub, items, now);
    if (!messages.length && !changed) continue;
    let gone = false;
    for (const m of messages) {
      try { await webpush.sendNotification(sub.subscription, JSON.stringify(m), { TTL: 6 * 3600, urgency: "high" }); sent++; }
      catch (e) { if (e.statusCode === 404 || e.statusCode === 410) { gone = true; break; } }
    }
    if (gone) { await pushStore.delete(b.key); removed++; }
    else { const { sent: _staro, ...rest } = sub; await pushStore.setJSON(b.key, { ...rest, log }); }
  }
  return { subscribers: blobs.length, sent, removed };
}

// Upozorenja vlasniku sajta kad neki izvor prestane da radi (prijave sa ključem "a/…").
export async function sendAdmin(pushStore, alerts) {
  const { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv, VAPID_SUBJECT: subject } = process.env;
  if (!alerts.length) return { sent: 0 };
  if (!pub || !priv) return { skipped: "VAPID ključevi nisu podešeni" };
  webpush.setVapidDetails(subject || "mailto:kontakt@example.com", pub, priv);
  const { blobs } = await pushStore.list({ prefix: "a/" });
  let sent = 0;
  for (const b of blobs) {
    const sub = await pushStore.get(b.key, { type: "json" });
    if (!sub?.subscription) continue;
    for (const a of alerts) {
      try { await webpush.sendNotification(sub.subscription, JSON.stringify({ title: a.title, body: a.body, url: "/status/", tag: "izvor-" + a.id }), { TTL: 24 * 3600 }); sent++; }
      catch (e) { if (e.statusCode === 404 || e.statusCode === 410) { await pushStore.delete(b.key); break; } }
    }
  }
  return { admins: blobs.length, sent };
}

// Upozorenje iz prijava komšija: svima koji prate tu ulicu (c = grupa prijava, msg = tekst)
export async function sendCrowd(pushStore, c, msg) {
  const { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv, VAPID_SUBJECT: subject } = process.env;
  if (!pub || !priv) return { skipped: "VAPID ključevi nisu podešeni" };
  webpush.setVapidDetails(subject || "mailto:kontakt@example.com", pub, priv);
  const x = { k: c.k, s: "k", c: c.c, o: c.o, u: c.u };
  const { blobs } = await pushStore.list({ prefix: "s/" });
  let sent = 0;
  for (const b of blobs) {
    const sub = await pushStore.get(b.key, { type: "json" });
    if (!sub?.subscription || !(sub.streets || []).some((s) => matches(x, s))) continue;
    try { await webpush.sendNotification(sub.subscription, JSON.stringify(msg), { TTL: 2 * 3600, urgency: "high" }); sent++; }
    catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await pushStore.delete(b.key); }
  }
  return { sent };
}
