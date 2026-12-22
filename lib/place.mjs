// Mesto iz teksta objave. EDS pod "Lazarevac" objavljuje i Lajkovac i Ljig ("Lajkovac: naselje Radljevo…"),
// a pod "Novi Sad" i okolna naselja ("Sremska Kamenica ; Fruškogorski put…"). Tu stavku pripisujemo pravom mestu.
import "../public/addr.js";
const { PLACES } = globalThis.Addr;
const low = globalThis.Addr.nrm;
const RS = new Map(PLACES.rs.map((o) => [low(o), o])), NS = new Map(PLACES.ns.map((o) => [low(o), o]));

export function fixPlace(x) {
  if (x.k !== "e" || (x.c !== "bg" && x.c !== "ns")) return x;
  // ogranak Novi Sad pokriva i Zrenjanin, Temerin, Beočin…: to nije Novi Sad
  if (x.c === "ns" && RS.has(low(x.o))) x = { ...x, c: "rs" };
  if (x.c === "rs") return x;
  const m = String(x.u).match(/^([\p{L} .]{2,30}?)\s*[;:]\s*(?!\d|bb\b)(?=\S)/iu);
  if (!m) return x;
  const o = (x.c === "bg" ? RS : NS).get(low(m[1].trim()));
  if (!o || o === x.o) return x;
  return { ...x, o, c: x.c === "bg" ? "rs" : "ns", u: x.u.slice(m[0].length).replace(/^./, (c) => c.toUpperCase()) };
}
