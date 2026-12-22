// GET /api/top?days=30 → opštine i mesta sa najviše kvarova (lib/top.mjs)
import { getStore } from "@netlify/blobs";
import { topFaults } from "../../lib/top.mjs";
import { loadDays } from "../../lib/history.mjs";

export default async (req) => {
  const days = Math.min(90, Math.max(7, +new URL(req.url).searchParams.get("days") || 30));
  const r = await loadDays(getStore("iskljucenja"), days);
  return new Response(JSON.stringify({ days, from: r.from, to: r.to, ...topFaults(r.days) }), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=3600" },
  });
};

export const config = { path: "/api/top" };
