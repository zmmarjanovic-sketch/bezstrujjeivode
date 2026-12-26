// Određivanje beogradske opštine iz adrese (OpenStreetMap Nominatim).
// Pravila korišćenja Nominatim-a: najviše 1 upit u sekundi, svoj User-Agent, keširanje rezultata.
// https://operations.osmfoundation.org/policies/nominatim/

export const BG_OPSTINE = ["Stari Grad", "Vračar", "Savski Venac", "Novi Beograd", "Zemun", "Zvezdara", "Voždovac", "Palilula", "Čukarica", "Rakovica", "Surčin", "Grocka", "Barajevo", "Lazarevac", "Mladenovac", "Obrenovac", "Sopot"];
// opštine sa daljinskim grejanjem: kad ista ulica postoji na više mesta, njih biramo prvo
const CENTRAL = new Set(["Stari Grad", "Vračar", "Savski Venac", "Novi Beograd", "Zemun", "Zvezdara", "Voždovac", "Palilula", "Čukarica", "Rakovica"]);
const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "dj");
const CANON = Object.fromEntries(BG_OPSTINE.map((o) => [norm(o), o]));

// Iz jednog Nominatim "address" objekta izvlači opštinu
export function opstinaFromAddress(ad = {}) {
  for (const v of [ad.suburb, ad.city_district, ad.city, ad.municipality, ad.county]) {
    if (!v) continue;
    const m = v.match(/^Beograd \((.+)\)$/) || v.match(/^Gradska opština (.+)$/i);
    const name = m ? m[1] : v;
    if (CANON[norm(name)]) return CANON[norm(name)];
  }
  return null;
}

// Od više rezultata bira najverovatniju opštinu
export function pickOpstina(results = []) {
  const found = results.map((r) => opstinaFromAddress(r.address)).filter(Boolean);
  return found.find((o) => CENTRAL.has(o)) || found[0] || null;
}

// "Jurija Gagarina 152 (tri ulaza) – kvar..." → "Jurija Gagarina 152"
// "Radovi u Jurija Gagarina ulici" → "Jurija Gagarina" (za više ulica odjednom ne pogađamo)
export const addressKey = (u) => {
  const a = u.split(/\s+[–-]\s+|\s*\(/)[0].trim(), r = a.match(/^Radovi u (?:ulici\s+)?(.+?)(?:\s+ulici)?$/i);
  return r && !/^ulicama\b|\si\s/i.test(r[1]) ? r[1] : a;
};
const streetOnly = (a) => a.replace(/\s+\d+\w?$/, "").trim();

const UA = "BezStrujeIVode/1.0 (nezavisan servis; kontakt preko sajta)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// opština iz tačne lokacije radova
async function reverse([lng, lat]) {
  const r = await fetch("https://nominatim.openstreetmap.org/reverse?" + new URLSearchParams({ format: "jsonv2", addressdetails: "1", "accept-language": "sr-Latn", zoom: "14", lat, lon: lng }), { headers: { "user-agent": UA }, signal: AbortSignal.timeout(2500) });
  if (!r.ok) throw new Error(`nominatim ${r.status}`);
  return opstinaFromAddress((await r.json()).address);
}
async function nominatim(params) {
  const url = "https://nominatim.openstreetmap.org/search?" + new URLSearchParams({ format: "jsonv2", addressdetails: "1", countrycodes: "rs", "accept-language": "sr-Latn", limit: "3", ...params });
  const r = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(2500) });
  if (!r.ok) throw new Error(`nominatim ${r.status}`);
  return r.json();
}

// Dopunjuje polje "o" (opština) za stavke koje imaju samo "Beograd".
// cache: obični objekat { adresa: opština|null }, menja se na mestu.
// deadline: posle tog trenutka nema novih upita (ostatak ide u sledećem satu, keš se puni postepeno)
export async function enrichBelgrade(items, cache, { maxLookups = 10, deadline = Infinity } = {}) {
  let lookups = 0;
  for (const x of items) {
    if (x.c === "bg" && x.o === "Beograd" && x.m?.p) {
      const key = "@" + x.m.p.join(",");
      if (!(key in cache)) { if (lookups >= maxLookups || Date.now() > deadline) continue; try { cache[key] = await reverse(x.m.p); lookups++; await sleep(1100); } catch (e) { continue; } }
      if (cache[key]) x.o = cache[key];
      continue;
    }
    if (x.c !== "bg" || x.o !== "Beograd" || x.ng || (x.q && !x.q.length)) continue; // bez ulice nema šta da se traži, a kad ista ulica postoji u više opština ne pogađamo
    const key = x.q?.[0] || addressKey(x.u);
    if (!(key in cache)) {
      if (lookups >= maxLookups || Date.now() > deadline) continue;
      try {
        let o = pickOpstina(await nominatim({ q: key + ", Beograd" })); lookups++; await sleep(1100);
        if (!o) { o = pickOpstina(await nominatim({ street: streetOnly(key), city: "Beograd" })); lookups++; await sleep(1100); }
        cache[key] = o;
      } catch (e) { continue; }
    }
    if (cache[key]) x.o = cache[key];
  }
  return lookups;
}
