import { get, set, update } from "idb-keyval";

export type Card = {
  id: string;
  kind?: "idea" | "word"; // a word card: q is the word, a its meaning
  q: string;
  a: string;
  book: string;
  from: string;
  to: string;
  step: number; // index into GAPS
  due: number; // epoch ms
  made: number;
  bookId?: string;
  pageId?: string;
  sourceRevision?: number;
  lastReview?: { level: number; at: number }; // Only an actual recorded review, never inferred from scheduling.
};

// Days until the next recall, growing as the reader remembers more.
const GAPS = [1, 3, 7, 16, 35];
const KEY = "manan:cards";

export async function loadCards(): Promise<Card[]> {
  const cards = ((await get(KEY)) as Card[] | undefined) ?? [];
  const scoped = cards.some((c) => c.bookId && c.pageId);
  if (!scoped) return cards; // Existing unscoped cards remain compatible.
  const { loadLibrary } = await import("./library");
  const books = await loadLibrary();
  return cards.filter((c) => !c.bookId || !c.pageId || books.find((b) => b.id === c.bookId)?.pages.some((p) => p.id === c.pageId && p.revision === c.sourceRevision));
}

export async function addCards(cards: Omit<Card, "id" | "step" | "due" | "made">[]) {
  const now = Date.now();
  await update<Card[]>(KEY, (all = []) => {
    for (const c of cards) {
      if (all.some((old) => old.bookId === c.bookId && old.pageId === c.pageId && old.sourceRevision === c.sourceRevision && old.book === c.book && old.from === c.from && old.to === c.to && old.kind === c.kind && old.q === c.q && old.a === c.a)) continue;
      all.push({ ...c, id: crypto.randomUUID(), step: 0, due: now + GAPS[0] * DAY, made: now });
    }
    return all;
  });
  return loadCards();
}

// Moves a card along the schedule after a recall graded 0 to 3. Returns days until it comes back.
export async function review(id: string, level: number): Promise<number> {
  if (!Number.isInteger(level) || level < 0 || level > 3) throw new Error("Invalid recall assessment.");
  if (!(await loadCards()).some((c) => c.id === id)) return 0;
  let days = 0;
  await update<Card[]>(KEY, (all = []) => {
    const card = all.find((c) => c.id === id);
    if (!card) return all;
    card.step = level >= 2 ? Math.min(card.step + (level === 3 ? 2 : 1), GAPS.length - 1) : 0;
    days = level === 0 ? 1 : GAPS[card.step];
    card.due = Date.now() + days * DAY; card.lastReview = { level, at: Date.now() };
    return all;
  });
  return days;
}

// Saves a looked-up word so recall can ask about it later. Ignores words already saved.
export async function addWord(w: { word: string; meaning: string; book: string; from: string; to: string; bookId?: string; pageId?: string; sourceRevision?: number }) {
  let added = false;
  await update<Card[]>(KEY, (all = []) => {
    if (all.some((c) => c.kind === "word" && c.q === w.word && c.from === w.from && c.to === w.to && c.bookId === w.bookId && c.pageId === w.pageId && c.sourceRevision === w.sourceRevision)) return all;
    const now = Date.now(); added = true;
    all.push({ id: crypto.randomUUID(), kind: "word", q: w.word, a: w.meaning, book: w.book, from: w.from, to: w.to, bookId: w.bookId, pageId: w.pageId, sourceRevision: w.sourceRevision, step: 0, due: now + DAY, made: now });
    return all;
  });
  return added;
}

export async function dueCards(): Promise<Card[]> {
  const now = Date.now();
  return (await loadCards()).filter((c) => c.due <= now).sort((a, b) => a.due - b.due);
}

export const DAY = 24 * 60 * 60 * 1000;

// ---- Reading log: pages per day and read-along fluency, for the streak and the fluency chart.

export type Day = { pages: number; wpm: number[] };
const LOG = "manan:log";

export const dayKey = (t = Date.now()) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export async function loadLog(): Promise<Record<string, Day>> {
  return ((await get(LOG)) as Record<string, Day> | undefined) ?? {};
}

async function touch(change: (d: Day) => void) {
  const log = await loadLog();
  const key = dayKey();
  const day = log[key] ?? { pages: 0, wpm: [] };
  change(day);
  log[key] = day;
  await set(LOG, log);
}

export const logPage = () => touch((d) => void (d.pages += 1));
export const logFluency = (wpm: number) => touch((d) => void d.wpm.push(Math.round(wpm)));

// Days in a row, ending today or yesterday, with at least one page read.
export function streak(log: Record<string, Day>) {
  let n = 0;
  let t = Date.now();
  if (!log[dayKey(t)]?.pages) t -= DAY;
  while (log[dayKey(t)]?.pages) {
    n++;
    t -= DAY;
  }
  return n;
}
