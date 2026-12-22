// GET /ulica/vracar/krunska/ → strana jedne ulice (lib/ulica.mjs)
// GET /sitemap-ulice.xml     → ulice koje su se bar dva puta pojavile u objavama
import { getStore } from "@netlify/blobs";
import { loadDays } from "../../lib/history.mjs";
import { local } from "../../lib/notify.mjs";
import { TPL, ULICE, LOC } from "../../lib/stranice.gen.mjs";
import { index, placeBySlug, placeUrl, slug, streetPage, streetsIn, urlOf } from "../../lib/ulica.mjs";

const dec = (s) => { try { return slug(decodeURIComponent(s || "")); } catch { return ""; } };
const cache = (s) => ({ "cache-control": "public, max-age=300", "netlify-cdn-cache-control": `public, durable, s-maxage=${s}, stale-while-revalidate=86400` });

export default async (req) => {
  const u = new URL(req.url), site = (process.env.URL || u.origin).replace(/\/$/, "");
  const store = getStore("iskljucenja");
  const load = async () => { const [r, latest] = await Promise.all([loadDays(store, 90), store.get("latest", { type: "json" })]); return { ...r, items: latest?.items || [] }; };

  if (u.pathname === "/sitemap-ulice.xml") {
    const d = await load(), day = new Date().toISOString().slice(0, 10);
    const list = streetsIn(d.days, d.items, ULICE).filter((s) => s.n >= 2).slice(0, 2000);
    return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${list.map((s) => `<url><loc>${site}${urlOf(s.name, s.place)}</loc><lastmod>${day}</lastmod></url>`).join("\n")}\n</urlset>\n`, { headers: { "content-type": "application/xml; charset=utf-8", ...cache(21600) } });
  }

  const [, , ps, us] = u.pathname.split("/"), place = placeBySlug(dec(ps));
  if (place && !us) return Response.redirect(site + placeUrl(place), 302);
  const name = place && TPL && index(ULICE)[place]?.get(dec(us));
  if (!name) {
    const r = await fetch(site + "/404.html").catch(() => null);
    return new Response(r?.ok ? await r.text() : "Strana ne postoji", { status: 404, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } });
  }
  if (u.pathname !== urlOf(name, place)) return Response.redirect(site + urlOf(name, place), 301);
  const d = await load();
  const more = streetsIn(d.days, d.items, ULICE).filter((s) => s.place === place && s.name !== name).slice(0, 12);
  const html = streetPage({ tpl: TPL, site, name, place, loc: LOC[place] || "u mestu " + place, days: d.days, since: d.from, items: d.items, today: local().today, more });
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", ...cache(1800) } });
};

export const config = { path: ["/ulica/*", "/sitemap-ulice.xml"] };
