// GET /api/vreme → važeća upozorenja RHMZ-a za Srbiju (Meteoalarm), osveženo na 4 minuta.
import { getMeteo } from "../../lib/vreme.mjs";

const reply = (body, status, age) => new Response(JSON.stringify(body), {
  status,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "public, max-age=60",
    // zajednički keš: Meteoalarm se pita najviše jednom u 4 minuta, ma koliko ljudi bilo na sajtu
    "netlify-cdn-cache-control": `public, s-maxage=${age}`,
  },
});
export default async () => {
  try { return reply({ fetched: new Date().toISOString(), items: await getMeteo() }, 200, 240); }
  catch (e) { console.error("Vreme:", e.message); return reply({ error: "Upozorenja trenutno nisu dostupna" }, 503, 30); }
};
export const config = { path: "/api/vreme" };
