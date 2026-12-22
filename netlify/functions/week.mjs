// GET /api/week?c=bg&o=Vračar → poslednjih 7 dana za sliku nedelje (lib/top.mjs, weekOf)
import { getStore } from "@netlify/blobs";
import { weekOf } from "../../lib/top.mjs";
import { loadDays } from "../../lib/history.mjs";

export default async (req) => {
  const q = new URL(req.url).searchParams, c = q.get("c") || "bg", o = (q.get("o") || "").slice(0, 40) || null;
  if (!["bg", "ns", "rs"].includes(c)) return Response.json({ error: "Nepoznat grad" }, { status: 400 });
  const r = await loadDays(getStore("iskljucenja"), 7);
  return new Response(JSON.stringify({ c, o, from: r.from, to: r.to, ...weekOf(r.days, c, o) }), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=1800" },
  });
};

export const config = { path: "/api/week" };
