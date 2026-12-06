# Objava i prvo testiranje

Ukupno oko 20 minuta. Potrebni su ti nalozi na GitHub-u i Netlify-ju (oba besplatna) i fajl `NETLIFY-PROMENLJIVE.txt`, koji si dobio odvojeno od ovog paketa.

## 1. GitHub (5 min)

1. Na github.com klikni **New repository**. Ime npr. `bez-struje-i-vode`, može da bude **Private**. Ne dodaj README.
2. Na stranici novog repozitorijuma klikni **uploading an existing file**.
3. Raspakuj zip i prevuci **sadržaj** foldera `bez-struje` (ne sam folder). U korenu repozitorijuma moraju da budu `netlify.toml`, `package.json` i folderi `public`, `lib`, `netlify`, `scripts`, `test`, `design`.
4. Fajl `.gitignore` počinje tačkom, pa ga neki sistemi sakriju. Ako se nije prebacio, nije strašno.
5. Klikni **Commit changes**.

## 2. Netlify (5 min)

1. Na app.netlify.com: **Add new project → Import an existing project → GitHub**, pa izaberi repozitorijum.
2. Podešavanja ostavi kako su ponuđena. Netlify ih čita iz `netlify.toml`.
3. Klikni **Deploy**. Prva objava traje 1–2 minuta.
4. Po želji promeni adresu: **Project configuration → Change project name**, npr. `bezstruje` → `bezstruje.netlify.app`.

## 3. Promenljive (5 min)

1. **Project configuration → Environment variables → Add a variable**. Dodaj jednu po jednu iz fajla `NETLIFY-PROMENLJIVE.txt`:
   `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (sa tvojim emailom), `REPORT_SALT`, `ADMIN_KEY`.
2. **Deploys → Trigger deploy → Deploy project**, da sajt počne da koristi nove vrednosti.

## 4. Prvo preuzimanje podataka

Sajt preuzima podatke svakog sata. Da ne čekaš:
**Logs & metrics → Functions → update → Run now.**
U logu treba da piše „Sačuvano N isključenja“. Do tada sajt prikazuje stariji snimak, sa oznakom „stariji snimak“.

## 5. Provera posle objave

Na računaru:
- [ ] Početna se otvara i gore piše „Ažurirano danas u …“, a ne „stariji snimak“
- [ ] `/api/data` pokazuje podatke (dugačak tekst koji počinje sa `{"fetched"`)
- [ ] `/status/` pokazuje izvore, većina zeleno
- [ ] `/beograd/zemun/` prikazuje samo Zemun, a dugme „ceo grad ✕“ vraća ceo spisak
- [ ] `/sitemap.xml` ima oko 50 adresa
- [ ] Upiši svoju ulicu: pojavi se u „Tvoje ulice“ ako ima isključenja
- [ ] **Odštampaj** kod jednog isključenja otvara štampu jednog A4 papira, a QR kod na njemu vodi na sajt
- [ ] **Mapa** kod radova na putu nacrta ulicu (prvi put 10–30 s)

Na telefonu:
- [ ] Nema bočnog pomeranja, dugmad reaguju odmah, bez sivog bljeska
- [ ] **Uključi obaveštenja**: dozvoli, pa proveri da li piše „Obaveštenja uključena“
  - iPhone: prvo **Deli → Dodaj na početni ekran**, pa otvori sajt sa ikonice
- [ ] Ikonica na početnom ekranu je plava kap sa munjom
- [ ] Pošalji link sebi na Viber: prikaz treba da ima sliku sa mapom i naslovom

Upozorenja o izvorima (samo ti):
- [ ] Na telefonu otvori `https://TVOJ-SAJT/status/?kljuc=TVOJ_ADMIN_KEY` i klikni **Primaj upozorenja ovde**

## 6. Google (posle prve provere)

1. search.google.com/search-console → **Add property** → **URL prefix** → adresa sajta.
2. Potvrdi vlasništvo (najlakše preko HTML oznake ili fajla, Google vodi kroz to).
3. **Sitemaps** → upiši `sitemap.xml` → **Submit**.

## Ako nešto ne radi

- Objava pala: **Deploys → klikni na neuspelu objavu** i pošalji poslednjih 20 redova loga.
- Nema podataka: **Logs & metrics → Functions → update** i pošalji log.
- Obaveštenja ne rade: proveri da su sve tri `VAPID_` promenljive upisane bez razmaka i da je posle toga pokrenuta nova objava.
