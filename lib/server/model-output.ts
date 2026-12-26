// Model JSON is untrusted, even when it parses successfully.
export function meaningfulText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const result = value.trim().slice(0, max).trim();
  if (!/[\p{L}\p{N}]/u.test(result)) return null;
  if (/^(?:null|undefined|n\/?a|none|todo|tbd|placeholder|\[(?:answer|question|text)\])$/i.test(result)) return null;
  return result;
}

export function recallCards(value: unknown): { q: string; a: string }[] {
  if (!Array.isArray(value)) return [];
  const cards: { q: string; a: string }[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const q = meaningfulText(item.q, 300);
    const a = meaningfulText(item.a, 500);
    if (q && a) cards.push({ q, a });
    if (cards.length === 3) break;
  }
  return cards;
}
