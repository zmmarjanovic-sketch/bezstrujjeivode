// Pokreće ga Netlify pri svakom objavljivanju (netlify.toml → [build] command).
// 1) upisuje pravu adresu sajta (Netlify postavlja $URL)
// 2) pravi posebnu stranicu za svaku beogradsku opštinu i veće mesto (/beograd/zemun/, /nis/ …)
//    da bi ljudi našli sajt kad guglaju „nestanak struje Zemun“
// 3) pravi sitemap.xml i robots.txt
// 4) u svaku stranicu upisuje trenutni spisak (danas i naredna 3 dana) i JSON-LD (WebSite + ItemList),
//    da pretraživači vide isključenja i bez JavaScript-a (podaci sa /api/data; zakazana funkcija
//    jednom dnevno pokreće novu objavu preko BUILD_HOOK_URL, pa spisak ostaje svež)
// 5) ako je postavljen GOATCOUNTER, dodaje brojanje poseta (bez kolačića)
// 6) upisuje šablon za strane ulica (lib/stranice.gen.mjs), koje pravi funkcija ulica.mjs
// Lokalno: node scripts/build-pages.mjs        (napravi stranice)
//          node scripts/build-pages.mjs --clean (obriše ih)
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import "../public/sr.js";
const SR = globalThis.SR;

const PUB = new URL("../public/", import.meta.url);
const SITE = (process.env.URL || "").replace(/\/$/, "");
const GC = (process.env.GOATCOUNTER || "").trim();

// [naziv kao u podacima, "u/na …" (lokativ), putanja]
const BG = [
  ["Barajevo", "u Barajevu"], ["Voždovac", "na Voždovcu"], ["Vračar", "na Vračaru"], ["Grocka", "u Grockoj"],
  ["Zvezdara", "na Zvezdari"], ["Zemun", "u Zemunu"], ["Lazarevac", "u Lazarevcu"], ["Mladenovac", "u Mladenovcu"],
  ["Novi Beograd", "na Novom Beogradu"], ["Obrenovac", "u Obrenovcu"], ["Palilula", "na Paliluli"], ["Rakovica", "u Rakovici"],
  ["Savski Venac", "na Savskom vencu"], ["Sopot", "u Sopotu"], ["Stari Grad", "na Starom gradu"], ["Surčin", "u Surčinu"], ["Čukarica", "na Čukarici"],
];
const RS = [
  ["Niš", "u Nišu"], ["Kragujevac", "u Kragujevcu"], ["Subotica", "u Subotici"], ["Zrenjanin", "u Zrenjaninu"], ["Kraljevo", "u Kraljevu"],
  ["Čačak", "u Čačku"], ["Šabac", "u Šapcu"], ["Smederevo", "u Smederevu"], ["Požarevac", "u Požarevcu"], ["Leskovac", "u Leskovcu"],
  ["Valjevo", "u Valjevu"], ["Kruševac", "u Kruševcu"], ["Vranje", "u Vranju"], ["Novi Pazar", "u Novom Pazaru"], ["Pančevo", "u Pančevu"],
  ["Sombor", "u Somboru"], ["Jagodina", "u Jagodini"], ["Loznica", "u Loznici"], ["Užice", "u Užicu"], ["Sremska Mitrovica", "u Sremskoj Mitrovici"],
  ["Vršac", "u Vršcu"], ["Kikinda", "u Kikindi"], ["Pirot", "u Pirotu"], ["Zaječar", "u Zaječaru"], ["Paraćin", "u Paraćinu"],
  ["Prokuplje", "u Prokuplju"], ["Gornji Milanovac", "u Gornjem Milanovcu"], ["Ćuprija", "u Ćupriji"], ["Smederevska Palanka", "u Smederevskoj Palanci"],
];
const slug = (s) => s.toLowerCase().replace(/đ/g, "dj").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const PAGES = [
  { path: "beograd/", c: "bg", name: "Beograd", loc: "u Beogradu", kind: "grad" },
  ...BG.map(([o, loc]) => ({ path: "beograd/" + slug(o) + "/", c: "bg", o, name: o, loc, kind: "opština" })),
  { path: "novi-sad/", c: "ns", name: "Novi Sad", loc: "u Novom Sadu", kind: "grad" },
  ...RS.map(([o, loc]) => ({ path: slug(o) + "/", c: "rs", o, name: o, loc, kind: "mesto" })),
];
const TOP = [...new Set(PAGES.map((p) => p.path.split("/")[0]))];

if (process.argv.includes("--clean")) {
  for (const d of TOP) rmSync(new URL(d + "/", PUB), { recursive: true, force: true });
  for (const f of ["sitemap.xml", "robots.txt"]) rmSync(new URL(f, PUB), { force: true });
  console.log("Obrisane stranice mesta");
  process.exit(0);
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const gcTag = GC ? `<script data-goatcounter="https://${GC}.goatcounter.com/count" async src="//gc.zgo.at/count.js"></script>\n</head>` : "</head>";
const link = (p, txt) => `<a href="/${p.path}">${esc(txt)}</a>`;
const placesNav = `<details class="places"><summary>Isključenja po mestima</summary>
<div><b>Beograd</b> ${[link(PAGES[0], "ceo grad"), ...PAGES.filter((p) => p.c === "bg" && p.o).map((p) => link(p, p.name))].join(" ")}</div>
<div><b>Vojvodina i ostala Srbija</b> ${PAGES.filter((p) => p.c !== "bg").map((p) => link(p, p.name)).join(" ")}</div>
</details>`;

// ---------- podaci za spisak u HTML-u ----------
const belgradeDay = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Belgrade", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const TODAY = belgradeDay();
const DAYS = [0, 1, 2, 3].map((n) => SR.plus(TODAY, n));
async function loadData() {
  const url = process.env.DATA_URL || (SITE ? SITE + "/api/data" : "");
  if (url) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(15000), headers: { "user-agent": "BezStrujeIVode-build/1.0" } }); if (r.ok) { const d = await r.json(); if (d?.items?.length) { SR.setDown(d.down); return d.items; } } }
    catch (e) { console.log("Spisak za stranice: /api/data nije dostupan (" + e.message + ")"); }
  }
  return [];
}
const ITEMS = (await loadData()).filter((x) => x.date && (x.to || x.date) >= TODAY);
const KN = { e: "Struja", w: "Voda", h: "Grejanje", g: "Gas", r: "Radovi" };
const onDay = (x, d) => (x.to ? x.date <= d && d <= x.to : x.date === d);
const ddmm = (iso) => `${+iso.slice(8, 10)}. ${+iso.slice(5, 7)}.`;
const WD = ["nedelja", "ponedeljak", "utorak", "sreda", "četvrtak", "petak", "subota"];
const dayHead = (d, i) => (i === 0 ? "Danas" : i === 1 ? "Sutra" : WD[new Date(d + "T12:00:00Z").getUTCDay()].replace(/^./, (c) => c.toUpperCase())) + ", " + ddmm(d);
const short = (s, n) => (String(s).length > n ? String(s).slice(0, n).replace(/[,\s]+\S*$/, "") + "…" : String(s));
const CITYLOC = { bg: "u Beogradu", ns: "u Novom Sadu", rs: "u ostatku Srbije" };
function prerender(p) {
  const mine = ITEMS.filter((x) => x.c === p.c && (!p.o || x.o === p.o));
  let html = "", ld = [];
  DAYS.forEach((d, i) => {
    const v = mine.filter((x) => onDay(x, d)).slice(0, 40);
    html += `<section class="pre"><h3 class="preh">${esc(dayHead(d, i))}</h3>`;
    if (!v.length) {
      html += ["e", "w", "h"].filter((k) => SR.covers(k, p.c, p.o)).map((k) => `<p class="nl"><span class="dot ${k}" aria-hidden="true"></span><span>${esc(SR.emptyLine({ kind: k, day: d, today: TODAY, city: p.c, o: p.o }).text)}</span></p>`).join("") + (p.o && SR.gapLine(p.c, p.o) ? `<p class="nl gap"><span class="dot no" aria-hidden="true"></span><span>${esc(SR.gapLine(p.c, p.o))}</span></p>` : "");
    } else {
      const g = {}; v.forEach((x) => (g[SR.placeLabel(x)] = g[SR.placeLabel(x)] || []).push(x));
      html += Object.keys(g).sort(SR.byPlace).map((o) => `<details class="grp"${Object.keys(g).length <= 2 ? " open" : ""}>${SR.groupHead(o, g[o], esc)}<div class="rows">${g[o].map((x) => `<div class="row"><div class="tm">${esc(SR.timeText(x, TODAY))}${x.as ? `<span class="st tom">stanje od ${esc(x.as)}</span>` : ""}</div><span class="dot ${x.k}" aria-hidden="true"></span><div class="what"><p class="u">${esc(short(x.u, 220))}</p><p class="s">${KN[x.k]}${x.s === "k" ? ", kvar" : ""}</p></div></div>`).join("")}</div></details>`).join("");
      for (const x of v) if (ld.length < 30) ld.push({ "@type": "ListItem", position: ld.length + 1, name: `${KN[x.k]} · ${x.o} · ${ddmm(d)} ${SR.timeText(x, TODAY)}`, description: short(x.u, 200) });
    }
    html += "</section>";
  });
  return { html, ld };
}
function withList(h, p, url) {
  if (!ITEMS.length) return h;
  const { html, ld } = prerender(p);
  h = h.replace('<div id="list"></div>', `<div id="list" data-pre="1">${html}</div>`);
  const list = { "@context": "https://schema.org", "@type": "ItemList", name: `Isključenja struje, vode i grejanja ${p.loc}`, url, numberOfItems: ld.length, itemListElement: ld };
  return h.replace("</head>", `<script type="application/ld+json">${JSON.stringify(list).replace(/</g, "\\u003c")}</script>\n</head>`);
}

let tpl = readFileSync(new URL("index.html", PUB), "utf8");
if (SITE) tpl = tpl.replaceAll("__SITE_URL__", SITE);
// dok brojanje poseta nije uključeno, odgovor u Pitanjima ne sme da tvrdi da jeste
const FAQ_GC = "Broji se samo koliko ljudi poseti sajt i koje funkcije koriste, bez podataka o tebi.";
if (!tpl.includes(FAQ_GC)) throw new Error("Šablon se promenio: odgovor o praćenju posetilaca");
if (!GC) tpl = tpl.replace(FAQ_GC, "Posete ne brojimo.");
tpl = tpl.replace("</head>", gcTag).replace("<!--MESTA-->", placesNav);
// početna strana
writeFileSync(new URL("index.html", PUB), withList(tpl.replace("</head>", SITE ? `<link rel="canonical" href="${SITE}/">\n</head>` : "</head>"), PAGES[0], (SITE || "") + "/"));

function page(p) {
  const url = (SITE || "__SITE_URL__") + "/" + p.path;
  const title = `Isključenja struje i vode ${p.loc} danas · Bez struje i vode`;
  const desc = `Planirana isključenja struje, vode i grejanja i radovi na putu ${p.loc}: danas i narednih dana, po ulicama. Podaci EDS-a, vodovoda i toplana, osveženi svakog sata.`;
  const sw = (a, b) => { if (!h.includes(a)) throw new Error("Šablon se promenio, nema: " + a.slice(0, 60)); h = h.replace(a, b); };
  let h = tpl;
  sw(/<title>[^<]*<\/title>/.exec(h)[0], `<title>${esc(title)}</title>`);
  sw(/<meta name="description" content="[^"]*">/.exec(h)[0], `<meta name="description" content="${esc(desc)}">`);
  sw(/<meta property="og:title" content="[^"]*">/.exec(h)[0], `<meta property="og:title" content="${esc(`Da li ćeš danas biti bez struje ili vode ${p.loc}?`)}">`);
  sw(/<meta property="og:description" content="[^"]*">/.exec(h)[0], `<meta property="og:description" content="${esc(desc)}">`);
  sw(/<meta property="og:url" content="[^"]*">/.exec(h)[0], `<meta property="og:url" content="${url}">\n<link rel="canonical" href="${url}">`);
  { const tail = `struja, voda, grejanje i radovi · ${p.kind === "opština" ? "opština " + p.name : p.name}`;
    sw(/<p class="eyebrow" id="dateline">[^<]*<\/p>/.exec(h)?.[0] || "<p class=\"eyebrow\" id=\"dateline\">", `<p class="eyebrow" id="dateline" data-tail="${esc(tail)}">${esc(tail.charAt(0).toUpperCase() + tail.slice(1))}</p>`); }
  sw(/<h1 class="display">[\s\S]*?<\/h1>/.exec(h)[0], `<h1 class="display">Bez <span class="cs">struje</span><br>ili <span>vode</span><br>${esc(p.loc)}?</h1>`);
  sw(/<p class="lead">[\s\S]*?<\/p>/.exec(h)[0], `<p class="lead">Upiši svoju ulicu i odmah vidiš da li te čeka isključenje ${esc(p.loc)}: danas i narednih dana.<span class="lead2"> Podaci Elektrodistribucije, vodovoda i toplana, osveženi svakog sata.</span></p>`);
  sw('<a class="logo" href="#"', '<a class="logo" href="/"');
  sw('href="og.jpg"', 'href="/og.jpg"');
  sw('<script src="addr.js"></script>', `<script>window.PRESET=${JSON.stringify({ c: p.c, o: p.o || null })}</script>\n<script src="/addr.js"></script>`);
  sw('<script src="ulice.js"></script>', '<script src="/ulice.js"></script>');
  sw('<script src="sr.js"></script>', '<script src="/sr.js"></script>');
  sw('<script src="vreme.js"></script>', '<script src="/vreme.js"></script>');
  sw('<script src="bgmap.js"></script>', '<script src="/bgmap.js"></script>');
  sw('<script src="qr.js"></script>', '<script src="/qr.js"></script>');
  sw('<script src="streetmap.js"></script>', '<script src="/streetmap.js"></script>');
  sw('<script src="app.js"></script>', '<script src="/app.js"></script>');
  return withList(h, p, url);
}

// strane ulica (/ulica/vracar/krunska/): funkcija dobija gotov šablon sa apsolutnim putanjama i spisak ulica
{
  let h = tpl;
  for (const f of ["addr.js", "ulice.js", "sr.js", "vreme.js", "bgmap.js", "qr.js", "streetmap.js", "app.js"]) {
    const a = `<script src="${f}"></script>`; if (!h.includes(a)) throw new Error("Šablon se promenio, nema: " + a);
    h = h.replace(a, (f === "addr.js" ? "<script>window.PRESET=__PRESET__</script>\n" : "") + `<script src="/${f}"></script>`);
  }
  h = h.replace('<a class="logo" href="#"', '<a class="logo" href="/"').replace('href="og.jpg"', 'href="/og.jpg"');
  const f = new URL("data/ulice.json", PUB), ulice = existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null;
  const NSL = [["Novi Sad", "u Novom Sadu"], ["Petrovaradin", "u Petrovaradinu"], ["Sremska Kamenica", "u Sremskoj Kamenici"], ["Sremski Karlovci", "u Sremskim Karlovcima"], ["Futog", "u Futogu"], ["Veternik", "u Veterniku"], ["Kać", "u Kaću"], ["Kovilj", "u Kovilju"], ["Begeč", "u Begeču"], ["Rumenka", "u Rumenki"], ["Kisač", "u Kisaču"], ["Stepanovićevo", "u Stepanovićevu"], ["Budisava", "u Budisavi"], ["Čenej", "na Čeneju"], ["Ledinci", "u Ledincima"], ["Bukovac", "u Bukovcu"]];
  writeFileSync(new URL("../lib/stranice.gen.mjs", import.meta.url), `// Pravi ga scripts/build-pages.mjs pri objavljivanju.\nexport const TPL = ${JSON.stringify(h)};\nexport const ULICE = ${JSON.stringify(ulice)};\nexport const LOC = ${JSON.stringify(Object.fromEntries([...BG, ...NSL]))};\n`);
  console.log(`Šablon za strane ulica: ${ulice ? ulice.s.length + " ulica" : "bez spiska ulica"}`);
}

for (const p of PAGES) {
  const dir = new URL(p.path, PUB);
  mkdirSync(dir, { recursive: true });
  writeFileSync(new URL("index.html", dir), page(p));
}
// stanje izvora: samo brojanje poseta
const st = new URL("status/index.html", PUB);
if (existsSync(st) && GC) writeFileSync(st, readFileSync(st, "utf8").replace("</head>", gcTag));

const today = new Date().toISOString().slice(0, 10);
if (SITE) {
  const urls = ["", ...PAGES.map((p) => p.path), "status/"].map((p) => `<url><loc>${SITE}/${p}</loc><lastmod>${today}</lastmod><changefreq>hourly</changefreq></url>`);
  writeFileSync(new URL("sitemap.xml", PUB), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`);
}
writeFileSync(new URL("robots.txt", PUB), `User-agent: *\nAllow: /\nDisallow: /api/\n${SITE ? `Sitemap: ${SITE}/sitemap.xml\nSitemap: ${SITE}/sitemap-ulice.xml\n` : ""}`);
console.log(`Spisak u HTML-u: ${ITEMS.length ? ITEMS.length + " stavki, " + DAYS[0] + "–" + DAYS[3] : "bez podataka (stranice se pune u pregledaču)"}`);
console.log(`Napravljeno ${PAGES.length} stranica mesta${SITE ? " i sitemap.xml" : ""}${GC ? ", brojanje poseta uključeno" : ""}`);
