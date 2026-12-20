// Zakazana funkcija: na svakih sat vremena preuzima isključenja i čuva ih u Netlify Blobs.
import { getStore } from "@netlify/blobs";
import { scrapeAll } from "../../lib/scrape.mjs";
import { mergeDay, byDate } from "../../lib/history.mjs";
import { sendAll, sendAdmin } from "../../lib/send-push.mjs";
import { updateHealth } from "../../lib/health.mjs";

export default async () => {
  const store = getStore("iskljucenja");
  const geoCache = (await store.get("geo-cache", { type: "json" })) || {};
  const data = await scrapeAll({ geoCache });
  await store.setJSON("geo-cache", geoCache);
  // nadzor izvora (i kad su svi pali, baš tada je bitno)
  try {
    const { health, alerts } = updateHealth(await store.get("health", { type: "json" }), data.sources);
    await store.setJSON("health", health);
    if (alerts.length) console.log("Upozorenja o izvorima:", alerts.map((a) => a.title), await sendAdmin(getStore("push"), alerts));
  } catch (e) { console.error("Nadzor izvora:", e.message); }
  // ne briši dobre podatke ako su svi izvori pali
  if (data.count === 0 && data.errors.length) {
    console.error("Nijedan izvor nije odgovorio:", data.errors);
    return;
  }
  await store.setJSON("latest", data);
  // istorija: dopuni dnevne spiskove (h/2026-12-02 …)
  for (const [date, items] of Object.entries(byDate(data.items))) {
    const old = (await store.get("h/" + date, { type: "json" })) || [];
    await store.setJSON("h/" + date, mergeDay(old, items));
  }
  // jednom dnevno (u 6h po beogradskom vremenu) nova objava sajta osveži spisak upisan u stranice za pretraživače
  const hook = process.env.BUILD_HOOK_URL;
  if (hook && new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Belgrade", hour: "2-digit", hourCycle: "h23" }).format(new Date()) === "06") {
    try { await fetch(hook, { method: "POST", signal: AbortSignal.timeout(5000) }); console.log("Pokrenuta nova objava (spisak u stranicama)"); } catch (e) { console.error("Build hook:", e.message); }
  }
  // obaveštenja na telefon
  try { console.log("Obaveštenja:", await sendAll(getStore("push"), data.items)); } catch (e) { console.error("Obaveštenja nisu poslata:", e.message); }
  console.log(`Sačuvano ${data.count} isključenja`, data.errors.length ? data.errors : "");
};

export const config = { schedule: "@hourly" };
