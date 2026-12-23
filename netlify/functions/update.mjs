// Zakazana funkcija: na svakih sat vremena preuzima isključenja i čuva ih u Netlify Blobs.
import { getStore } from "@netlify/blobs";
import { scrapeAll, cityPast, keepFailed } from "../../lib/scrape.mjs";
import { mergeDay, byDate, COLLECT_FROM } from "../../lib/history.mjs";
import { sendAll, sendAdmin } from "../../lib/send-push.mjs";
import { updateHealth, downPlaces } from "../../lib/health.mjs";

export default async () => {
  const t0 = Date.now();
  const store = getStore("iskljucenja");
  const geoCache = (await store.get("geo-cache", { type: "json" })) || {};
  // izmene linija (Sekretarijat za javni prevoz): spisak najviše dvaput dnevno, strana svake izmene samo jednom
  const bgp = (await store.get("bgprevoz", { type: "json" })) || {};
  const data = await scrapeAll({ geoCache, bgp });
  await Promise.all([store.setJSON("geo-cache", geoCache), store.setJSON("bgprevoz", bgp)]);
  // nadzor izvora (i kad su svi pali, baš tada je bitno)
  try {
    const { health, alerts } = updateHealth(await store.get("health", { type: "json" }), data.sources);
    await store.setJSON("health", health);
    data.down = downPlaces(health);
    if (alerts.length) console.log("Upozorenja o izvorima:", alerts.map((a) => a.title), await sendAdmin(getStore("push"), alerts));
  } catch (e) { console.error("Nadzor izvora:", e.message); }
  // ne briši dobre podatke ako su svi izvori pali
  if (data.count === 0 && data.errors.length) {
    console.error("Nijedan izvor nije odgovorio:", data.errors);
    return;
  }
  const kept = keepFailed(data, await store.get("latest", { type: "json" }));
  if (kept) console.log("Zadržano od izvora koji nisu odgovorili:", kept);
  await store.setJSON("latest", data);
  // istorija: dopuni dnevne spiskove (h/2026-12-02 …)
  // bez radova na putu, mogućih prekida i jučerašnjeg izveštaja toplane: to nisu novi kvarovi
  await Promise.all(Object.entries(byDate(data.items.filter((x) => x.k !== "r" && !x.may && !x.old))).map(async ([date, items]) => {
    const old = (await store.get("h/" + date, { type: "json" })) || [];
    await store.setJSON("h/" + date, mergeDay(old, items));
  }));
  // jednom dnevno (u 6h po beogradskom vremenu) nova objava sajta osveži spisak upisan u stranice za pretraživače
  const hook = process.env.BUILD_HOOK_URL;
  if (hook && new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Belgrade", hour: "2-digit", hourCycle: "h23" }).format(new Date()) === "06") {
    try { await fetch(hook, { method: "POST", signal: AbortSignal.timeout(5000) }); console.log("Pokrenuta nova objava (spisak u stranicama)"); } catch (e) { console.error("Build hook:", e.message); }
  }
  // obaveštenja na telefon
  try { console.log("Obaveštenja:", await sendAll(getStore("push"), data.items)); } catch (e) { console.error("Obaveštenja nisu poslata:", e.message); }
  // novi gradovi: jednom dopuni istoriju starim objavama (zakazana funkcija ima 30 s, pa samo kad ima vremena)
  try {
    if (Date.now() - t0 < 4000 && !(await store.get("istorija-gradovi", { type: "json" }))) {
      const past = byDate(await cityPast(COLLECT_FROM));
      for (const [date, items] of Object.entries(past)) await store.setJSON("h/" + date, mergeDay((await store.get("h/" + date, { type: "json" })) || [], items));
      await store.setJSON("istorija-gradovi", { at: new Date().toISOString() });
      console.log("Istorija gradova dopunjena:", Object.keys(past).length, "dana");
    }
  } catch (e) { console.error("Istorija gradova:", e.message); }
  console.log(`Sačuvano ${data.count} isključenja`, data.errors.length ? data.errors : "");
};

export const config = { schedule: "@hourly" };
