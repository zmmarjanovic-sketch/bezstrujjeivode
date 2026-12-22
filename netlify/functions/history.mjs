// GET /api/history?q=Dimitrija Tucovića, Zvezdara&days=30
// → koliko puta je ulica ostala bez struje, vode ili grejanja u poslednjih N dana
import { getStore } from "@netlify/blobs";
import { countFor, loadDays } from "../../lib/history.mjs";
import { streetScore } from "../../lib/score.mjs";

export default async (req) => {
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").slice(0, 80);
  const days = Math.min(90, Math.max(1, +url.searchParams.get("days") || 30));
  if (q.trim().length < 3) return Response.json({ error: "Upiši ulicu." }, { status: 400 });
  const r = await loadDays(getStore("iskljucenja"), days);
  const res = countFor(r.days, q);
  return new Response(JSON.stringify({ q, days, since: r.from, ...res, score: streetScore(res) }), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=600" },
  });
};

export const config = { path: "/api/history" };
