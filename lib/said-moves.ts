/**
 * The moves a sentence says, so they can be drawn in green and red like every other move (owner rule 6b): the figure in
 * "fell 7.3%", "sales grew 93%", "+117.0% vs −30.5%". The S&P 500's own figure is the yardstick and stays plain, and so
 * does a distance ("10% under today's $483") or a share, which have no good side. The emails do the same in
 * backend/mail/kit.py `said_moves`.
 */
export type SaidPart = { text: string; tone: "up" | "down" | null };

const UP = new Set(["up", "rose", "grew", "gained", "climbed", "jumped", "increased"]);
const WORDS = "up|rose|grew|gained|climbed|jumped|increased|down|fell|lost|dropped|slid|declined";
const FIGURE = String.raw`\d[\d,]*(?:\.\d+)?%`;
const MOVE = new RegExp(String.raw`\b(${WORDS})(\s(?:by\s)?)(${FIGURE})|(?<![\w.%])([+−-])(${FIGURE})`, "gi");
/** What goes up is bad, so "costs rose 5%" is left plain. */
const BAD_WHEN_UP = /\b(?:costs?|debt|expenses|losses|spending|inflation|yields?)\s$/i;

export function saidParts(text: string): SaidPart[] {
  const out: SaidPart[] = [];
  let from = 0;
  for (const match of text.matchAll(MOVE)) {
    const [whole, word, gap, worded, sign, signed] = match;
    const before = text.slice(0, match.index);
    const figure = worded ?? signed ?? "";
    if (!/[1-9]/.test(figure) || BAD_WHEN_UP.test(before) || /S&P\s500\s\(?$/.test(before)) continue;
    const up = word ? UP.has(word.toLowerCase()) : sign === "+";
    const start = match.index! + (word ? word.length + gap!.length : 0);
    if (start > from) out.push({ text: text.slice(from, start), tone: null });
    from = match.index! + whole.length;
    out.push({ text: text.slice(start, from), tone: up ? "up" : "down" });
  }
  if (from < text.length) out.push({ text: text.slice(from), tone: null });
  return out;
}
