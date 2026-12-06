// Pokreće ga Netlify pri svakom objavljivanju (netlify.toml → [build] command).
// 1) upisuje pravu adresu sajta (Netlify postavlja $URL)
// 2) pravi posebnu stranicu za svaku beogradsku opštinu i veće mesto (/beograd/zemun/, /nis/ …)
//    da bi ljudi našli sajt kad guglaju „nestanak struje Zemun“
// 3) pravi sitemap.xml i robots.txt
// 4) ako je postavljen GOATCOUNTER, dodaje brojanje poseta (bez kolačića)
// Lokalno: node scripts/build-pages.mjs        (napravi stranice)
//          node scripts/build-pages.mjs --clean (obriše ih)
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from "node:fs";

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
const placesNav = `<nav class="places" aria-label="Isključenja po mestima">
<div><b>Beograd</b> ${[link(PAGES[0], "ceo grad"), ...PAGES.filter((p) => p.c === "bg" && p.o).map((p) => link(p, p.name))].join(" ")}</div>
<div><b>Vojvodina i ostala Srbija</b> ${PAGES.filter((p) => p.c !== "bg").map((p) => link(p, p.name)).join(" ")}</div>
</nav>`;

let tpl = readFileSync(new URL("index.html", PUB), "utf8");
if (SITE) tpl = tpl.replaceAll("__SITE_URL__", SITE);
tpl = tpl.replace("</head>", gcTag).replace("<!--MESTA-->", placesNav);
// početna strana
writeFileSync(new URL("index.html", PUB), tpl.replace("</head>", SITE ? `<link rel="canonical" href="${SITE}/">\n</head>` : "</head>"));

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
  sw(/<h1 class="display">[\s\S]*?<\/h1>/.exec(h)[0], `<h1 class="display">Bez struje<br>ili vode<br><span>${esc(p.loc)}?</span></h1>`);
  sw(/<p class="lead">[^<]*<\/p>/.exec(h)[0], `<p class="lead">Upiši svoju ulicu i odmah vidiš da li te čeka isključenje ${esc(p.loc)}: danas i narednih dana. Podaci Elektrodistribucije, vodovoda i toplana, osveženi svakog sata.</p>`);
  sw('<a class="logo" href="#"', '<a class="logo" href="/"');
  sw('href="og.jpg"', 'href="/og.jpg"');
  sw('<script src="addr.js"></script>', `<script>window.PRESET=${JSON.stringify({ c: p.c, o: p.o || null })}</script>\n<script src="/addr.js"></script>`);
  sw('<script src="qr.js"></script>', '<script src="/qr.js"></script>');
  sw('<script src="streetmap.js"></script>', '<script src="/streetmap.js"></script>');
  sw('<script src="app.js"></script>', '<script src="/app.js"></script>');
  return h;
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
writeFileSync(new URL("robots.txt", PUB), `User-agent: *\nAllow: /\nDisallow: /api/\n${SITE ? `Sitemap: ${SITE}/sitemap.xml\n` : ""}`);
console.log(`Napravljeno ${PAGES.length} stranica mesta${SITE ? " i sitemap.xml" : ""}${GC ? ", brojanje poseta uključeno" : ""}`);
