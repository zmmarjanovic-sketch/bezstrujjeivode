// Ocena ulice kao u školi, iz istorije isključenja: kvar se računa dvostruko, planirano jednom,
// svaki dodatni dan istog kvara po jedan poen (najviše 5) i svakih 6 sati planiranog isključenja još jedan.
export const GRADES = [
  { g: 5, word: "odličan", max: 0 },
  { g: 4, word: "vrlo dobar", max: 4 },
  { g: 3, word: "dobar", max: 8 },
  { g: 2, word: "dovoljan", max: 14 },
  { g: 1, word: "nedovoljan", max: Infinity },
];
export function streetScore(h) {
  const hours = Object.values(h.hours || {}).reduce((a, b) => a + (b || 0), 0);
  const points = Math.round(((h.faults || 0) * 2 + (h.planned || 0) + (h.long || 0) + hours / 6) * 10) / 10;
  const { g, word } = GRADES.find((x) => points <= x.max);
  return { grade: g, word, points };
}
