/* Mapa zatvorene ulice i okolnih ulica iz OpenStreetMap podataka (Overpass API).
   Crta se kao SVG, bez pločica mape. © OpenStreetMap saradnici, ODbL. */
(function (root) {
  "use strict";
  const CITY_BBOX = { bg: [44.68, 20.2, 44.95, 20.65], ns: [45.19, 19.72, 45.32, 19.95] }; // južno, zapadno, severno, istočno
  const CENTER = { "Novi Beograd": [44.815, 20.4], "Zemun": [44.85, 20.38], "Stari Grad": [44.82, 20.46], "Vračar": [44.8, 20.475], "Savski Venac": [44.795, 20.455], "Zvezdara": [44.8, 20.5], "Voždovac": [44.78, 20.48], "Palilula": [44.82, 20.49], "Čukarica": [44.78, 20.41], "Rakovica": [44.75, 20.44], "Novi Sad": [45.255, 19.845], "Beograd": [44.815, 20.46] };
  const ENDPOINTS = ["https://maps.mail.ru/osm/tools/overpass/api/interpreter", "https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];

  // latinica → ćirilica (nazivi ulica u OSM-u su na ćirilici)
  const DIG = [["DŽ", "Џ"], ["Dž", "Џ"], ["dž", "џ"], ["LJ", "Љ"], ["Lj", "Љ"], ["lj", "љ"], ["NJ", "Њ"], ["Nj", "Њ"], ["nj", "њ"]];
  const ONE = { A: "А", B: "Б", V: "В", G: "Г", D: "Д", Đ: "Ђ", E: "Е", Ž: "Ж", Z: "З", I: "И", J: "Ј", K: "К", L: "Л", M: "М", N: "Н", O: "О", P: "П", R: "Р", S: "С", T: "Т", Ć: "Ћ", U: "У", F: "Ф", H: "Х", C: "Ц", Č: "Ч", Š: "Ш" };
  for (const k of Object.keys(ONE)) ONE[k.toLowerCase()] = ONE[k].toLowerCase();
  const toCyr = (s) => { for (const [a, b] of DIG) s = s.split(a).join(b); return s.replace(/[A-Za-zĐđŽžĆćČčŠš]/g, (c) => ONE[c] || c); };

  // "Radovi u ulicama Surčinska i Vojvođanska" → ["Surčinska", "Vojvođanska"]
  // "Radovi u Hajduk Veljkovoj ulici" → ["Hajduk Veljkova"]
  function streetNames(u) {
    u = String(u).replace(/\s+[-–]\s+faza.*$/i, "").replace(/\s*\(.*$/, "");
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

  async function overpass(q, fetchFn) {
    let last;
    for (const ep of ENDPOINTS) {
      try {
        const ac = typeof AbortController !== "undefined" ? new AbortController() : null;
        const tm = ac && setTimeout(() => ac.abort(), 35000);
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

  // ---------- crtanje ----------
  function render(el, g, { cyr = false, label = "" } = {}) {
    g = unpack(g);
    const [x0, y0, x1, y1] = g.bbox; const k = Math.cos(((y0 + y1) / 2) * rad);
    const W = 1000, H = Math.max(420, Math.min(900, Math.round(W * (y1 - y0) / ((x1 - x0) * k))));
    const P = (p) => [((p[0] - x0) / (x1 - x0)) * W, ((y1 - p[1]) / (y1 - y0)) * H];
    const path = (pts) => "M" + pts.map((p) => P(p).map((v) => v.toFixed(1)).join(",")).join("L");
    const WID = { 5: 7, 4: 5.5, 3: 4.5, 2: 3.5, 1: 2.2 };
    const sorted = g.around.slice().sort((a, b) => a.r - b.r);
    let s = `<defs><filter id="smg" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter></defs>`;
    s += `<rect width="${W}" height="${H}" fill="#0b1124"/>`;
    s += `<g fill="none" stroke-linecap="round" stroke-linejoin="round">` + sorted.map((w) => `<path d="${path(w.c)}" stroke="${w.r >= 4 ? "#3b4566" : w.r >= 2 ? "#2d3553" : "#232a43"}" stroke-width="${WID[w.r]}"/>`).join("") + `</g>`;
    const cl = g.closed.map(path).join("");
    s += `<path d="${cl}" fill="none" stroke="#a78bfa" stroke-width="16" stroke-linecap="round" opacity=".55" filter="url(#smg)"/>`;
    s += `<path d="${cl}" fill="none" stroke="#c4b5fd" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`;
    s += `<path d="${cl}" fill="none" stroke="#1e1b4b" stroke-width="1.6" stroke-dasharray="8 10" stroke-linecap="round"/>`;
    // nazivi: najduži delovi svake imenovane ulice, bez preklapanja
    const best = {};
    for (const w of g.around) { if (!w.n || w.c.length < 2) continue; let L = 0, bi = 0, bl = 0; for (let i = 1; i < w.c.length; i++) { const d = dist(w.c[i - 1], w.c[i]); L += d; if (d > bl) { bl = d; bi = i; } } const sc = L * (w.r + 1); if (!best[w.n] || best[w.n].sc < sc) best[w.n] = { sc, a: w.c[bi - 1], b: w.c[bi], r: w.r, L: bl }; }
    const placed = []; const nm = (t) => cyr ? toCyr(t) : t;
    const labels = Object.entries(best).sort((a, b) => b[1].sc - a[1].sc).slice(0, 26).map(([n, v]) => {
      const A = P(v.a), Bp = P(v.b); const mx = (A[0] + Bp[0]) / 2, my = (A[1] + Bp[1]) / 2;
      if (placed.some(([px, py]) => Math.abs(px - mx) < 120 && Math.abs(py - my) < 26) || mx < 40 || mx > W - 40 || my < 16 || my > H - 10) return "";
      placed.push([mx, my]); let ang = Math.atan2(Bp[1] - A[1], Bp[0] - A[0]) * 180 / Math.PI; if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
      return `<text x="${mx.toFixed(1)}" y="${my.toFixed(1)}" transform="rotate(${ang.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)})" text-anchor="middle" dy="4" font-size="${v.r >= 3 ? 15 : 13}" fill="${v.r >= 3 ? "#cbd5e1" : "#94a3b8"}" stroke="#0b1124" stroke-width="4" paint-order="stroke" font-family="Geist,Arial,sans-serif">${nm(n).replace(/[&<>]/g, "")}</text>`;
    }).join("");
    const mid = g.closed.slice().sort((a, b) => b.length - a.length)[0]; const mp = P(mid[Math.floor(mid.length / 2)]);
    s += `<g>${labels}</g>`;
    s += `<g transform="translate(${Math.min(W - 10, Math.max(10, mp[0])).toFixed(1)},${Math.max(30, mp[1]).toFixed(1)})"><rect x="-6" y="-34" rx="9" width="${Math.round(label.length * 8.8 + 38)}" height="26" fill="#a78bfa"/><text x="8" y="-16" font-size="14" font-weight="700" fill="#1e1b4b" font-family="Geist,Arial,sans-serif">🚧 ${label.replace(/[&<>]/g, "")}</text></g>`;
    el.innerHTML = `<div class="smap"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Mapa: ${label.replace(/"/g, "")} i okolne ulice">${s}</svg><div class="smctl"><button type="button" data-z="1.4" aria-label="Uvećaj">+</button><button type="button" data-z="0.7" aria-label="Umanji">−</button><button type="button" data-z="0" aria-label="Vrati prikaz">⟲</button></div><div class="smattr">© OpenStreetMap saradnici</div></div>`;
    zoomable(el.querySelector("svg"), W, H, el.querySelector(".smctl"));
  }

  // zumiranje točkićem, prstima i dugmićima; pomeranje prevlačenjem
  function zoomable(svg, W, H, ctl) {
    let vb = [0, 0, W, H]; const set = () => svg.setAttribute("viewBox", vb.map((v) => v.toFixed(1)).join(" "));
    const zoom = (f, cx = vb[0] + vb[2] / 2, cy = vb[1] + vb[3] / 2) => { const nw = Math.min(W, Math.max(W / 8, vb[2] / f)), nh = nw * H / W; vb = [cx - (cx - vb[0]) * nw / vb[2], cy - (cy - vb[1]) * nh / vb[3], nw, nh]; clamp(); set(); };
    const clamp = () => { vb[0] = Math.min(W - vb[2], Math.max(0, vb[0])); vb[1] = Math.min(H - vb[3], Math.max(0, vb[1])); };
    const pt = (e) => { const r = svg.getBoundingClientRect(); return [vb[0] + (e.clientX - r.left) / r.width * vb[2], vb[1] + (e.clientY - r.top) / r.height * vb[3]]; };
    svg.addEventListener("wheel", (e) => { e.preventDefault(); const [x, y] = pt(e); zoom(e.deltaY < 0 ? 1.25 : 0.8, x, y); }, { passive: false });
    const ptrs = new Map(); let last = null, lastD = 0;
    svg.addEventListener("pointerdown", (e) => { svg.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, e); last = e; });
    svg.addEventListener("pointermove", (e) => {
      if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, e);
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (lastD) { const r = svg.getBoundingClientRect(); zoom(d / lastD, vb[0] + ((a.clientX + b.clientX) / 2 - r.left) / r.width * vb[2], vb[1] + ((a.clientY + b.clientY) / 2 - r.top) / r.height * vb[3]); } lastD = d; return; }
      const r = svg.getBoundingClientRect(); vb[0] -= (e.clientX - last.clientX) / r.width * vb[2]; vb[1] -= (e.clientY - last.clientY) / r.height * vb[3]; clamp(); set(); last = e;
    });
    const up = (e) => { ptrs.delete(e.pointerId); lastD = 0; last = [...ptrs.values()][0] || null; };
    svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", up);
    ctl.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; const z = +b.dataset.z; if (!z) { vb = [0, 0, W, H]; set(); } else zoom(z); });
  }

  root.StreetMap = { streetNames, key, join, toCyr, build, render, simplify, pickCluster, enc, dec, unpack };
})(typeof window !== "undefined" ? window : globalThis);
