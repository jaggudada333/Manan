import { del, entries, get, update } from "idb-keyval";
import type { Block } from "@/app/api/page/route";
import type { LangCode } from "@/lib/languages";

export type ReadingStep = "read" | "explain" | "review";
export type SavedPage = { id: string; number: number; photo: Blob; blocks: Block[]; original: Block[]; revision: number; checked: boolean; step: ReadingStep; paragraph: number; created: number; updated: number };
export type SavedBook = { id: string; title: string; from: LangCode; to: LangCode; pages: SavedPage[]; lastPage: string; updated: number };
export const LIBRARY_KEY = "manan:library:v1";
export async function loadLibrary(): Promise<SavedBook[]> { return (await get<SavedBook[]>(LIBRARY_KEY)) ?? []; }

export async function renameBook(bookId: string, title: string): Promise<SavedBook> {
  const clean = title.trim().slice(0, 120);
  if (!clean) throw new Error("Enter a book name.");
  let result!: SavedBook;
  await update<SavedBook[]>(LIBRARY_KEY, (all = []) => {
    const book = all.find((item) => item.id === bookId);
    if (!book) throw new Error("This book is no longer in your library.");
    book.title = clean;
    book.updated = Date.now();
    result = book;
    return all;
  });
  return result;
}

export async function deletePage(bookId: string, pageId: string): Promise<SavedBook | null> {
  let result: SavedBook | null = null;
  await update<SavedBook[]>(LIBRARY_KEY, (all = []) => {
    const book = all.find((item) => item.id === bookId);
    if (!book) throw new Error("This book is no longer in your library.");
    const index = book.pages.findIndex((page) => page.id === pageId);
    if (index < 0) throw new Error("This page is no longer in the book.");
    book.pages.splice(index, 1);
    book.pages.forEach((page, i) => { page.number = i + 1; });
    if (!book.pages.length) {
      all.splice(all.findIndex((item) => item.id === bookId), 1);
      result = null;
    } else {
      if (book.lastPage === pageId) book.lastPage = book.pages[Math.min(index, book.pages.length - 1)].id;
      book.updated = Date.now();
      result = book;
    }
    return all;
  });
  await removeAssociatedData(bookId, pageId);
  return result;
}

export async function deleteBook(bookId: string): Promise<void> {
  await update<SavedBook[]>(LIBRARY_KEY, (all = []) => all.filter((book) => book.id !== bookId));
  await removeAssociatedData(bookId);
}

async function removeAssociatedData(bookId: string, pageId?: string) {
  for (const [key] of await entries()) {
    if (typeof key !== "string") continue;
    if (key.includes(`:${bookId}:`) && (!pageId || key.includes(`:${pageId}:`))) await del(key);
  }
  await update<import("./store").Card[]>( "manan:cards", (cards = []) =>
    pageId
      ? cards.filter((card) => !(card.bookId === bookId && card.pageId === pageId))
      : cards.filter((card) => card.bookId !== bookId),
  );
}

// idb-keyval.update serializes read/modify/write in one IndexedDB transaction.
export async function addPage(bookId: string | null, title: string, from: LangCode, to: LangCode, photo: Blob, blocks: Block[]): Promise<{ book: SavedBook; page: SavedPage }> {
  let result!: { book: SavedBook; page: SavedPage };
  await update<SavedBook[]>(LIBRARY_KEY, (all = []) => {
    let book = all.find((item) => item.id === bookId);
    if (bookId && !book) throw new Error("This book no longer exists. Choose another book.");
    if (!book) { book = { id: crypto.randomUUID(), title: title.trim().slice(0, 120) || "My book", from, to, pages: [], lastPage: "", updated: Date.now() }; all.push(book); }
    const now = Date.now();
    const page: SavedPage = { id: crypto.randomUUID(), number: book.pages.length + 1, photo, blocks, original: blocks, revision: 1, checked: false, step: "read", paragraph: 0, created: now, updated: now };
    book.pages.push(page); book.lastPage = page.id; book.updated = now; result = { book, page }; return all;
  });
  return result;
}
export async function updatePage(bookId: string, pageId: string, change: (page: SavedPage) => SavedPage): Promise<SavedPage> {
  let result!: SavedPage;
  await update<SavedBook[]>(LIBRARY_KEY, (all = []) => {
    const book = all.find((b) => b.id === bookId), i = book?.pages.findIndex((p) => p.id === pageId) ?? -1;
    if (!book || i < 0) throw new Error("Saved page is unavailable. Your current page is still open.");
    result = change(book.pages[i]); book.pages[i] = result; book.lastPage = pageId; book.updated = Date.now(); return all;
  });
  return result;
}
export function correctedBlocks(blocks: Block[], drafts: string[]): Block[] {
  if (!blocks.length || blocks.length > 40) throw new Error("Use a page with 1–40 paragraphs. Scan a smaller portion if this page is too long.");
  if (drafts.length !== blocks.length) throw new Error("Keep the paragraph structure unchanged.");
  const texts = drafts.map((t) => t.trim());
  if (texts.some((t) => !t || t.length > 2000) || texts.join("\n").length > 16000) throw new Error("Use 1–2,000 characters per paragraph and at most 16,000 characters per page.");
  return blocks.map((b, i) => ({ ...b, text: texts[i] }));
}
export function applyCorrection(page: SavedPage, drafts: string[]): SavedPage {
  const blocks = correctedBlocks(page.blocks, drafts);
  const changed = blocks.some((b, i) => b.text !== page.blocks[i].text);
  return { ...page, blocks, checked: true, revision: page.revision + (changed ? 1 : 0), step: changed ? "read" : page.step, paragraph: changed ? 0 : page.paragraph, updated: Date.now() };
}
export const reflectionKey = (bookId: string, page: SavedPage, to: string) => `manan:page-reflection:v1:${bookId}:${page.id}:${page.revision}:${to}`;
