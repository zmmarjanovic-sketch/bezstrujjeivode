/* Mapa zatvorene ulice i okolnih ulica iz OpenStreetMap podataka (Overpass API).
   Crta se kao SVG, bez pločica mape. © OpenStreetMap saradnici, ODbL. */
(function (root) {
  "use strict";
  const CITY_BBOX = { bg: [44.68, 20.2, 44.95, 20.65], ns: [45.19, 19.72, 45.32, 19.95] }; // južno, zapadno, severno, istočno
  const CENTER = { "Novi Beograd": [44.815, 20.4], "Zemun": [44.85, 20.38], "Stari Grad": [44.82, 20.46], "Vračar": [44.8, 20.475], "Savski Venac": [44.795, 20.455], "Zvezdara": [44.8, 20.5], "Voždovac": [44.78, 20.48], "Palilula": [44.82, 20.49], "Čukarica": [44.78, 20.41], "Rakovica": [44.75, 20.44], "Novi Sad": [45.255, 19.845], "Beograd": [44.815, 20.46] };
  const ENDPOINTS = ["https://overpass-api.de/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];

  // latinica → ćirilica (nazivi ulica u OSM-u su na ćirilici)
  const DIG = [["DŽ", "Џ"], ["Dž", "Џ"], ["dž", "џ"], ["LJ", "Љ"], ["Lj", "Љ"], ["lj", "љ"], ["NJ", "Њ"], ["Nj", "Њ"], ["nj", "њ"]];
  const ONE = { A: "А", B: "Б", V: "В", G: "Г", D: "Д", Đ: "Ђ", E: "Е", Ž: "Ж", Z: "З", I: "И", J: "Ј", K: "К", L: "Л", M: "М", N: "Н", O: "О", P: "П", R: "Р", S: "С", T: "Т", Ć: "Ћ", U: "У", F: "Ф", H: "Х", C: "Ц", Č: "Ч", Š: "Ш" };
  for (const k of Object.keys(ONE)) ONE[k.toLowerCase()] = ONE[k].toLowerCase();
  const toCyr = (s) => { for (const [a, b] of DIG) s = s.split(a).join(b); return s.replace(/[A-Za-zĐđŽžĆćČčŠš]/g, (c) => ONE[c] || c); };

  // "Radovi u ulicama Surčinska i Vojvođanska" → ["Surčinska", "Vojvođanska"]
  // "Radovi u Hajduk Veljkovoj ulici" → ["Hajduk Veljkova"]
  function streetNames(u) {
    u = String(u).replace(/\s*[-–,]\s*(?:faza|deonica|\d+\. etapa).*$/i, "").replace(/\s+u naselju\s.*$/i, "").replace(/\s*\(.*$/, "");
    let m = u.match(/u ulicama\s+(.+)$/i);
    if (m) return m[1].split(/\s*,\s*|\s+i\s+/).map((s) => s.trim()).filter(Boolean);
    m = u.match(/u ulici\s+(.+?)(?:\s+(?:od|na delu|kod)\s+.*)?$/i);
    if (m) return [m[1].trim()];
    m = u.match(/u\s+((?:[\p{Lu}][\p{L}]*\s+)*[\p{Lu}][\p{L}]*?)oj\s+ulici/u);
    if (m) return [m[1] + "a"];
    return [];
  }

  // ključ za keš i unapred spremljene mape: "bg-bulevar-mihajla-pupina"
  const ASCII = { č: "c", ć: "c", š: "s", ž: "z", đ: "dj" };
  function key({ u, c }) {
    const n = streetNames(u); if (!n.length) return "";
    return (c || "bg") + "-" + n.join("-").toLowerCase().replace(/[čćšžđ]/g, (x) => ASCII[x]).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }
  const R = 6371000, rad = Math.PI / 180;
  const dist = (a, b) => { const x = (b[0] - a[0]) * rad * Math.cos((a[1] + b[1]) / 2 * rad), y = (b[1] - a[1]) * rad; return Math.hypot(x, y) * R; };
  // Douglas-Peucker u metrima
  function simplify(pts, tol = 4) {
    if (pts.length < 3) return pts;
    const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
    const st = [[0, pts.length - 1]];
    while (st.length) {
      const [i, j] = st.pop(); let mx = 0, k = -1;
      const A = pts[i], B = pts[j], ab = dist(A, B) || 1e-9;
      for (let n = i + 1; n < j; n++) {
        const d = Math.abs((dist(A, pts[n]) + dist(pts[n], B) - ab)); // približno odstupanje
        if (d > mx) { mx = d; k = n; }
      }
      if (mx > tol / 4 && k > 0) { keep[k] = 1; st.push([i, k], [k, j]); }
    }
    return pts.filter((_, n) => keep[n]);
  }
  const rnd = (p) => [Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5];
  // kompaktni zapis linija (Google polyline, preciznost ~10 m)
  function enc(pts) {
    let out = "", pl = 0, pn = 0;
    const e = (v) => { v = v < 0 ? ~(v << 1) : v << 1; let s = ""; while (v >= 0x20) { s += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } return s + String.fromCharCode(v + 63); };
    for (const [lo, la] of pts) { const a = Math.round(la * 1e4), o = Math.round(lo * 1e4); out += e(a - pl) + e(o - pn); pl = a; pn = o; }
    return out;
  }
  function dec(str) {
    const pts = []; let i = 0, la = 0, lo = 0;
    const d = () => { let r = 0, sh = 0, b; do { b = str.charCodeAt(i++) - 63; r |= (b & 0x1f) << sh; sh += 5; } while (b >= 0x20); return r & 1 ? ~(r >> 1) : r >> 1; };
    while (i < str.length) { la += d(); lo += d(); pts.push([lo / 1e4, la / 1e4]); }
    return pts;
  }
  // spaja delove iste ulice koji se nastavljaju jedan na drugi (manje podataka)
  function join(lines) {
    const k = (p) => p[0] + "," + p[1];
    let ls = lines.map((l) => l.slice()), changed = true;
    while (changed) {
      changed = false;
      for (let i = 0; i < ls.length; i++) for (let j = 0; j < ls.length; j++) {
        if (i === j || !ls[i] || !ls[j]) continue;
        const a = ls[i], b = ls[j]; let m = null;
        if (k(a[a.length - 1]) === k(b[0])) m = a.concat(b.slice(1));
        else if (k(a[a.length - 1]) === k(b[b.length - 1])) m = a.concat(b.slice(0, -1).reverse());
        else if (k(a[0]) === k(b[b.length - 1])) m = b.concat(a.slice(1));
        else if (k(a[0]) === k(b[0])) m = b.slice().reverse().concat(a.slice(1));
        if (m) { ls[i] = m; ls[j] = null; changed = true; }
      }
      ls = ls.filter(Boolean);
    }
    return ls;
  }
  const lenM = (c) => c.slice(1).reduce((s, q, i) => s + dist(c[i], q), 0);
  function pack(names, bbox, closed, around) {
    const r4 = (p) => [Math.round(p[0] * 1e4) / 1e4, Math.round(p[1] * 1e4) / 1e4];
    const ded = (a) => a.filter((p, i) => i === 0 || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]);
    const groups = {};
    for (const w of around) {
      const c = ded(w.c.map(r4));
      if (c.length < 2 || (lenM(c) <= 35 && w.r < 3)) continue;
      (groups[w.n + "|" + w.r] = groups[w.n + "|" + w.r] || []).push(c);
    }
    const out = [];
    for (const [key, ls] of Object.entries(groups)) { const i = key.lastIndexOf("|"); for (const c of join(ls)) out.push([key.slice(0, i), +key.slice(i + 1), enc(c)]); }
    return {
      v: 2, names, bbox: bbox.map((x) => Math.round(x * 1e4) / 1e4),
      closed: join(closed.map((c) => ded(c.map(r4))).filter((c) => c.length > 1)).map(enc),
      around: out,
    };
  }
  // v2 (kompaktno) → oblik za crtanje
  function unpack(g) {
    if (g.v !== 2) return g;
    return { ...g, closed: g.closed.map(dec), around: g.around.map(([n, r, c]) => ({ n, r, c: dec(c) })) };
  }
  const wayPts = (w) => (w.geometry || []).map((g) => [g.lon, g.lat]);

  // grupisanje delova ulice koji se dodiruju (≤ 250 m), bira grupu najbližu opštini
  function pickCluster(ways, near) {
    const groups = [];
    for (const w of ways) {
      const p = wayPts(w); if (!p.length) continue;
      const g = groups.find((gr) => gr.some((q) => dist(q[0], p[0]) < 250 || dist(q[q.length - 1], p[0]) < 250 || dist(q[0], p[p.length - 1]) < 250 || dist(q[q.length - 1], p[p.length - 1]) < 250));
      if (g) g.push(p); else groups.push([p]);
    }
    // spoji grupe koje su se naknadno dodirnule
    for (let i = 0; i < groups.length; i++) for (let j = groups.length - 1; j > i; j--) {
      if (groups[i].some((a) => groups[j].some((b) => dist(a[0], b[0]) < 250 || dist(a[a.length - 1], b[b.length - 1]) < 250 || dist(a[0], b[b.length - 1]) < 250 || dist(a[a.length - 1], b[0]) < 250))) { groups[i].push(...groups[j]); groups.splice(j, 1); }
    }
    if (!groups.length) return [];
    const len = (gr) => gr.reduce((s, p) => s + p.slice(1).reduce((a, q, i) => a + dist(p[i], q), 0), 0);
    const ctr = (gr) => { const all = gr.flat(); return [all.reduce((s, p) => s + p[0], 0) / all.length, all.reduce((s, p) => s + p[1], 0) / all.length]; };
    if (near) return groups.sort((a, b) => dist(ctr(a), near) - dist(ctr(b), near))[0];
    return groups.sort((a, b) => len(b) - len(a))[0];
  }

  async function overpass(q, fetchFn, ms = 25000) {
    let last;
    for (const ep of ENDPOINTS) {
      try {
        const ac = typeof AbortController !== "undefined" ? new AbortController() : null;
        const tm = ac && setTimeout(() => ac.abort(), ms);
        const r = await fetchFn(ep, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "data=" + encodeURIComponent(q), signal: ac && ac.signal });
        const t = await r.text(); clearTimeout(tm);
        if (r.ok && t[0] === "{") return JSON.parse(t);
        last = new Error("Overpass " + r.status);
      } catch (e) { last = e; }
    }
    throw last || new Error("Overpass nije dostupan");
  }

  // glavno: geometrija zatvorene ulice + okolne ulice
  async function build({ u, c, o }, fetchFn = (typeof fetch !== "undefined" ? fetch : null)) {
    const names = streetNames(u);
    if (!names.length) throw new Error("Ulica nije prepoznata");
    const bb = CITY_BBOX[c] || CITY_BBOX.bg; const B = bb.join(",");
    const esc = (s) => s.replace(/[\\"^$.*+?()[\]{}|]/g, "\\$&");
    const q1 = "[out:json][timeout:25];(" + names.map((n) => `way["highway"]["name"~"^${esc(toCyr(n))}$",i](${B});way["highway"]["name:sr-Latn"~"^${esc(n)}$",i](${B});`).join("") + ");out geom;";
    const r1 = await overpass(q1, fetchFn);
    const near = CENTER[o] ? [CENTER[o][1], CENTER[o][0]] : null;
    let closed = [];
    for (const n of names) {
      const own = r1.elements.filter((w) => [w.tags.name, w.tags["name:sr-Latn"]].some((x) => x && x.toLowerCase() === n.toLowerCase() || x && x.toLowerCase() === toCyr(n).toLowerCase()));
      closed.push(...pickCluster(own, near));
    }
    if (!closed.length) throw new Error("Ulica nije pronađena na mapi");
    let minX = 180, minY = 90, maxX = -180, maxY = -90;
    for (const p of closed.flat()) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
    const padY = 0.003, padX = 0.004; // ~300 m
    const box = [minY - padY, minX - padX, maxY + padY, maxX + padX];
    const big = dist([box[1], box[0]], [box[3], box[2]]) > 3500;
    const types = big ? "motorway|trunk|primary|secondary|tertiary|motorway_link|trunk_link|primary_link" : "motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|pedestrian|motorway_link|trunk_link|primary_link|secondary_link";
    const r2 = await overpass(`[out:json][timeout:25];way["highway"~"^(${types})$"](${box.join(",")});out geom;`, fetchFn);
    const RANK = { motorway: 5, trunk: 5, primary: 4, secondary: 3, tertiary: 2 };
    const isClosed = (w) => names.some((n) => [w.tags.name, w.tags["name:sr-Latn"]].some((x) => x && (x.toLowerCase() === n.toLowerCase() || x.toLowerCase() === toCyr(n).toLowerCase())));
    const around = r2.elements.filter((w) => !isClosed(w)).map((w) => ({ n: w.tags["name:sr-Latn"] || w.tags.name || "", r: RANK[(w.tags.highway || "").replace("_link", "")] || 1, c: simplify(wayPts(w)).map(rnd) })).filter((w) => w.c.length > 1);
    return pack(names, [box[1], box[0], box[3], box[2]], closed.map((p) => simplify(p)), around);
  }

  // ---------- mapa po tačnoj lokaciji radova ----------
  // m = { p: [lng, lat], z: ucrtana deonica, n: ulice, a: "od ugla sa", b: "do ugla sa" }
  const TYPES = "motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|pedestrian|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link";
  const plain = (t) => toCyr(String(t || "")).toLowerCase().replace(/^улица\s+|\s+улица$/g, "").trim();
  const wkey = (w) => plain(w.n);
  function areaOf(m) {
    const P = m.z && m.z.length ? m.z : [m.p];
    const x = P.map((q) => q[0]), y = P.map((q) => q[1]), one = !(m.z && m.z.length), px = one ? 0.016 : 0.0095, py = one ? 0.0115 : 0.006;
    return [Math.min(...x) - px, Math.min(...y) - py, Math.max(...x) + px, Math.max(...y) + py].map((v) => +v.toFixed(4));
  }
  // najkraći put između dve tačke: ide ulicom radova dok god može, ne preko krova zgrada
  function route(ways, A, B, own) {
    const id = new Map(), pts = [], adj = [];
    const node = (q) => { const k = q[0].toFixed(5) + "," + q[1].toFixed(5); if (!id.has(k)) { id.set(k, pts.length); pts.push(q); adj.push([]); } return id.get(k); };
    const segs = [];
    for (const w of ways) { if (w.r < 0) continue; const mine = own.length && own.includes(wkey(w)); for (let i = 1; i < w.c.length; i++) segs.push([w.c[i - 1], w.c[i], mine]); }
    const link = (a, b, f) => { const u = node(a), v = node(b), d = dist(a, b) * f; adj[u].push([v, d]); adj[v].push([u, d]); };
    for (const [a, b, mine] of segs) link(a, b, mine ? 1 : own.length ? 4 : 1);
    const snap = (q) => { // najbliža tačka na ulici, najviše 120 m daleko
      let best = null; const kx = Math.cos(q[1] * rad);
      for (const pass of [true, false]) {
        for (const s of segs) { if (pass && !s[2]) continue; const [a, b] = s, ax = (a[0] - q[0]) * kx, ay = a[1] - q[1], bx = (b[0] - q[0]) * kx, by = b[1] - q[1], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1e-12))), c = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], d = dist(q, c); if (d < (pass ? 120 : 80) && (!best || d < best.d)) best = { d, c, s }; }
        if (best) break;
      }
      if (best) { link(best.s[0], best.c, best.s[2] ? 1 : 4); link(best.c, best.s[1], best.s[2] ? 1 : 4); }
      return best && best.c;
    };
    const a = snap(A), b = snap(B); if (!a || !b) return null;
    if (segs.length) { const from = node(a), to = node(b), D = pts.map(() => Infinity), prev = [], done = []; D[from] = 0;
      for (;;) { let u = -1; for (let i = 0; i < D.length; i++) if (!done[i] && D[i] < Infinity && (u < 0 || D[i] < D[u])) u = i; if (u < 0 || u === to) break; done[u] = 1; for (const [v, d] of adj[u]) if (D[u] + d < D[v]) { D[v] = D[u] + d; prev[v] = u; } }
      if (D[to] < Infinity) { const out = []; for (let u = to; u != null; u = prev[u]) out.unshift(pts[u]); if (lenM(out) <= dist(a, b) * 2 + 250) return out; } }
    return null;
  }
  // ugao dve ulice: tačka na prvoj koja je najbliža drugoj
  const lev = (a, b) => { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = c; } return p[b.length]; };
  function corner(ways, own, cross, near) {
    const want = plain(cross); let hit = ways.filter((w) => wkey(w) === want);
    if (!hit.length && want.length > 8) hit = ways.filter((w) => w.n && Math.abs(wkey(w).length - want.length) < 3 && lev(wkey(w), want) < 3); // slovna greška u objavi
    const A = ways.filter((w) => own.includes(wkey(w))).flatMap((w) => w.c), B = hit.flatMap((w) => w.c); let best = null;
    for (const a of A) for (const b of B) { const d = dist(a, b); if (d < 140) { const sc = d * 8 + dist(a, near); if (!best || sc < best.sc) best = { sc, a }; } }
    return best && best.a;
  }
  function zoneFrom(ways, m) {
    const own = (m.n || []).map(plain);
    let line = null;
    if (m.z && m.z.length > 2) line = m.z;
    else if (m.z && m.z.length === 2) line = route(ways, m.z[0], m.z[1], own) || m.z;
    else if (m.a && m.b && own.length) { const a = corner(ways, own, m.a, m.p), b = corner(ways, own, m.b, m.p); if (a && b && dist(a, b) > 25) line = route(ways, a, b, own); }
    // okolina: pola kilometra oko radova je dovoljno
    const P = line || [m.p], x = P.map((q) => q[0]), y = P.map((q) => q[1]), ex = line ? 0.0095 : 0.0125, ey = line ? 0.006 : 0.0085, box = [Math.min(...x) - ex, Math.min(...y) - ey, Math.max(...x) + ex, Math.max(...y) + ey], full = areaOf(m);
    const bb = [Math.max(box[0], full[0]), Math.max(box[1], full[1]), Math.min(box[2], full[2]), Math.min(box[3], full[3])];
    const inB = (q) => q[0] >= bb[0] && q[0] <= bb[2] && q[1] >= bb[1] && q[1] <= bb[3];
    const groups = {};
    for (const w of ways) {
      if (w.r < 0) { const c = simplify(w.c, 60).filter((q) => Math.abs(q[0] - m.p[0]) < 0.06 && Math.abs(q[1] - m.p[1]) < 0.045); if (c.length > 1) (groups[w.n + "|-1"] = groups[w.n + "|-1"] || []).push(c); continue; } // reka ide celom širinom kadra
      const c = simplify(w.c); let run = [];
      const push = () => { if (run.length > 1) (groups[w.n + "|" + w.r] = groups[w.n + "|" + w.r] || []).push(run); run = []; };
      for (let i = 0; i < c.length; i++) { const near = inB(c[i]) || (i && inB(c[i - 1])) || (i < c.length - 1 && inB(c[i + 1])); if (near) run.push(c[i]); else push(); }
      push();
    }
    const around = []; for (const [k, ls] of Object.entries(groups)) { const i = k.lastIndexOf("|"); for (const c of join(ls)) around.push([k.slice(0, i), +k.slice(i + 1), enc5(c)]); }
    return { v: 3, bbox: bb, line: line ? enc5(line) : "", p: m.p, around };
  }
  // preciznost ~1 m, za mapu izbliza
  const enc5 = (c) => enc(c.map((q) => [q[0] * 10, q[1] * 10])), dec5 = (t) => dec(t).map((q) => [q[0] / 10, q[1] / 10]);
  const RANKS = { motorway: 5, trunk: 5, primary: 4, secondary: 3, tertiary: 2 };
  const toWays = (els) => els.map((w) => ({ n: w.tags["name:sr-Latn"] || w.tags.name || "", r: w.tags.waterway ? -1 : RANKS[(w.tags.highway || "").replace("_link", "")] || 1, c: wayPts(w) })).filter((w) => w.c.length > 1);
  async function zone(m, fetchFn = (typeof fetch !== "undefined" ? fetch : null)) {
    const [x0, y0, x1, y1] = areaOf(m), B = [y0, x0, y1, x1].join(",");
    const r = await overpass(`[out:json][timeout:20];(way["highway"~"^(${TYPES})$"](${B});way["waterway"="river"](${B}););out geom;`, fetchFn, 12000);
    const ways = toWays(r.elements); if (!ways.length) throw new Error("Nema ulica u okolini");
    return zoneFrom(ways, m);
  }
  // staro (cela ulica po imenu) i novo (deonica) svodi na isti oblik za crtanje
  function shape(g) {
    if (g.v === 3) return { bbox: g.bbox, lines: g.line ? [dec5(g.line)] : [], p: g.p, around: g.around.map(([n, r, c]) => ({ n, r, c: dec5(c) })) };
    const u = unpack(g); return { bbox: u.bbox, lines: u.closed, p: null, around: u.around, whole: true };
  }

  // ---------- crtanje ----------
  function render(el, g, { cyr = false, ends = [], label = "" } = {}) {
    const s0 = shape(g), W = Math.max(280, Math.min(680, Math.round(el.clientWidth || 640))), H = Math.round(W * (W < 520 ? 0.82 : 0.62));
    const all = s0.lines.length ? s0.lines.flat() : [s0.p], X = all.map((q) => q[0]), Y = all.map((q) => q[1]);
    const k = Math.cos(((Math.min(...Y) + Math.max(...Y)) / 2) * rad), M = 111320; // metri po stepenu
    const cx = (Math.min(...X) + Math.max(...X)) / 2, cy = (Math.min(...Y) + Math.max(...Y)) / 2;
    const wm = (Math.max(...X) - Math.min(...X)) * k * M, hm = (Math.max(...Y) - Math.min(...Y)) * M;
    const inR = (m) => s0.around.filter((w) => w.r > 0 && w.c.some((q) => Math.abs(q[0] - cx) * k * M < m && Math.abs(q[1] - cy) * M < m)).length;
    const base = (W < 520 ? 620 : 900) * (s0.lines.length || inR(330) > 7 ? 1 : 1.8); // van grada ima malo ulica, pa šire
    const mpp = Math.max(wm / (W * 0.62), hm / (H * 0.62), base / W); // metara po pikselu; najbliže ~600 m u kadru
    const P = (q) => [W / 2 + ((q[0] - cx) * k * M) / mpp, H / 2 - ((q[1] - cy) * M) / mpp];
    const path = (pts) => "M" + pts.map((q) => P(q).map((v) => v.toFixed(1)).join(",")).join("L"), esc = (t) => String(t).replace(/[&<>"]/g, "");
    const nm = (t) => (cyr ? toCyr(t) : t), far = mpp > 3.2;
    const WID = far ? { 5: 4, 4: 3.4, 3: 2.8, 2: 2, 1: 1 } : { 5: 8, 4: 7, 3: 6, 2: 5, 1: 3.4 }, COL = { 5: "#5a5c66", 4: "#50525b", 3: "#474952", 2: "#3f4149", 1: "#34363d" };
    let s = `<rect width="${W}" height="${H}" fill="#14151a"/>`;
    const water = s0.around.filter((w) => w.r < 0), roads = s0.around.filter((w) => w.r > 0).sort((a, b) => a.r - b.r);
    s += water.map((w) => `<path d="${path(w.c)}" fill="none" stroke="#1d3344" stroke-width="${Math.max(3, (/Дунав|Dunav/i.test(w.n) ? 620 : /Сава|Sava/i.test(w.n) ? 290 : 14) / mpp).toFixed(0)}" stroke-linejoin="round"/>`).join("");
    s += `<g fill="none" stroke-linecap="round" stroke-linejoin="round">` + roads.map((w) => `<path d="${path(w.c)}" stroke="${COL[w.r]}" stroke-width="${WID[w.r]}"/>`).join("") + `</g>`;
    // deonica: tamna ivica pa puna boja radova
    const L = s0.lines.map(path).join("");
    if (L) s += `<path d="${L}" fill="none" stroke="#14151a" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/><path class="zn" d="${L}" fill="none" stroke="#a79ce0" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`;
    // natpisi: prvo krajevi deonice, pa najduže ulice; bez preklapanja
    const took = [], hit = (b) => took.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]);
    const cw = 6.3, txt = (x, y, t, a, st) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}"${a ? ` transform="rotate(${a.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})"` : ""} text-anchor="middle" dy="4" ${st}>${esc(nm(t))}</text>`;
    let T = ""; took.push([W - 52, 0, W, 98]);
    const marks = [];
    if (s0.lines.length === 1 && !s0.whole) { const l = s0.lines[0]; marks.push(P(l[0]), P(l[l.length - 1])); }
    else if (!L) marks.push(P(s0.p));
    marks.forEach((q) => took.push([q[0] - 9, q[1] - 9, q[0] + 9, q[1] + 9]));
    marks.forEach((q, i) => { const t = marks.length === 1 ? "Mesto radova" : ends[i]; if (!t) return; const w = t.length * 6.9 + 10, o = marks[1 - i];
      const opts = [[0, -20], [0, 22], [w / 2 + 12, 0], [-w / 2 - 12, 0]].map(([dx, dy]) => [q[0] + dx, q[1] + dy]).filter(([x, y]) => x - w / 2 > 4 && x + w / 2 < W - 4 && y > 12 && y < H - 12);
      opts.sort((a, b) => (o ? Math.hypot(b[0] - o[0], b[1] - o[1]) - Math.hypot(a[0] - o[0], a[1] - o[1]) : 0));
      for (const [x, y] of opts) { const b = [x - w / 2, y - 9, x + w / 2, y + 9]; if (hit(b)) continue; took.push(b); T += txt(x, y, t, 0, 'class="en"'); break; } });
    for (const l of s0.lines) for (let i = 1; i < l.length; i++) { const a = P(l[i - 1]), b = P(l[i]), n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 14) || 1; for (let j = 0; j <= n; j++) { const x = a[0] + (b[0] - a[0]) * j / n, y = a[1] + (b[1] - a[1]) * j / n; took.push([x - 5, y - 5, x + 5, y + 5]); } }
    const best = {};
    for (const w of roads) { if (!w.n) continue; const c = w.c.map(P);
      for (let i = 1; i < c.length; i++) { let j = i; const a0 = Math.atan2(c[i][1] - c[i - 1][1], c[i][0] - c[i - 1][0]); while (j < c.length - 1 && Math.abs(Math.sin(Math.atan2(c[j + 1][1] - c[j][1], c[j + 1][0] - c[j][0]) - a0)) < 0.16) j++;
        let a = c[i - 1], b = c[j]; const cl = (v, m) => Math.max(8, Math.min(m - 8, v)); if (Math.max(a[0], b[0]) < 0 || Math.min(a[0], b[0]) > W || Math.max(a[1], b[1]) < 0 || Math.min(a[1], b[1]) > H) continue;
        a = [cl(a[0], W), cl(a[1], H)]; b = [cl(b[0], W), cl(b[1], H)]; const len = Math.hypot(b[0] - a[0], b[1] - a[1]), sc = len * (1 + w.r / 4); if (!best[w.n] || sc > best[w.n].sc) best[w.n] = { sc, a, b, len, r: w.r }; } }
    const skip = new Set([...ends, label].map(plain)); let cnt = 0;
    for (const [n, v] of Object.entries(best).sort((a, b) => b[1].sc - a[1].sc)) {
      const w = n.length * cw; if (cnt >= (W < 520 ? 9 : 16) || w > v.len * 1.15 || skip.has(plain(n))) continue;
      const x = (v.a[0] + v.b[0]) / 2, y = (v.a[1] + v.b[1]) / 2; let a = Math.atan2(v.b[1] - v.a[1], v.b[0] - v.a[0]) * 180 / Math.PI; if (a > 90) a -= 180; if (a < -90) a += 180;
      const ca = Math.cos(a * rad), sa = Math.sin(a * rad), bs = []; for (let d = -w / 2; d <= w / 2; d += 12) bs.push([x + ca * d - 8, y + sa * d - 8, x + ca * d + 8, y + sa * d + 8]);
      if (bs.some(hit)) continue; took.push(...bs); cnt++; T += txt(x, y, n, a, `class="${v.r > 2 ? "r2" : "r1"}"`);
    }
    s += marks.map((q) => `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="${L ? 5 : 8}" fill="${L ? "#14151a" : "#a79ce0"}" stroke="${L ? "#ecebe7" : "#14151a"}" stroke-width="2.4"/>`).join("") + `<g class="tx">${T}</g>`;
    // razmernik
    const m0 = [50, 100, 200, 500, 1000, 2000].filter((v) => v / mpp < W * 0.3).pop() || 50, mw = m0 / mpp;
    s += `<g class="sc"><path d="M12 ${H - 16}v5h${mw.toFixed(1)}v-5" fill="none" stroke="#a5a7ae" stroke-width="1.4"/><text x="${(12 + mw / 2).toFixed(1)}" y="${H - 17}" text-anchor="middle">${m0 >= 1000 ? m0 / 1000 + " km" : m0 + " m"}</text></g>`;
    const at = s0.p || [cx, cy], name = label || "Mesto radova";
    el.innerHTML = `<div class="smap" style="max-width:${W}px"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Mapa: ${esc(nm(name))}${ends.filter(Boolean).length === 2 ? ", od: " + esc(nm(ends[0])) + ", do: " + esc(nm(ends[1])) : ""}">${s}</svg><div class="smctl"><button type="button" data-z="1.6" aria-label="Uvećaj">+</button><button type="button" data-z="0.625" aria-label="Umanji">−</button></div></div><p class="smattr">${s0.whole ? "<span>Izvor ne navodi tačan deo ulice.</span>" : ""}<a href="https://www.google.com/maps/search/?api=1&query=${at[1].toFixed(5)}%2C${at[0].toFixed(5)}" target="_blank" rel="noopener">Otvori u <span data-lat>Google</span> mapama</a><span>Podloga: © <span data-lat>OpenStreetMap</span></span></p>`;
    zoomable(el.querySelector("svg"), W, H, el.querySelector(".smctl"));
  }

  // jedan prst i točkić pomeraju stranu, ne mapu. Mapa se uvećava dugmićima ili sa dva prsta, a pomera mišem ili kad je uvećana.
  function zoomable(svg, W, H, ctl) {
    let vb = [0, 0, W, H]; const set = () => { svg.setAttribute("viewBox", vb.map((v) => v.toFixed(1)).join(" ")); svg.classList.toggle("in", vb[2] < W - 1); };
    const clamp = () => { vb[0] = Math.min(W - vb[2], Math.max(0, vb[0])); vb[1] = Math.min(H - vb[3], Math.max(0, vb[1])); };
    const zoom = (f, cx = vb[0] + vb[2] / 2, cy = vb[1] + vb[3] / 2) => { const nw = Math.min(W, Math.max(W / 6, vb[2] / f)), nh = nw * H / W; vb = [cx - (cx - vb[0]) * nw / vb[2], cy - (cy - vb[1]) * nh / vb[3], nw, nh]; clamp(); set(); };
    const pt = (x, y) => { const r = svg.getBoundingClientRect(); return [vb[0] + (x - r.left) / r.width * vb[2], vb[1] + (y - r.top) / r.height * vb[3]]; };
    svg.addEventListener("wheel", (e) => { if (!e.ctrlKey) return; e.preventDefault(); zoom(e.deltaY < 0 ? 1.15 : 0.87, ...pt(e.clientX, e.clientY)); }, { passive: false });
    const ptrs = new Map(); let last = null, lastD = 0;
    svg.addEventListener("pointerdown", (e) => { ptrs.set(e.pointerId, e); last = e; if (e.pointerType === "mouse" || svg.classList.contains("in")) svg.setPointerCapture(e.pointerId); });
    svg.addEventListener("pointermove", (e) => {
      if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, e);
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (lastD) zoom(d / lastD, ...pt((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2)); lastD = d; return; }
      if (vb[2] >= W - 1) return;
      const r = svg.getBoundingClientRect(); vb[0] -= (e.clientX - last.clientX) / r.width * vb[2]; vb[1] -= (e.clientY - last.clientY) / r.height * vb[3]; clamp(); set(); last = e;
    });
    const up = (e) => { ptrs.delete(e.pointerId); lastD = 0; last = [...ptrs.values()][0] || null; };
    svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", up);
    ctl.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) zoom(+b.dataset.z); });
  }

  root.StreetMap = { zone, zoneFrom, toWays, areaOf, shape, streetNames, key, join, toCyr, build, render, simplify, pickCluster, enc, dec, unpack };
})(typeof window !== "undefined" ? window : globalThis);
