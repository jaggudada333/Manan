import { entries, get } from "idb-keyval";
import { readingGuide } from "@/lib/reading-guide";
import { isLang } from "@/lib/languages";
import { loadLibrary, reflectionKey, type SavedBook, type SavedPage } from "./library";
import { loadCards, type Card } from "./store";

export type ResumeOverview = {
  explanation: string;
  quote: string;
  question: Card | null;
  questionTiming: "due" | "early" | null;
};

export type LocalSearchResult = {
  id: string;
  bookId: string | null;
  pageId: string | null;
  bookTitle: string;
  pageLabel: string;
  kind: "page" | "vocabulary" | "reflection" | "revised explanation";
  excerpt: string;
  historical: boolean;
  href: string;
};

export type HistoricalReflection = {
  bookId: string;
  pageId: string;
  bookTitle: string;
  pageNumber: number;
  from: string;
  to: string;
  kind: "reflection" | "revised explanation";
  text: string;
  sourceRevision: number | null;
  currentRevision: number;
};

const REFLECTION_PREFIX = "manan:page-reflection:v1:";
const LEGACY_PREFIX = "manan:reflection:v1:";

function excerpt(text: string, query: string): string {
  const index = text.toLocaleLowerCase().indexOf(query.toLocaleLowerCase());
  if (index < 0 || text.length <= 150) return text.slice(0, 150);
  const start = Math.max(0, index - 55);
  const end = Math.min(text.length, index + query.length + 75);
  return `${start ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`;
}

function matches(text: string, query: string): boolean {
  return text.toLocaleLowerCase().includes(query.toLocaleLowerCase());
}

function pageHref(bookId: string | null, pageId: string | null): string {
  if (!bookId || !pageId) return bookId ? `/recall?book=${encodeURIComponent(bookId)}` : "/recall";
  return `/read?book=${encodeURIComponent(bookId)}&page=${encodeURIComponent(pageId)}`;
}

function historicalHref(bookId: string, pageId: string, key: string): string {
  return `/history?book=${encodeURIComponent(bookId)}&page=${encodeURIComponent(pageId)}&key=${encodeURIComponent(key)}`;
}

export async function loadHistoricalReflection(bookId: string, pageId: string, key: string): Promise<HistoricalReflection | null> {
  const [books, value] = await Promise.all([loadLibrary(), get(key)]);
  const book = books.find((item) => item.id === bookId);
  const page = book?.pages.find((item) => item.id === pageId);
  if (!book || !page || typeof value !== "string") return null;

  const parsed = parsePageReflectionKey(key);
  if (parsed) {
    if (parsed.bookId !== bookId || parsed.pageId !== pageId || parsed.to !== book.to || parsed.revision >= page.revision) return null;
    return {
      bookId, pageId, bookTitle: book.title, pageNumber: page.number, from: book.from, to: book.to,
      kind: parsed.kind, text: value, sourceRevision: parsed.revision, currentRevision: page.revision,
    };
  }

  const legacy = parseLegacyReflectionKey(key);
  if (!legacy || legacy.from !== book.from || legacy.to !== book.to) return null;
  const current = JSON.stringify(page.blocks.map((block) => block.text)) === JSON.stringify(legacy.lines);
  const original = JSON.stringify(page.original.map((block) => block.text)) === JSON.stringify(legacy.lines);
  if (!original || current) return null;
  return {
    bookId, pageId, bookTitle: book.title, pageNumber: page.number, from: book.from, to: book.to,
    kind: "reflection", text: value, sourceRevision: null, currentRevision: page.revision,
  };
}

export async function loadResumeOverview(book: SavedBook, page: SavedPage): Promise<ResumeOverview> {
  const key = reflectionKey(book.id, page, book.to);
  const [note, revised, cached, allCards] = await Promise.all([
    get(key),
    get(`${key}:revision`),
    get(`${key}:guide`),
    loadCards(),
  ]);
  const savedNote = typeof note === "string" ? note : "";
  const cachedGuide = cached && typeof cached === "object" ? cached as { note?: unknown; guide?: unknown } : null;
  const validGuide = cachedGuide?.note === savedNote
    ? readingGuide(cachedGuide.guide, page.blocks.map((block) => block.text))
    : null;
  const bookCards = allCards
    .filter((card) => card.bookId === book.id)
    .sort((a, b) => a.due - b.due);
  const due = bookCards.find((card) => card.due <= Date.now()) ?? null;
  const question = due ?? bookCards[0] ?? null;

  return {
    explanation: typeof revised === "string" && revised.trim() ? revised : savedNote,
    quote: validGuide?.ideas[0]?.quote ?? validGuide?.recall.quote ?? "",
    question,
    questionTiming: question ? due ? "due" : "early" : null,
  };
}

function parsePageReflectionKey(key: string) {
  if (!key.startsWith(REFLECTION_PREFIX)) return null;
  const parts = key.slice(REFLECTION_PREFIX.length).split(":");
  const suffix = parts.at(-1);
  const isRevision = suffix === "revision";
  if (isRevision) parts.pop();
  if (parts.length !== 4) return null;
  const [bookId, pageId, revisionText, to] = parts;
  const revision = Number(revisionText);
  if (!bookId || !pageId || !Number.isInteger(revision) || revision < 1 || !isLang(to)) return null;
  return { bookId, pageId, revision, to, kind: isRevision ? "revised explanation" as const : "reflection" as const };
}

function parseLegacyReflectionKey(key: string) {
  if (!key.startsWith(LEGACY_PREFIX)) return null;
  const rest = key.slice(LEGACY_PREFIX.length);
  const first = rest.indexOf(":");
  const second = rest.indexOf(":", first + 1);
  if (first < 1 || second < 0) return null;
  const from = rest.slice(0, first);
  const to = rest.slice(first + 1, second);
  if (!isLang(from) || !isLang(to)) return null;
  try {
    const lines: unknown = JSON.parse(rest.slice(second + 1));
    if (!Array.isArray(lines) || !lines.every((line) => typeof line === "string")) return null;
    return { from, to, lines: lines as string[] };
  } catch {
    return null;
  }
}

export async function searchLocalLibrary(books: SavedBook[], rawQuery: string): Promise<LocalSearchResult[]> {
  const query = rawQuery.trim();
  if (!query) return [];
  const results: LocalSearchResult[] = [];
  const add = (result: LocalSearchResult) => {
    if (results.length < 60) results.push(result);
  };
  const pages = new Map<string, { book: SavedBook; page: SavedPage }>();

  for (const book of books) {
    for (const page of book.pages) {
      pages.set(`${book.id}:${page.id}`, { book, page });
      for (const block of page.blocks) {
        if (matches(block.text, query)) {
          add({
            id: `page:${book.id}:${page.id}:${block.id}`,
            bookId: book.id,
            pageId: page.id,
            bookTitle: book.title,
            pageLabel: `Page ${page.number} · source text`,
            kind: "page",
            excerpt: excerpt(block.text, query),
            historical: false,
            href: pageHref(book.id, page.id),
          });
        }
      }
    }
  }

  const cards = await loadCards();
  for (const card of cards) {
    if (card.kind !== "word" || !matches(`${card.q}\n${card.a}`, query)) continue;
    const book = card.bookId ? books.find((item) => item.id === card.bookId) : undefined;
    const page = book && card.pageId ? book.pages.find((item) => item.id === card.pageId) : undefined;
    add({
      id: `word:${card.id}`,
      bookId: book?.id ?? null,
      pageId: page?.id ?? null,
      bookTitle: book?.title ?? card.book,
      pageLabel: page ? `Page ${page.number} · saved vocabulary` : "Saved vocabulary · older card without a page link",
      kind: "vocabulary",
      excerpt: excerpt(`${card.q} — ${card.a}`, query),
      historical: false,
      href: pageHref(book?.id ?? null, page?.id ?? null),
    });
  }

  for (const [rawKey, value] of await entries()) {
    if (typeof rawKey !== "string" || typeof value !== "string" || !matches(value, query)) continue;
    const parsed = parsePageReflectionKey(rawKey);
    if (parsed) {
      const owner = pages.get(`${parsed.bookId}:${parsed.pageId}`);
      if (!owner || owner.book.to !== parsed.to || parsed.revision > owner.page.revision) continue;
      add({
        id: `note:${rawKey}`,
        bookId: owner.book.id,
        pageId: owner.page.id,
        bookTitle: owner.book.title,
        pageLabel: `Page ${owner.page.number} · ${parsed.kind}${parsed.revision === owner.page.revision ? "" : ` · historical revision ${parsed.revision}`}`,
        kind: parsed.kind,
        excerpt: excerpt(value, query),
        historical: parsed.revision !== owner.page.revision,
        href: parsed.revision !== owner.page.revision
          ? historicalHref(owner.book.id, owner.page.id, rawKey)
          : pageHref(owner.book.id, owner.page.id),
      });
      continue;
    }
    const legacy = parseLegacyReflectionKey(rawKey);
    if (!legacy) continue;
    const candidates = books.flatMap((book) => book.from === legacy.from && book.to === legacy.to
      ? book.pages.flatMap((page) => {
        const current = JSON.stringify(page.blocks.map((block) => block.text)) === JSON.stringify(legacy.lines);
        const original = JSON.stringify(page.original.map((block) => block.text)) === JSON.stringify(legacy.lines);
        return current || original ? [{ book, page, historical: !current && original }] : [];
      })
      : []);
    if (candidates.length !== 1) continue;
    const { book, page, historical } = candidates[0];
    add({
      id: `legacy:${rawKey}`,
      bookId: book.id,
      pageId: page.id,
      bookTitle: book.title,
      pageLabel: `Page ${page.number} · older reflection${historical ? " · historical source" : ""}`,
      kind: "reflection",
      excerpt: excerpt(value, query),
      historical,
      href: historical ? historicalHref(book.id, page.id, rawKey) : pageHref(book.id, page.id),
    });
  }
  return results;
}
