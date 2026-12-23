/* Slika nedelje za Instagram priču ili Viber (1080×1920): crta se u pregledaču, ništa se ne šalje na server. */
(function (root) {
  "use strict";
  const W = 1080, H = 1920, C = { bg: "#0c0d10", ink: "#ecebe7", mut: "#a3a3a6", line: "rgba(255,255,255,.12)", e: "#e8b931", w: "#4fa3d1", h: "#d9725e", none: "#1a1c21" };
  const CITY = { bg: "Beograd", ns: "Novi Sad i okolina", rs: "Ostala Srbija" };
  let ctx0, cur = {}, last = null;
  const dm = (iso) => `${+iso.slice(8, 10)}. ${+iso.slice(5, 7)}.`;
  const F = (w, s) => `${w} ${s}px Geist, system-ui, sans-serif`, D = (s) => `400 ${s}px Anton, Impact, sans-serif`;

  function fit(x, t, max, size, font) { do { x.font = font(size); if (x.measureText(t).width <= max) break; size -= 4; } while (size > 40); return size; }
  function wrap(x, t, max, n) {
    const out = []; let l = "";
    for (const w of t.split(" ")) { const k = l ? l + " " + w : w; if (x.measureText(k).width <= max) l = k; else { out.push(l); l = w; if (out.length === n) break; } }
    if (out.length < n) out.push(l); else { let s = out[n - 1]; while (s && x.measureText(s + "…").width > max) s = s.replace(/[\s,]*\S*$/, ""); out[n - 1] = s + "…"; }
    return out;
  }
  function drop(x, X, Y, s) { // znak sajta
    x.save(); x.translate(X, Y); x.scale(s, s);
    x.fillStyle = "#4fa3d1"; x.fill(new Path2D("M20 2.5C20 2.5 7.5 16.2 7.5 25a12.5 12.5 0 0 0 25 0C32.5 16.2 20 2.5 20 2.5z"));
    x.fillStyle = "#060d24"; x.fill(new Path2D("M22.2 13.4 15.2 25.6h5l-1.3 9 7.1-12.4h-5z")); x.restore();
  }
  // mapa: za opštinu njen oblik preko cele širine, sa susedima; za ceo grad sve opštine, jače obojene gde je bilo više isključenja
  function map(x, o, by, X, Y, w, h) {
    const B = root.BGO; if (!B || (o && !B[o])) return false;
    x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip();
    const s = o ? Math.min(300 / Math.sqrt(B[o].a), 7) : h / 446, c = o ? B[o].c : [168, 220], max = Math.max(1, ...Object.values(by));
    x.translate(X + w / 2, Y + h / 2); x.scale(s, s); x.translate(-c[0], -c[1]); x.lineJoin = "round"; x.lineWidth = 3 / s;
    if (o) { // izbliza: susedi kao jedna celina, reke, pa opština
      x.fillStyle = x.strokeStyle = C.none;
      for (const z of Object.values(B)) { const p = new Path2D(z.d); x.fill(p); x.lineWidth = 14 / s; x.stroke(p); }
      x.strokeStyle = "#2b5670"; x.lineCap = "round"; for (const [k, r] of Object.entries(root.BGR || {})) { x.lineWidth = (k === "dunav" ? 26 : 18) / s * Math.min(1, s / 3); x.stroke(new Path2D(r)); }
      const p = new Path2D(B[o].d); x.fillStyle = x.strokeStyle = C.e; x.lineWidth = 8 / s; x.fill(p); x.stroke(p); x.restore(); return true;
    }
    for (const [n, z] of Object.entries(B)) {
      const p = new Path2D(z.d); x.fillStyle = C.none; x.fill(p);
      const a = by[n] ? .2 + .8 * by[n] / max : 0;
      if (a) { x.globalAlpha = a; x.fillStyle = C.e; x.fill(p); x.globalAlpha = 1; }
      x.strokeStyle = C.bg; x.stroke(p);
    }
    x.restore(); return true;
  }
  const MON = ["januar", "februar", "mart", "april", "maj", "jun", "jul", "avgust", "septembar", "oktobar", "novembar", "decembar"];
  const span = (a, b) => a.slice(0, 7) === b.slice(0, 7) ? (a === b ? "" : `${+a.slice(8)}–`) + `${+b.slice(8)}. ${MON[+b.slice(5, 7) - 1]}` : `${dm(a)} – ${dm(b)}`;
  function draw(cv, d, a) {
    const x = cv.getContext("2d"), L = 84, R = W - 84, o = d.o, name = (o ? a.placeName(o) : CITY[d.c]).toUpperCase(), pl = a.pl, line = (y) => { x.fillStyle = C.line; x.fillRect(L, y, R - L, 2); };
    cv.width = W; cv.height = H; x.fillStyle = C.bg; x.fillRect(0, 0, W, H); x.textBaseline = "alphabetic"; x.textAlign = "left";
    // Instagram preko priče crta svoje dugmiće u gornjih 250 i donjih 300 tačaka, zato je sve između
    drop(x, L - 14, 258, 1.7); x.fillStyle = C.ink; x.font = D(40); x.fillText("BEZ STRUJE I VODE", L + 62, 312);
    x.textAlign = "right"; x.fillStyle = C.mut; x.font = F(500, 34); x.fillText(span(d.from, d.to), R, 310); x.textAlign = "left";
    if (!(o && map(x, o, d.by, 0, 356, W, 416))) {
      // ceo grad ili okrug: gde ih je bilo najviše, i mapa ako je imamo
      const top = Object.entries(d.by).sort((p, q) => q[1] - p[1] || p[0].localeCompare(q[0], "sr")).slice(0, 5), has = d.c === "bg" && !o && map(x, null, d.by, R - 350, 352, 350, 446), E = has ? R - 420 : R;
      if (top.length && !o) {
        x.fillStyle = C.mut; x.font = F(500, 32); x.fillText("Najviše isključenja i kvarova", L, 400);
        top.forEach(([n, k], i) => { const y = 474 + i * 74; x.fillStyle = C.ink; x.textAlign = "left"; x.font = F(500, 40); x.fillText(a.placeName(n), L, y); x.textAlign = "right"; x.fillText(String(k), E, y); x.fillStyle = C.line; if (i) x.fillRect(L, y - 54, E - L, 2); }); x.textAlign = "left";
      }
    }
    x.fillStyle = C.ink; const sz = fit(x, name, R - L, 158, D); x.font = D(sz); x.fillText(name, L - 4, 968);
    // brojevi za nedelju
    const heat = d.faults.h + d.planned.h, rows = [["e", d.planned.e, pl(d.planned.e, "planirano isključenje struje", "planirana isključenja struje", "planiranih isključenja struje")], ["w", d.faults.w + d.planned.w, pl(d.faults.w + d.planned.w, "put nestala voda", "puta nestala voda", "puta nestala voda")], ["h", heat, pl(heat, "prekid grejanja", "prekida grejanja", "prekida grejanja")]];
    let y = 1020;
    for (const [k, n, t] of rows) { line(y); x.fillStyle = C[k]; x.font = D(88); x.fillText(String(n), L, y + 98); x.fillStyle = C.ink; x.font = F(500, 42); x.fillText(t.replace(/^\d+ /, ""), L + 190, y + 80); y += 124; }
    line(y);
    const n = (d.next || [])[0];
    if (n) {
      x.fillStyle = C.mut; x.font = F(500, 32); x.fillText("Sledeće isključenje", L, y + 58);
      x.fillStyle = C[n.k]; x.font = F(600, 40); x.fillText(n.when, L, y + 112);
      x.fillStyle = C.ink; x.font = F(400, 34); x.fillText(wrap(x, n.u, R - L, 1)[0], L, y + 162);
    } else if (o) { x.fillStyle = C.mut; x.font = F(500, 36); x.fillText("U naredna 4 dana nema najavljenih isključenja.", L, y + 66); }
    x.fillStyle = C.ink; x.font = F(600, 38); x.fillText("Proveri svoju ulicu: bezstrujeivode.rs", L, o ? 1624 : y + 78);
  }
  function upcoming(a, c, o) {
    if (!o) return [];
    const G = { e: "bez struje", w: "bez vode", h: "bez grejanja" }, WD = ["nedelja", "ponedeljak", "utorak", "sreda", "četvrtak", "petak", "subota"];
    return a.D.filter((x) => x.c === c && x.o === o && x.k !== "r" && x.s !== "k" && x.date > a.today).sort((p, q) => p.date.localeCompare(q.date) || p.t.localeCompare(q.t)).slice(0, 1).map((x) => {
      const g = root.Addr.parse(x.u), names = g ? [...new Set(g.flatMap((z) => z.streets.map((s) => s.name)))].join(", ") : x.u;
      const w = WD[new Date(x.date + "T12:00:00").getDay()];
      return { k: x.k, when: `${w[0].toUpperCase() + w.slice(1)} ${dm(x.date)} ${x.t}, ${G[x.k]}`, u: names };
    });
  }
  async function data(c, o) {
    const r = await fetch(`/api/week?c=${c}${o ? "&o=" + encodeURIComponent(o) : ""}`);
    if (!r.ok || !/json/.test(r.headers.get("content-type") || "")) throw new Error("nema podataka");
    return r.json();
  }
  async function show(c, o) {
    const dlg = document.getElementById("weekdlg"), cv = dlg.querySelector("canvas"), a = ctx0;
    const d = await data(c, o); d.next = upcoming(a, c, o);
    try { await Promise.all([document.fonts.load("400 60px Anton"), document.fonts.load("500 40px Geist"), document.fonts.load("600 40px Geist"), document.fonts.load("400 40px Geist")]); } catch (e) { /* sistemski font */ }
    draw(cv, d, a); cur = { c, o };
    cv.setAttribute("aria-label", `${o ? a.placeName(o) : CITY[c]}, ${dm(d.from)} do ${dm(d.to)}: struja ${d.planned.e}, voda ${d.faults.w + d.planned.w}, grejanje ${d.faults.h + d.planned.h}`);
    last = new Promise((ok) => cv.toBlob(ok, "image/png"));
    const f = new File([new Blob()], "x.png", { type: "image/png" });
    dlg.querySelector("#wkshare").hidden = !(navigator.canShare && navigator.canShare({ files: [f] }));
  }
  const fname = () => root.Addr.nrm(`${cur.o || CITY[cur.c]} ${ctx0.today}`).replace(/[^a-z0-9]+/g, "-") + ".png";
  async function open(a) {
    ctx0 = a; let dlg = document.getElementById("weekdlg"); const P = root.Addr.PLACES, e = a.esc;
    if (!dlg) {
      dlg = document.createElement("dialog"); dlg.id = "weekdlg"; dlg.setAttribute("aria-labelledby", "wkt");
      dlg.innerHTML = `<div class="wkh"><h2 id="wkt">Slika nedelje</h2><button type="button" class="cp" id="wkx">Zatvori</button></div>
        <label class="sr" for="wks">Opština ili mesto</label><select id="wks"></select>
        <canvas width="1080" height="1920" role="img"></canvas>
        <div class="wkb"><button type="button" class="btn" id="wkshare" hidden>Podeli sliku</button><button type="button" class="cp" id="wksave">Sačuvaj sliku</button></div>`;
      document.body.appendChild(dlg);
      dlg.querySelector("#wkx").onclick = () => dlg.close();
      dlg.addEventListener("click", (ev) => { if (ev.target === dlg) dlg.close(); });
      dlg.querySelector("#wks").onchange = (ev) => { const [c, o] = ev.target.value.split("|"); show(c, o || null).catch(() => ctx0.toast("Podaci trenutno nisu dostupni")); };
      dlg.querySelector("#wksave").onclick = async () => { const u = URL.createObjectURL(await last), l = document.createElement("a"); l.href = u; l.download = fname(); l.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); ctx0.track("slika-nedelje"); };
      dlg.querySelector("#wkshare").onclick = async () => { try { await navigator.share({ files: [new File([await last], fname(), { type: "image/png" })] }); ctx0.track("slika-nedelje"); } catch (er) { if (er.name !== "AbortError") ctx0.toast("Deljenje nije uspelo. Sačuvaj sliku pa je pošalji."); } };
    }
    const rs = [...new Set(a.D.filter((x) => x.c === "rs").map((x) => x.o))].filter((o) => P.rs.includes(o)).sort((p, q) => p.localeCompare(q, "sr"));
    const val = a.city + "|" + (a.o || ""), opt = (c, o, t) => `<option value="${c}|${e(o)}"${c + "|" + o === val ? " selected" : ""}>${e(t)}</option>`;
    dlg.querySelector("#wks").innerHTML = opt("bg", "", "Ceo Beograd") + P.bg.map((o) => opt("bg", o, a.placeName(o))).join("") + opt("ns", "", "Novi Sad i okolina") + rs.map((o) => opt("rs", o, o)).join("") + opt("rs", "", "Ostala Srbija");
    const [c, o] = dlg.querySelector("#wks").value.split("|");
    await show(c, o || null); if (!dlg.open) dlg.showModal();
  }
  root.Slika = { open, draw };
})(window);
