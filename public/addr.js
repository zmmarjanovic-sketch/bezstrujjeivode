/* Čitanje spiskova adresa iz EDS objava:
   "naselje Pećani: Blagoja Rankovića: bb,2-20,26, M.Mil. 6 deo 1 prol: bb, …"
   → naselja → ulice (skraćenice raspisane, „6 deo“, „1. prilaz“ spojeni pod istu ulicu) → kućni brojevi.
   Ovde je i jedino pravilo za prepoznavanje ulice (Addr.look), za sajt, obaveštenja i istoriju:
   cele reči (ne delovi), padeži, skraćenice ("Bul Kralj.Aleksandra"), datumi slovima i ciframa
   ("Dvadesetog oktobra" = "20. oktobra") i opština, da ista ulica u drugom gradu ne pogađa.
   Koristi ga i sajt (app.js) i server (lib/*.mjs), zato je bez zavisnosti. */
(function (root) {
  "use strict";
  const NUMS = /^[\s,]*(bb|\d)/i;
  // deo ulice: "6 deo", "2.deo", "3deo 1 pr", "1. prilaz", "Prvi deo", "6 deo 4 prol"
  const PART = /\s(?:\d+\.?\s*|(?:prvi|drugi|treći|treci|četvrti|cetvrti|peti|šesti|sesti)\s+)?(?:deo|prilaz|pr|prol)\b.*$/i;
  const low = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "dj");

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
      const m = tok.trim().match(/^(\d+)[a-zčćšžđ]{0,2}(?:\/\w+)?\s*(?:-\s*(\d+)[a-zčćšžđ]{0,2}(?:\/\w+)?)?$/i);
      if (!m) continue;
      const a = +m[1], b = m[2] ? +m[2] : a;
      if (N < Math.min(a, b) || N > Math.max(a, b)) continue;
      if (a !== b && a % 2 === b % 2 && N % 2 !== a % 2) continue; // EDS navodi parnu i neparnu stranu posebno
      return true;
    }
    return false;
  }

  // ---------- mesta ----------
  const BG = ["Stari Grad", "Vračar", "Savski Venac", "Novi Beograd", "Zemun", "Zvezdara", "Voždovac", "Palilula", "Čukarica", "Rakovica", "Surčin", "Grocka", "Barajevo", "Lazarevac", "Mladenovac", "Obrenovac", "Sopot"];
  const NS = ["Novi Sad", "Petrovaradin", "Sremska Kamenica", "Sremski Karlovci", "Futog", "Veternik", "Kać", "Kovilj", "Begeč", "Rumenka", "Kisač", "Stepanovićevo", "Budisava", "Čenej", "Ledinci", "Bukovac"];
  const RS = "Ada,Aleksandrovac,Aleksinac,Alibunar,Apatin,Aranđelovac,Arilje,Babušnica,Bajina Bašta,Batočina,Bač,Bačka Palanka,Bačka Topola,Bački Petrovac,Bela Crkva,Bela Palanka,Beočin,Bečej,Blace,Bogatić,Bojnik,Boljevac,Bor,Bosilegrad,Brus,Bujanovac,Crna Trava,Despotovac,Dimitrovgrad,Doljevac,Gadžin Han,Golubac,Gornji Milanovac,Inđija,Irig,Ivanjica,Jagodina,Kanjiža,Kikinda,Kladovo,Knić,Knjaževac,Koceljeva,Kosjerić,Kovačica,Kovin,Kragujevac,Kraljevo,Krupanj,Kruševac,Kula,Kuršumlija,Kučevo,Lajkovac,Lapovo,Lebane,Leskovac,Loznica,Lučani,Ljig,Ljubovija,Majdanpek,Mali Iđoš,Mali Zvornik,Malo Crniće,Medveđa,Merošina,Mionica,Negotin,Niš,Nova Crnja,Nova Varoš,Novi Bečej,Novi Kneževac,Novi Pazar,Odžaci,Opovo,Osečina,Pančevo,Paraćin,Petrovac,Pećinci,Pirot,Plandište,Požarevac,Požega,Preševo,Priboj,Prijepolje,Prokuplje,Raška,Rača,Ražanj,Rekovac,Ruma,Senta,Sečanj,Sjenica,Smederevo,Smederevska Palanka,Sokobanja,Sombor,Srbobran,Sremska Mitrovica,Stara Pazova,Subotica,Surdulica,Svilajnac,Svrljig,Temerin,Titel,Topola,Trgovište,Trstenik,Tutin,Ub,Užice,Valjevo,Varvarin,Velika Plana,Veliko Gradište,Vladimirci,Vladičin Han,Vlasotince,Vranje,Vrbas,Vrnjačka Banja,Vršac,Zaječar,Zrenjanin,Ćićevac,Ćuprija,Čajetina,Čačak,Čoka,Šabac,Šid,Žabalj,Žabari,Žagubica,Žitište,Žitorađa".split(",");
  // opštine sa daljinskim grejanjem: toplana ne navodi opštinu, nju pogađamo po adresi, pa tu ne budemo strogi
  const CENTRAL = new Set(BG.slice(0, 10).map(low));
  const CITY = {}; BG.forEach((o) => (CITY[low(o)] = "bg")); NS.forEach((o) => (CITY[low(o)] = "ns")); RS.forEach((o) => (CITY[low(o)] = "rs"));
  const cityOf = (place) => (place ? low(place) === "beograd" ? "bg" : CITY[low(place)] || null : null);

  function placeOk(x, place) {
    if (!place) return true;
    const p = low(place), o = low(x.o || ""), c = cityOf(place);
    if (!c || o === p) return true; // nepoznat naziv: ne odbacuj
    if (x.c && x.c !== c) return false;
    if (p === "beograd") return true;
    if (c === "bg") return o === "beograd" || (x.k === "h" && CENTRAL.has(p) && CENTRAL.has(o));
    if (c === "ns") return o === "novi sad" && p !== "sremski karlovci";
    return low(x.ogr || "") === p && !CITY[o];
  }

  // "Ivka Milosavljevića 30, Čukarica" → { street: "Ivka Milosavljevića", num: "30", place: "Čukarica" }
  function splitWatch(w) {
    let s = String(w).trim(), place = null;
    const i = s.lastIndexOf(",");
    if (i > 0 && /^\s*[^\d\s]/.test(s.slice(i + 1))) { place = s.slice(i + 1).trim(); s = s.slice(0, i).trim(); }
    const m = s.match(/^(.*?\D)\s*(\d+[a-zčćšžđ]?)$/i);
    return m && !/^(ul|ulica|br|broj)\.?$/i.test(m[1].trim()) ? { street: m[1].replace(/[\s,]+$/, "").replace(/\s+(br|broj)\.?$/i, ""), num: m[2], place } : { street: s, num: null, place };
  }

  // ---------- prepoznavanje ulice ----------
  const C2L = { а: "a", б: "b", в: "v", г: "g", д: "d", ђ: "dj", е: "e", ж: "z", з: "z", и: "i", ј: "j", к: "k", л: "l", љ: "lj", м: "m", н: "n", њ: "nj", о: "o", п: "p", р: "r", с: "s", т: "t", ћ: "c", у: "u", ф: "f", х: "h", ц: "c", ч: "c", џ: "dz", ш: "s" };
  const nrm = (s) => low(String(s).toLowerCase().replace(/[\u0400-\u04ff]/g, (c) => C2L[c] || c));
  const stem = (p) => p.replace(/^(.{3,}?)(oj|om|im|ih|oga|og|a|e|i|o|u)$/, "$1");
  const ALIAS = { bul: "bulevar", bulev: "bulevar", bulv: "bulevar", blv: "bulevar", doktora: "dr", doktor: "dr", profesora: "prof", generala: "gen" };
  const TYPE = new Set(["ulica", "ulici", "ulice", "ulicu", "ulicama", "ul"]);
  const MONTH = /^(januara?|februara?|marta?|aprila?|maja?|juna?|jula?|avgusta?|septemb(ar|ra)|oktob(ar|ra)|novemb(ar|ra)|decemb(ar|ra))$/;
  const ORD = {}; "prvog drugog treceg cetvrtog petog sestog sedmog osmog devetog desetog jedanaestog dvanaestog trinaestog cetrnaestog petnaestog sesnaestog sedamnaestog osamnaestog devetnaestog dvadesetog".split(" ").forEach((w, i) => { ORD[w] = i + 1; if (i < 9) { ORD["dvadeset" + w] = 21 + i; ORD["trideset" + w] = 31 + i; } }); ORD.tridesetog = 30;
  const IGN = new Set("deo delovi prvi drugi treci cetvrti peti sesti br broj od do na iz kod ugao uglu izmedju prema oko cela celo i u ka".split(" "));

  // tekst → reči i razdvajači, sa mestom u originalu; "Hadži-Đerina" su dve spojene reči
  function tokens(text) {
    const out = [], s = String(text), re = /(\p{L}+)(\.?)|(\d+)(\p{L}?)(?!\p{L})(\.?)|(\d+)|([;:,()\/–—-])/gu; let m;
    while ((m = re.exec(s))) {
      const at = m.index, end = at + m[0].length;
      if (m[1]) { const n = nrm(m[1]); out.push({ n: ALIAS[n] || n, dot: !!m[2], cap: /^\p{Lu}/u.test(m[1]), at, end }); }
      else if (m[3] || m[6]) out.push({ n: m[3] || m[6], num: true, dot: !!m[5], at, end });
      else if (m[7] === "-" && /\p{L}/u.test(s[at - 1] || "") && /\p{L}/u.test(s[end] || "")) continue;
      else out.push({ sep: m[7], at, end });
    }
    // "20. oktobra", "Dvadesetog oktobra", "Dvadeset prvog maja" → isti broj ispred meseca
    for (let i = 1; i < out.length; i++) {
      if (!out[i].n || out[i].num || !MONTH.test(out[i].n)) continue;
      const a = out[i - 1], b = out[i - 2];
      if (a.num) { a.n = "#" + +a.n; a.num = false; a.cap = true; }
      else if (ORD[a.n]) {
        if (b && (b.n === "dvadeset" || b.n === "trideset") && ORD[a.n] < 10) { b.n = "#" + ((b.n === "dvadeset" ? 20 : 30) + ORD[a.n]); out.splice(i - 1, 1); i--; }
        else a.n = "#" + ORD[a.n];
      }
    }
    return out;
  }
  // reči se razlikuju za jedno ispušteno ili dodato slovo ("Osobođenja" u objavi, "oslobođenja" kod tebe)
  function oneOff(a, b) {
    if (Math.abs(a.length - b.length) !== 1 || Math.min(a.length, b.length) < 7) return false;
    if (a.length > b.length) [a, b] = [b, a];
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    return a.slice(i) === b.slice(i + 1);
  }
  // 2 = ista reč, 1 = skraćenica ili slovna greška, 0 = nije
  function same(q, t, many) {
    if (!t.n || q.num || t.num) return 0;
    if (q.n === t.n || stem(q.n) === stem(t.n)) return 2;
    if (q.n[0] === "#" || t.n[0] === "#") return 0;
    const min = many ? 1 : 4;
    if (t.dot && t.n.length >= min && t.n.length < q.n.length && q.n.startsWith(t.n)) return 1;
    if (q.dot && q.n.length >= min && q.n.length < t.n.length && t.n.startsWith(q.n)) return 1;
    return many && oneOff(stem(q.n), stem(t.n)) ? 1 : 0;
  }
  const Q = new Map();
  function query(street) {
    if (Q.has(street)) return Q.get(street);
    const t = tokens(street).filter((x) => x.n && !x.num && !(TYPE.has(x.n)));
    const v = t.length >= 3 || t.some((x) => x.n.length > 2 || x.n[0] === "#") ? t : [];
    if (Q.size > 500) Q.clear();
    Q.set(street, v); return v;
  }
  // "Smederevska" nije "Smederevski put", "Žička" nije "Žička reka"
  const KIND2 = /^(put|drum|venac|trg|bulevar|kej|sokak|kraj|breg|brdo|polje|reka|potok|naselje|most|stanica|skver)$/;
  const ADJ = /^(star|nov|mal|velik|gornj|donj|drug|prv|trec)(a|oj|u|e)$/;
  // sva mesta u nizu reči na kojima stoji tražena ulica: [{from, to}] (indeksi u T)
  function find(T, q) {
    const hits = [];
    if (!q.length) return hits;
    outer: for (let i = 0; i + q.length <= T.length; i++) {
      let j = i, full = 0;
      for (let k = 0; k < q.length; k++, j++) {
        while (k && T[j] && T[j].n && TYPE.has(T[j].n)) j++;
        if (!T[j]) continue outer;
        const r = same(q[k], T[j], q.length > 1); if (!r) continue outer;
        if (r === 2) full++;
      }
      if (!full) continue;
      if (q.length === 1) { // jedna reč: "Nova" nije "Nova Skojevska", "Beogradska" nije "Stara Beogradska"
        const nx = T[j], pv = T[i - 1];
        if (nx && nx.n && KIND2.test(nx.n)) continue;
        if (nx && nx.n && !nx.num && nx.cap && !IGN.has(nx.n) && !TYPE.has(nx.n)) continue;
        if (pv && pv.n && ADJ.test(pv.n)) continue;
      }
      hits.push({ from: i, to: j });
    }
    return hits;
  }
  const sameStreet = (name, street) => find(tokens(name), query(street)).length > 0;

  // kućni brojevi odmah iza naziva u običnom tekstu: "Bul. Vojvode Stepe 1 – 35, 2 - 14 A, Futoška 5" → "1-35,2-14"
  function numsAfter(text, end) {
    let s = text.slice(end);
    const stop = s.search(/\p{L}{2,}/gu) < 0 ? s.length : (() => { const re = /\p{L}{2,}/gu; let m; while ((m = re.exec(s))) { if (!/^(br|bb|do|broj|od)$/i.test(m[0])) return m.index; } return s.length; })();
    s = s.slice(0, stop).replace(/\bdo\b/gi, "-").replace(/\d+\.?\s*$/, (m, at) => (stop < text.length - end && /^\s*(deo|prilaz|prolaz|pr\b|prol\b)/i.test(text.slice(end + stop)) ? "" : m)).split(/[;:()]/)[0];
    const out = [];
    for (const m of s.matchAll(/(\d+)\s*[a-zčćšžđ]?(?:\s*[-–]\s*(\d+)\s*[a-zčćšžđ]?)?(?!\p{L})/giu)) out.push(m[2] ? m[1] + "-" + m[2] : m[1]);
    return out.join(",");
  }

  const WHOLE = /^(?:ceo grad|celo naselje|cela opština)(?!\p{L})/iu;
  const TOK = new WeakMap();
  function info(x) {
    let v = TOK.get(x); if (v && v.u === x.u) return v;
    v = { u: x.u, T: tokens(x.u), g: parse(x.u), O: tokens(x.o || "") };
    TOK.set(x, v); return v;
  }
  /* Da li se stavka x tiče praćene ulice w ("Krunska 62, Vračar").
     → { hit, street, num, name, nums }
       street: ulica jeste na spisku (i mesto odgovara); num: true/false/null (broj jeste / nije / ne može da se kaže)
       hit: javi (ulica jeste, a broj nije isključen); name i nums: kako piše u objavi */
  function look(x, w) {
    const { street, num, place } = splitWatch(w), q = query(street), no = { hit: false, street: false, num: null, name: "", nums: "" };
    if (!q.length || !placeOk(x, place)) return no;
    // "Lazarevac" bez ulice je opština, a ne istoimeno selo kod Kruševca
    if (!place && !num && cityOf(street) && !placeOk(x, street)) return no;
    // celo mesto bez vode ili struje: tiče se svake ulice u njemu (gas nemaju svi, pa tu ne)
    if (place && x.k !== "g" && WHOLE.test(x.u) && low(x.o || "") === low(place)) return { hit: true, street: true, num: null, name: x.u, nums: "" };
    const v = info(x), rows = [];
    if (v.g) for (const g of v.g) for (const s of g.streets) if (find(tokens(s.name), q).length) for (const p of s.parts) rows.push({ name: s.name, nums: p.nums });
    if (!rows.length) for (const h of find(v.T, q)) {
      const end = v.T[h.to - 1].end;
      rows.push({ name: String(x.u).slice(v.T[h.from].at, end), nums: numsAfter(String(x.u), end) });
    }
    if (!rows.length) {
      // praćenje cele opštine ili naselja: "Zvezdara"
      if (!num && v.O.length && q.length === v.O.length && find(v.O, q).length) return { hit: true, street: true, num: null, name: x.o, nums: "" };
      return no;
    }
    // broj se proverava za planirana isključenja; kvar na broju 20 može da ostavi celu ulicu bez vode
    let n = null;
    if (num && x.k !== "r" && x.s !== "k" && rows.some((r) => r.nums)) n = rows.some((r) => !r.nums || covers(r.nums, num) || r.name.endsWith(" " + num)); // i "Nova 1" je naziv ulice
    const nums = [...new Set(rows.flatMap((r) => r.nums.split(",")).filter(Boolean))].join(",");
    return { hit: n !== false, street: true, num: n, name: rows[0].name.trim(), nums };
  }
  const numberStatus = (u, watch) => { const r = look({ k: "e", u, o: "" }, splitWatch(watch).num ? splitWatch(watch).street + " " + splitWatch(watch).num : watch); return r.street ? r.num : null; };

  // zapis za prikaz: "2-20,26" → "2–20, 26"
  const pretty = (nums) => String(nums).split(",").filter(Boolean).map((t) => t.replace(/-/g, "–")).join(", ");

  const api = { parse, covers, splitWatch, numberStatus, pretty, look, sameStreet, cityOf, placeOk, tokens, nrm, PLACES: { bg: BG, ns: NS, rs: RS } };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.Addr = api;
})(typeof window !== "undefined" ? window : globalThis);
