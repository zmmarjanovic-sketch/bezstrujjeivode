/* Čitanje spiskova adresa iz EDS objava:
   "naselje Pećani: Blagoja Rankovića: bb,2-20,26, M.Mil. 6 deo 1 prol: bb, …"
   → naselja → ulice (skraćenice raspisane, „6 deo“, „1. prilaz“ spojeni pod istu ulicu) → kućni brojevi.
   Koristi ga i sajt (app.js) i server (lib/notify.mjs), zato je bez zavisnosti. */
(function (root) {
  "use strict";
  const NUMS = /^[\s,]*(bb|\d)/i;
  // deo ulice: "6 deo", "2.deo", "3deo 1 pr", "1. prilaz", "Prvi deo", "6 deo 4 prol"
  const PART = /\s(?:\d+\.?\s*|(?:prvi|drugi|treći|treci|četvrti|cetvrti|peti|šesti|sesti)\s+)?(?:deo|prilaz|pr|prol)\b.*$/i;
  const low = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "dj");

  function parse(u) {
    if (!u || u.indexOf(":") < 0) return null;
    const parts = String(u).split(/,\s+(?=[^,:]+:)/);
    let naselje = "", ok = 0;
    const rows = [];
    for (let p of parts) {
      p = p.trim();
      const nm = p.match(/^naselje\s+([^:]+):\s*/i);
      if (nm) { naselje = nm[1].trim(); p = p.slice(nm[0].length); }
      const i = p.indexOf(":");
      if (i < 0) return null; // nije spisak adresa
      const name = p.slice(0, i).trim(), nums = p.slice(i + 1).replace(/^[\s,]+/, "").replace(/\s*,\s*/g, ",").replace(/[,\s.]+$/, "");
      if (!name || (nums && !NUMS.test(nums))) return null;
      ok++;
      rows.push({ naselje, name, nums });
    }
    if (!ok) return null;
    // osnovni naziv ulice (bez "6 deo", "1. prilaz")
    for (const r of rows) { r.base = r.name.replace(PART, "").trim() || r.name; r.part = r.name.slice(r.base.length).trim(); }
    // skraćenice: "M.Mil.", "M.Milenkovića", "M Milenkovića" → "Milovana Milenkovića" ako postoji u istoj objavi
    const full = [...new Set(rows.map((r) => r.base))].filter((b) => !/\./.test(b) && b.split(/\s+/).every((w) => w.length > 2 || /^\d/.test(w)));
    for (const r of rows) {
      const t = r.base.split(/[.\s]+/).filter(Boolean);
      if (t.length < 2 || !t.some((w) => w.length <= 3)) continue;
      const hit = full.find((f) => { const ft = f.split(/\s+/); return ft.length === t.length && f !== r.base && t.every((w, i) => low(ft[i]).startsWith(low(w))); });
      if (hit) r.base = hit;
    }
    // grupisanje: naselje → ulica → delovi
    const out = [];
    for (const r of rows) {
      let g = out.find((x) => x.naselje === r.naselje); if (!g) out.push((g = { naselje: r.naselje, streets: [] }));
      let s = g.streets.find((x) => x.name === r.base); if (!s) g.streets.push((s = { name: r.base, parts: [] }));
      s.parts.push({ label: r.part, nums: r.nums });
    }
    return out;
  }

  // "26-50" (parni), "1-13c" (neparni), "8", "bb" — da li je kućni broj obuhvaćen
  function covers(nums, n) {
    const N = parseInt(n, 10); if (!N) return false;
    for (const tok of String(nums).split(",")) {
      const m = tok.trim().match(/^(\d+)[a-zčćšžđ]?\s*(?:-\s*(\d+)[a-zčćšžđ]?)?$/i);
      if (!m) continue;
      const a = +m[1], b = m[2] ? +m[2] : a;
      if (N < Math.min(a, b) || N > Math.max(a, b)) continue;
      if (a !== b && a % 2 === b % 2 && N % 2 !== a % 2) continue; // EDS navodi parnu i neparnu stranu posebno
      return true;
    }
    return false;
  }

  // "Ivka Milosavljevića 30" → { street: "ivka milosavljevica", num: "30" }
  function splitWatch(w) {
    const m = String(w).trim().match(/^(.*?\D)\s*(\d+[a-zčćšžđ]?)\s*$/i);
    return m ? { street: m[1].replace(/[\s,]+$/, ""), num: m[2] } : { street: String(w).trim(), num: null };
  }

  // za praćenu adresu sa brojem: true = broj je na spisku, false = ulica jeste, broj nije, null = ne može da se kaže
  function numberStatus(u, watch, matchStreet) {
    const { street, num } = splitWatch(watch);
    if (!num) return null;
    const g = parse(u); if (!g) return null;
    let seen = false;
    for (const x of g) for (const s of x.streets) {
      if (!matchStreet(s.name, street)) continue;
      seen = true;
      if (s.parts.some((p) => !p.nums || covers(p.nums, num))) return true;
    }
    return seen ? false : null;
  }

  // zapis za prikaz: "2-20,26" → "2–20, 26"
  const pretty = (nums) => String(nums).split(",").filter(Boolean).map((t) => t.replace(/-/g, "–")).join(", ");

  const api = { parse, covers, splitWatch, numberStatus, pretty };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.Addr = api;
})(typeof window !== "undefined" ? window : globalThis);
