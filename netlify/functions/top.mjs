// GET /api/top?days=30 → opštine i mesta sa najviše kvarova (lib/top.mjs)
import { getStore } from "@netlify/blobs";
import { topFaults } from "../../lib/top.mjs";

const ymd = (d) => d.toISOString().slice(0, 10);

export default async (req) => {
  const days = Math.min(90, Math.max(7, +new URL(req.url).searchParams.get("days") || 30));
  const store = getStore("iskljucenja");
  const from = ymd(new Date(Date.now() - days * 864e5)), to = ymd(new Date());
  const { blobs } = await store.list({ prefix: "h/" });
  const keys = blobs.map((b) => b.key).filter((k) => k.slice(2) >= from && k.slice(2) <= to);
  const list = await Promise.all(keys.map(async (k) => ({ date: k.slice(2), items: (await store.get(k, { type: "json" })) || [] })));
  return new Response(JSON.stringify({ days, from: keys.map((k) => k.slice(2)).sort()[0] || null, ...topFaults(list) }), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=3600" },
  });
};

export const config = { path: "/api/top" };
