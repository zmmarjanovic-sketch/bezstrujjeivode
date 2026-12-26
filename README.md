# Bez struje i vode?

Isključenja struje (cela Srbija), vode (20 gradova), grejanja (6 gradova) i gasa, radovi na putu i upozorenja na vreme na jednom mestu.

## Kako radi

- `lib/scrape.mjs` preuzima i sređuje podatke:
  - **Elektrodistribucija Srbije**: 5 regiona (Beograd, Novi Sad, Kraljevo, Kragujevac, Niš) × 4 dana, ukupno 20 HTML tabela. Ćirilica se pretvara u latinicu.
  - **BVK** (voda, Beograd): `kvarovi-na-mrezi` i `planirani-radovi`.
  - **Beogradske elektrane** (grejanje, Beograd): dnevni izveštaj o prekidima.
  - **ViK Novi Sad** (voda) i **Novosadska toplana** (grejanje): WordPress API (`/wp-json/wp/v2/posts`).
  - **ViK Subotica** (voda) i **Gradska toplana Niš** (grejanje): lista obaveštenja + tekst svakog članka (`parseProse`).
  - **Ostali gradovi** su u `lib/gradovi.mjs`: 17 vodovoda, 3 toplane i Srbijagas. Novi grad se dodaje u `CITY_SOURCES` i u `COVER` u `public/sr.js` (test proverava da se slažu), a primer prave objave ide u `test/fixtures/gradovi/`.
  - Kad izvor ne odgovori, njegove prošle najave ostaju dok važe (`keepFailed`), a kad ne radi 3 sata, sajt za taj grad piše da ne može da proveri (`down` u `/api/data`).
- `netlify/functions/vreme.mjs` (`/api/vreme`) daje upozorenja RHMZ-a preko Meteoalarma, sa kešom od 4 minuta. Uslovi: navesti RHMZ i vreme izdavanja, link na www.meteoalarm.org, napomena o kašnjenju, najviše 10 minuta kašnjenja.
- `netlify/functions/update.mjs` se pokreće **svakog sata** (Netlify Scheduled Function) i čuva rezultat u Netlify Blobs.
- `netlify/functions/data.mjs` vraća podatke na `/api/data`.
- `public/` je sajt. Podatke čita sa `/api/data`, a ako taj adresa ne radi, koristi `public/data/snapshot.json`.

## Postavljanje na Netlify

1. Postavi ovaj folder na GitHub (ili prevuci folder u Netlify → *Add new site → Deploy manually* ne radi za funkcije, pa koristi GitHub ili `netlify deploy`).
2. Netlify → *Add new site → Import from Git* → izaberi repozitorijum. Podešavanja se čitaju iz `netlify.toml`, ništa ne moraš da menjaš.
3. Posle prvog deploy-a otvori `https://TVOJ-SAJT.netlify.app/api/data`. Trebalo bi da vidiš JSON sa isključenjima.
4. U Netlify → *Functions* vidi se `update` sa oznakom **Scheduled** (svakog sata).

Preko komandne linije:
```bash
npm install
npx netlify-cli login
npx netlify-cli deploy --prod
```

## Test

```bash
npm test
```
Pokreće parser na sačuvanim pravim stranicama (`test/fixtures/`) i pravi novi `public/data/snapshot.json`.

## Ako EDS ili BVK promene sajt

Parser je napravljen za trenutni izgled stranica (decembar 2026). Ako `/api/data` počne da vraća prazno ili `errors`, sačuvaj novu stranicu u `test/fixtures/`, pokreni `npm test` i prilagodi `lib/scrape.mjs`.

## Sledeće

- Telegram bot za obaveštenja (pretplata na ulicu)
- Kvalitet vazduha (SEPA)
- Šabac, Kraljevo i Smederevo: njihovi vodovodi sada ne objavljuju kvarove na sajtu
- Stranice po opštini radi pretrage na Guglu

## Prijave građana („Nemam ni ja“)

- `netlify/functions/reports.mjs` → `GET/POST /api/reports`, logika u `lib/reports.mjs`.
- Prijave se čuvaju u Netlify Blobs (`prijave`), prikazuju se 3 sata, brišu posle 6.
- Anonimno: čuva se samo skraćeni hash IP adrese, radi zaštite od spama (najviše 6 prijava na sat, jedna po ulici).
- Preporuka: u Netlify → *Environment variables* dodaj `REPORT_SALT` sa bilo kojim nasumičnim tekstom.

## Istorija

- Zakazana funkcija svakog sata dopunjuje dnevne spiskove `h/GGGG-MM-DD` u Netlify Blobs.
- `GET /api/history?q=ulica&days=90` vraća koliko puta je ulica ostala bez struje, vode ili grejanja. Kvar koji traje više dana broji se jednom, a dani pre 6. 12. 2026. se ne broje jer nisu potpuni (`COLLECT_FROM` u `lib/history.mjs`).
- `GET /api/week?c=bg&o=Vračar` daje podatke za sliku nedelje (`public/slika.js`).
- Prepoznavanje ulica je na jednom mestu, `Addr.look` u `public/addr.js`: koriste ga sajt, obaveštenja i istorija. Primeri su u `test/ulice.mjs`.
- `netlify/functions/ulica.mjs` pravi stranu za svaku ulicu (`/ulica/vracar/krunska/`) i `sitemap-ulice.xml`. Šablon mu pri objavljivanju upisuje `scripts/build-pages.mjs` u `lib/stranice.gen.mjs`.
- `public/data/ulice.json` je spisak ulica iz OpenStreetMap-a (Beograd po opštinama i Novi Sad). Osvežava se ručno: `node scripts/ulice-osm.mjs`.
- Istorija počinje od dana kada je sajt pušten. Prvih 30 dana brojevi rastu postepeno.

## Ćirilica

Dugme u gornjoj traci prebacuje ceo sajt na ćirilicu (i nazad). Izbor se pamti u pregledaču. Pretraga razume oba pisma.

## Gradovi koji još nedostaju

Vodovodi u Nišu (JKP Naissus) i Kragujevcu: nisam pronašao stranicu sa obaveštenjima koja može da se čita automatski. Dodaju se isto kao Subotica, preko `scrapeList` + `parseProse`.

## Aplikacija (PWA) i obaveštenja na telefon

Sajt se može instalirati kao aplikacija (Android/računar: dugme „Instaliraj aplikaciju“; iPhone: Deli → Dodaj na početni ekran).
Radi i bez interneta sa poslednjim preuzetim podacima (`public/sw.js`).

### Uključivanje obaveštenja (jednom, 5 minuta)

1. Na svom računaru, u ovom folderu: `npm run vapid`
2. Ispisaće tri reda. U Netlify → **Site configuration → Environment variables** dodaj:
   - `VAPID_PUBLIC_KEY`
   - `VAPID_PRIVATE_KEY` (tajna, nikome je ne šalji i ne stavljaj na GitHub)
   - `VAPID_SUBJECT` = `mailto:tvoj@email.rs`
3. Ponovo pokreni deploy (Deploys → Trigger deploy).

Kako radi:
- Posetilac upiše ulicu i klikne „Uključi obaveštenja“ → `POST /api/push` čuva prijavu (samo adresu za slanje i ulice, bez imena i telefona).
- Zakazana funkcija svakog sata posle preuzimanja šalje: današnje kvarove i planirana isključenja odmah, a sutrašnja posle 19h po beogradskom vremenu. Ista poruka se nikad ne šalje dvaput.
- Prijave koje telefon više ne prihvata (aplikacija obrisana) brišu se same.
- iPhone: obaveštenja rade samo ako je sajt dodat na početni ekran (iOS 16.4+). Sajt to objašnjava korisniku.

## Slika za deljenje

`public/og.jpg` (1200×630) se prikazuje kad se link pošalje na Viberu, Fejsbuku, WhatsApp-u…
Pri deploy-u Netlify upisuje pravu adresu sajta umesto `__SITE_URL__` (komanda u `netlify.toml`).
Izvor slike: `design/og.html`. Ako promeniš dizajn, napravi novu sliku iz tog fajla.

## Radovi na putu / zatvorene ulice

- **Beograd:** Grad Beograd → Servisne informacije → Saobraćaj i prevoz (`parseBgSaobracaj`). Uzimaju se samo članci o radovima, sa periodom i ulicom. Ostali članci se preskaču (npr. red vožnje za praznik).
- **Beograd, Sekretarijat za javni prevoz** (`lib/beograd.mjs`, `bg-prevoz`): bgprevoz.rs/linije/aktuelne-izmene, najviše dvaput dnevno (stanje u Blobs ključu `bgprevoz`). Ta jedna strana nosi tabelu, tekst, tačnu lokaciju i ucrtanu deonicu svih izmena (`let izmene = [...]`), pa se pojedinačne strane ne otvaraju. Uzimaju se samo radovi, ne i manifestacije.
- **Mape radova** (`public/streetmap.js`): crta se deonica iz objave, ili deo ulice između dve ulice iz teksta; kad se deonica ne zna, stoji samo mesto radova. Okolne ulice su iz OpenStreetMap-a: spremljene u `public/data/radovi/{id}.json`, a za nove radove se učitavaju uživo i čuvaju u pregledaču 30 dana.
- **Putevi Srbije** (`putevi`): stanje/radovi-sajt.php, samo stavke čiji naslov pominje mesta oko Beograda. Stalne zabrane za kamione ne ulaze.
- Isti radovi iz više izvora (ista ulica ili isti broj puta, a datumi se preklapaju) prikazuju se jednom: `dedupeRadovi`, prednost ima Sekretarijat, pa beograd.rs, pa Putevi Srbije.
- Kad ista ulica postoji u više opština i iz ukrštanja se ne vidi koja je, radovi idu u grupu „Beograd, ostalo“.
- **Novi Sad:** JGSP Novi Sad → Izmene u saobraćaju (`parseNsGsp`). Svaka izmena trase „u skladu sa rešenjem Gradske uprave za saobraćaj i puteve“ nosi period i razlog.
- Radovi imaju početak (`date`) i kraj (`to`), pa se na sajtu prikazuju svakog dana dok traju.
- Obaveštenje stiže na dan početka (ili veče pre) ako je ulica praćena.

## Mapa zatvorene ulice

Kod radova na putu postoji dugme **Mapa**. Ono crta zatvorenu ulicu (ljubičasto) i okolne ulice iz OpenStreetMap-a, kao SVG bez spoljnih slika (`public/streetmap.js`).

Redosled učitavanja:
1. `public/data/streets/<ključ>.json` (unapred spremljene mape, npr. `bg-bulevar-mihajla-pupina.json`)
2. keš u telefonu (localStorage, 30 dana)
3. uživo iz Overpass API-ja u pregledaču posetioca (prvi put 10–30 s, posle iz keša)

Ključ pravi `StreetMap.key({u, c})` iz naziva ulice. Za novu ulicu ništa ne mora da se radi: mapa se napravi sama kad je neko prvi put otvori.

## Stranice za opštine i mesta

Pri svakom objavljivanju Netlify pokreće `node scripts/build-pages.mjs`. Skripta pravi posebnu stranicu za svaku beogradsku opštinu i veća mesta (`/beograd/zemun/`, `/novi-sad/`, `/nis/` …) sa naslovom i opisom za Google, i `sitemap.xml`. Svaka stranica odmah prikazuje samo tu opštinu ili mesto, a dugme „ceo grad ✕“ vraća ceo spisak.

Posle prve objave: na [Google Search Console](https://search.google.com/search-console) dodaj sajt i pošalji `https://tvoj-sajt/sitemap.xml`. Tako Google brže nađe sve stranice.

Lokalno: `node scripts/build-pages.mjs` napravi stranice u `public/` (i promeni `public/index.html`), a `node scripts/build-pages.mjs --clean` obriše napravljene foldere. Ne pokreći je lokalno pre slanja na GitHub; Netlify je pokreće sam.

## Brojanje poseta (opciono)

1. Otvori besplatan nalog na [goatcounter.com](https://www.goatcounter.com) i izaberi kod, npr. `bezstruje`.
2. Na Netlify-ju dodaj promenljivu `GOATCOUNTER` = `bezstruje` i ponovo objavi sajt.

Ne koristi kolačiće, pa ne treba baner za pristanak. Pored poseta broji i akcije: dodata ulica, uključena obaveštenja, otvorena mapa ulice, prijava, kopirano obaveštenje i instalacija aplikacije (u GoatCounter-u pod putanjama `akcija/…`).

## Stanje izvora i upozorenja

Zakazana funkcija posle svakog preuzimanja beleži stanje svakog izvora. Javna stranica `/status/` pokazuje koji izvori rade.

Izvor se smatra palim kad 3 sata zaredom vraća grešku, ili kad struja za Beograd 12 sati zaredom nema nijednu stavku (verovatno je promenjen izgled stranice).

Da dobiješ upozorenje na telefon:
1. Na Netlify-ju dodaj `ADMIN_KEY` sa nekim dugim tajnim tekstom (i podešene `VAPID_*` ključeve).
2. Na telefonu otvori `https://tvoj-sajt/status/?kljuc=TVOJ_ADMIN_KEY` i klikni „Primaj upozorenja ovde“. Na iPhone-u prvo dodaj sajt na početni ekran.

Stiže jedno obaveštenje kad izvor padne i jedno kad ponovo proradi.
