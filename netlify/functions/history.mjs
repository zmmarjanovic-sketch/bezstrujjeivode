// GET /api/history?q=Dimitrija Tucovića, Zvezdara&days=30
// → koliko puta se ulica pojavila u isključenjima u poslednjih N dana
import { getStore } from "@netlify/blobs";
import { countFor } from "../../lib/history.mjs";
import { streetScore } from "../../lib/score.mjs";

const ymd = (d) => d.toISOString().slice(0, 10);

export default async (req) => {
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").slice(0, 80);
  const days = Math.min(90, Math.max(1, +url.searchParams.get("days") || 30));
  if (q.trim().length < 3) return Response.json({ error: "Upiši ulicu." }, { status: 400 });

  const store = getStore("iskljucenja");
  const from = new Date(Date.now() - days * 864e5), today = new Date();
  const { blobs } = await store.list({ prefix: "h/" });
  const keys = blobs.map((b) => b.key).filter((k) => { const d = k.slice(2); return d >= ymd(from) && d <= ymd(today); });
  const list = await Promise.all(keys.map(async (k) => ({ date: k.slice(2), items: (await store.get(k, { type: "json" })) || [] })));
  const res = countFor(list, q);
  return new Response(JSON.stringify({ q, days, since: list.map((x) => x.date).sort()[0] || null, ...res, score: streetScore(res) }), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=600" },
  });
};

export const config = { path: "/api/history" };
