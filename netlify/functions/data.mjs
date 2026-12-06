// GET /api/data  → poslednja sačuvana isključenja (JSON).
// Ako još ništa nije sačuvano (prvi deploy), preuzima odmah i čuva.
import { getStore } from "@netlify/blobs";
import { scrapeAll } from "../../lib/scrape.mjs";

export default async () => {
  const store = getStore("iskljucenja");
  let data = await store.get("latest", { type: "json" });
  if (!data) {
    // prvi put: brzo preuzimanje bez traženja opština (to radi zakazana funkcija)
    data = await scrapeAll();
    if (data.count) await store.setJSON("latest", data);
  }
  return new Response(JSON.stringify(data), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=300",
      "access-control-allow-origin": "*",
    },
  });
};

export const config = { path: "/api/data" };
