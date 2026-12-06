// GET /api/health → stanje izvora (koristi stranica /status/)
import { getStore } from "@netlify/blobs";

export default async () => {
  const h = await getStore("iskljucenja").get("health", { type: "json" });
  return new Response(JSON.stringify(h || { checked: null, sources: {} }), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=120" },
  });
};

export const config = { path: "/api/health" };
