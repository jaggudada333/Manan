import { meaningfulText } from "./server/model-output";

export type Evidence = { idea: string; paragraph: number; quote: string };
export type ReadingGuide = { ideas: Evidence[]; recall: { q: string; a: string; paragraph: number; quote: string } };
const compact = (s: string) => s.replace(/\s+/gu, " ").trim();
export function pageLines(value: unknown): string[] | null {
  if (!Array.isArray(value) || !value.length || value.length > 40) return null;
  if (!value.every((x) => typeof x === "string" && x.trim() && x.length <= 2000)) return null;
  const lines = value.map((x: string) => x.trim());
  return lines.join("\n").length <= 16000 ? lines : null;
}
function record(x: unknown): Record<string, unknown> | null { return x !== null && typeof x === "object" && !Array.isArray(x) ? x as Record<string, unknown> : null; }
function evidence(x: Record<string, unknown>, lines: string[]) {
  const n = x.paragraph;
  const quote = meaningfulText(x.quote, 800);
  if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > lines.length || !quote) return null;
  if (!compact(lines[n - 1]).includes(compact(quote))) return null;
  return { paragraph: n, quote };
}
export function readingGuide(value: unknown, lines: string[]): ReadingGuide | null {
  const root = record(value);
  if (!root || !Array.isArray(root.ideas) || !root.ideas.length || root.ideas.length > 3) return null;
  const ideas: Evidence[] = [];
  for (const item of root.ideas) {
    const obj = record(item); if (!obj) return null;
    const source = evidence(obj, lines), idea = meaningfulText(obj.idea, 500);
    if (!source || !idea) return null;
    ideas.push({ ...source, idea });
  }
  const recall = record(root.recall); if (!recall) return null;
  const source = evidence(recall, lines), q = meaningfulText(recall.q, 300), a = meaningfulText(recall.a, 500);
  return source && q && a ? { ideas, recall: { ...source, q, a } } : null;
}
