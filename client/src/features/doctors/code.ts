/**
 * Doctor code: 2-4 uppercase letters derived from the name, unique within the clinic, used as the token prefix (blueprint 20.1).
 * "Dr. Imran Qureshi" -> IQ; if taken -> IMQ, IQU, ... and finally a letter is appended until it is free.
 */
const TITLES = new Set(['dr', 'prof', 'doctor', 'mr', 'mrs', 'ms']);

export function generateDoctorCode(name: string, taken: Iterable<string>): string {
  const used = new Set([...taken].map((c) => c.toUpperCase()));
  const words = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((w) => w && !TITLES.has(w));
  if (words.length === 0) words.push('doc');
  const first = words[0], last = words[words.length - 1];
  const up = (s: string) => s.toUpperCase();
  const candidates = [
    up(words.map((w) => w[0]).join('')).slice(0, 4), up(first[0] + (last[0] ?? '')), up(first.slice(0, 2) + (last[0] ?? '')), up(first[0] + last.slice(0, 2)), up(first.slice(0, 2) + last.slice(0, 2)), up(first.slice(0, 3)),
  ].map((c) => (c.length < 2 ? `${c}X` : c));
  for (const c of candidates) if (c.length >= 2 && c.length <= 4 && !used.has(c)) return c;
  const stem = up(first[0] + (last[0] ?? 'X')).slice(0, 3);
  for (const l of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') if (!used.has(stem + l)) return stem + l;
  for (const a of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') for (const b of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') if (!used.has(`${stem.slice(0, 2)}${a}${b}`)) return `${stem.slice(0, 2)}${a}${b}`;
  return stem;
}
