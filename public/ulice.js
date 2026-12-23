/* Spisak ulica (OpenStreetMap, © saradnici, ODbL) za predloge dok kucaš: Beograd po opštinama i Novi Sad sa naseljima.
   data/ulice.json: { p: [mesta], s: ["Krunska|1", "Nova|3,5"] }, broj je redni broj mesta. */
(function (root) {
  "use strict";
  const A = root.Addr || (typeof require === "function" ? (require("./addr.js"), globalThis.Addr) : null);
  let L = null, P = null;
  const toks = (s) => A.tokens(s).filter((t) => t.n && !/^(ul|ulic[aieu])$/.test(t.n)).map((t) => t.n.replace("#", ""));
  const plain = (s) => A.nrm(s).split(/[^a-z0-9]+/).filter(Boolean); // "Dvadesetog oktobra" se nalazi i po reči i po broju
  const ORDER = Object.fromEntries([...A.PLACES.bg, ...A.PLACES.ns].map((p, i) => [p, i])); // centralne opštine prve
  function set(d) {
    if (!d || !Array.isArray(d.s)) return null;
    L = d.s.map((r) => { const i = r.lastIndexOf("|"), name = r.slice(0, i); return { name, t: toks(name), w: plain(name), places: r.slice(i + 1).split(",").map((n) => d.p[+n]) }; });
    return L;
  }
  const load = (base) => L ? Promise.resolve(L) : P || (P = fetch((base || "/") + "data/ulice.json").then((r) => (r.ok ? r.json() : null)).then(set).catch(() => null).then((x) => { if (!x) P = null; return x; }));
  // ulice sa baš tim nazivom, u svim mestima: [{name, place}]
  function exact(street) {
    if (!L) return [];
    const k = toks(street).join(" "), out = [];
    if (k) for (const s of L) if (s.t.join(" ") === k) for (const place of s.places) out.push({ name: s.name, place });
    return out;
  }
  // predlozi za ono što je do sada otkucano; prvo tačan naziv, pa početak naziva, pa bilo koja reč
  function suggest(text, { city, place, limit = 10 } = {}) {
    if (!L) return [];
    const w = A.splitWatch(text), q = toks(w.street), pq = w.place ? A.nrm(w.place) : "";
    if (!q.length || q.join("").length < 2) return [];
    const hits = [];
    for (const s of L) {
      let at = -1;
      for (const t of [s.t, s.w]) for (let i = 0; i + q.length <= t.length && at < 0; i++) if (q.every((x, k) => t[i + k].startsWith(k < q.length - 1 && x.length > 3 ? x.slice(0, -1) : x))) at = i;
      if (at < 0) continue;
      const full = s.t.length === q.length && q.every((x, k) => x === s.t[k]);
      for (const p of s.places) {
        if (pq && !A.nrm(p).startsWith(pq)) continue;
        hits.push({ name: s.name, place: p, r: (full ? 0 : at === 0 ? 10 : 20) + (p === place ? 0 : A.cityOf(p) === city ? 1 : 3) + Math.min(s.t.length, 6) });
      }
    }
    hits.sort((a, b) => a.r - b.r || a.name.localeCompare(b.name, "sr") || ORDER[a.place] - ORDER[b.place]);
    return hits.slice(0, limit).map((h) => ({ name: h.name, num: w.num, place: h.place, label: h.name + (w.num ? " " + w.num : "") }));
  }
  const api = { load, set, exact, suggest, ready: () => !!L };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Ulice = api;
})(typeof window !== "undefined" ? window : globalThis);
