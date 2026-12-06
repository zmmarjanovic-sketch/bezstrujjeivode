/* Mali QR generator (bajt režim, nivo ispravke M, verzije 1–10) bez spoljnih servisa.
   QR.svg("https://…", {size}) → <svg> sa crnim modulima na beloj podlozi. */
(function (root) {
  "use strict";
  // [EC kodnih reči po bloku, blokovi grupe 1, podaci po bloku grupe 1, blokovi grupe 2, podaci po bloku grupe 2]
  const M = [null, [10, 1, 16, 0, 0], [16, 1, 28, 0, 0], [26, 1, 44, 0, 0], [18, 2, 32, 0, 0], [24, 2, 43, 0, 0],
    [16, 4, 27, 0, 0], [18, 4, 31, 0, 0], [22, 2, 38, 2, 39], [22, 3, 36, 2, 37], [26, 4, 43, 1, 44]];
  const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

  // GF(256) za Reed-Solomon
  const EXP = new Array(512), LOG = new Array(256);
  for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
  function rsGen(n) { let g = [1]; for (let i = 0; i < n; i++) { const ng = new Array(g.length + 1).fill(0); for (let j = 0; j < g.length; j++) { ng[j] ^= g[j]; ng[j + 1] ^= mul(g[j], EXP[i]); } g = ng; } return g; }
  function rsRem(data, n) { const g = rsGen(n), r = data.concat(new Array(n).fill(0)); for (let i = 0; i < data.length; i++) { const c = r[i]; if (c) for (let j = 0; j < g.length; j++) r[i + j] ^= mul(g[j], c); } return r.slice(data.length); }

  function utf8(s) { return Array.from(new TextEncoder().encode(s)); }

  function encode(text) {
    const bytes = utf8(text);
    let v = 1;
    for (; v <= 10; v++) { const t = M[v], cap = t[1] * t[2] + t[3] * t[4]; if (4 + (v < 10 ? 8 : 16) + bytes.length * 8 <= cap * 8) break; }
    if (v > 10) throw new Error("Tekst je predugačak za QR");
    const t = M[v], cap = t[1] * t[2] + t[3] * t[4];
    // bitovi: režim 0100, dužina, podaci, završetak, dopuna
    const bits = [];
    const put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach((b) => put(b, 8));
    put(0, Math.min(4, cap * 8 - bits.length)); while (bits.length % 8) bits.push(0);
    const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));
    for (let p = 0; data.length < cap; p++) data.push(p % 2 ? 0x11 : 0xec);
    // blokovi i ispravka grešaka, pa preplitanje
    const blocks = [], ecs = []; let k = 0;
    for (const [nb, nd] of [[t[1], t[2]], [t[3], t[4]]]) for (let b = 0; b < nb; b++) { const d = data.slice(k, k + nd); k += nd; blocks.push(d); ecs.push(rsRem(d, t[0])); }
    const out = [];
    const maxD = Math.max(...blocks.map((b) => b.length));
    for (let i = 0; i < maxD; i++) for (const b of blocks) if (i < b.length) out.push(b[i]);
    for (let i = 0; i < t[0]; i++) for (const e of ecs) out.push(e[i]);
    return { v, cw: out };
  }

  function build(text) {
    const { v, cw } = encode(text);
    const n = 17 + 4 * v;
    const m = Array.from({ length: n }, () => new Array(n).fill(null)); // null = slobodno
    const fn = Array.from({ length: n }, () => new Array(n).fill(false));
    const set = (r, c, val) => { m[r][c] = val; fn[r][c] = true; };
    const finder = (r, c) => { for (let i = -1; i <= 7; i++) for (let j = -1; j <= 7; j++) { const rr = r + i, cc = c + j; if (rr < 0 || cc < 0 || rr >= n || cc >= n) continue; const on = i >= 0 && i <= 6 && j >= 0 && j <= 6 && (i === 0 || i === 6 || j === 0 || j === 6 || (i >= 2 && i <= 4 && j >= 2 && j <= 4)); set(rr, cc, on); } };
    finder(0, 0); finder(0, n - 7); finder(n - 7, 0);
    for (let i = 8; i < n - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    const al = ALIGN[v];
    const L = al.length - 1;
    for (let ai = 0; ai <= L; ai++) for (let aj = 0; aj <= L; aj++) { if ((ai === 0 && aj === 0) || (ai === 0 && aj === L) || (ai === L && aj === 0)) continue; const r = al[ai], c = al[aj]; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) set(r + i, c + j, Math.max(Math.abs(i), Math.abs(j)) !== 1); }
    // rezervisano za format i verziju
    for (let i = 0; i < 9; i++) { if (!fn[8][i]) set(8, i, false); if (!fn[i][8]) set(i, 8, false); }
    for (let i = 0; i < 8; i++) { set(8, n - 1 - i, false); set(n - 1 - i, 8, false); }
    set(n - 8, 8, true); // tamni modul
    if (v >= 7) for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { set(i, n - 11 + j, false); set(n - 11 + j, i, false); }
    // podaci u cik-cak redosledu
    const bits = []; cw.forEach((b) => { for (let i = 7; i >= 0; i--) bits.push((b >>> i) & 1); });
    let bi = 0;
    for (let right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) {
        const c = right - j, up = ((right + 1) & 2) === 0, r = up ? n - 1 - vert : vert;
        if (!fn[r][c]) { m[r][c] = bi < bits.length ? bits[bi] === 1 : false; bi++; }
      }
    }
    const MASKS = [(r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
      (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
      (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0];
    function withMask(k) {
      const g = m.map((row, r) => row.map((x, c) => (fn[r][c] ? x : x !== MASKS[k](r, c))));
      // format: nivo M = 00
      let d = (0 << 3) | k, rem = d; for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      const f = ((d << 10) | rem) ^ 0x5412;
      const b = (i) => ((f >>> i) & 1) === 1;
      // (raspored kao u specifikaciji: prvi primerak oko gornjeg levog oka, drugi podeljen uz ostala dva)
      for (let i = 0; i <= 5; i++) g[i][8] = b(i);
      g[7][8] = b(6); g[8][8] = b(7); g[8][7] = b(8);
      for (let i = 9; i < 15; i++) g[8][14 - i] = b(i);
      for (let i = 0; i < 8; i++) g[8][n - 1 - i] = b(i);
      for (let i = 8; i < 15; i++) g[n - 15 + i][8] = b(i);
      g[n - 8][8] = true;
      if (v >= 7) {
        let rv = v; for (let i = 0; i < 12; i++) rv = (rv << 1) ^ ((rv >>> 11) * 0x1f25);
        const vb = (v << 12) | rv;
        for (let i = 0; i < 18; i++) { const bit = ((vb >>> i) & 1) === 1, a = n - 11 + (i % 3), bb = Math.floor(i / 3); g[a][bb] = bit; g[bb][a] = bit; }
      }
      return g;
    }
    function penalty(g) {
      let p = 0;
      for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) {
        let run = 1;
        for (let j = 1; j < n; j++) { const a = pass ? g[j][i] : g[i][j], b = pass ? g[j - 1][i] : g[i][j - 1]; if (a === b) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; }
        const line = Array.from({ length: n }, (_, j) => (pass ? g[j][i] : g[i][j]) ? 1 : 0).join("");
        p += 40 * ((line.match(/(?=10111010000)/g) || []).length + (line.match(/(?=00001011101)/g) || []).length);
      }
      for (let i = 0; i < n - 1; i++) for (let j = 0; j < n - 1; j++) { const a = g[i][j]; if (a === g[i + 1][j] && a === g[i][j + 1] && a === g[i + 1][j + 1]) p += 3; }
      let dark = 0; g.forEach((row) => row.forEach((x) => x && dark++));
      p += Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
      return p;
    }
    let best = null, bp = Infinity;
    for (let k = 0; k < 8; k++) { const g = withMask(k), p = penalty(g); if (p < bp) { bp = p; best = g; } }
    return best;
  }

  function svg(text, { size = 160 } = {}) {
    const g = build(text), n = g.length, q = 4, N = n + 2 * q;
    let d = "";
    g.forEach((row, r) => row.forEach((x, c) => { if (x) d += `M${c + q} ${r + q}h1v1h-1z`; }));
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${N} ${N}" width="${size}" height="${size}" shape-rendering="crispEdges"><rect width="${N}" height="${N}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  }

  const api = { build, svg };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.QR = api;
})(typeof window !== "undefined" ? window : globalThis);
