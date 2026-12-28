import { del, entries, get, keys, set } from "idb-keyval";
import { isLang } from "@/lib/languages";
import { LIBRARY_KEY, type SavedBook } from "./library";

export type MananBackup = {
  schema: "manan-local-backup";
  version: 1;
  created: number;
  items: Array<{
    key: string;
    type: "json" | "blob";
    value: unknown;
  }>;
};

const MAX_BACKUP_BYTES = 80 * 1024 * 1024;
const MAX_ITEM_COUNT = 2_000;

function text(value: unknown): value is string {
  return typeof value === "string";
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("A saved page photo could not be read for export."));
    reader.readAsDataURL(blob);
  });
}

export async function createBackup(): Promise<MananBackup> {
  const items: MananBackup["items"] = [];
  for (const [key, value] of await entries()) {
    if (!text(key) || !key.startsWith("manan:")) continue;
    if (key === LIBRARY_KEY && Array.isArray(value)) {
      const library = value as SavedBook[];
      const withoutPhotos = library.map((book) => ({
        ...book,
        pages: book.pages.map((page) => ({ ...page, photo: undefined })),
      }));
      items.push({ key, type: "json", value: withoutPhotos });
      for (const book of library) {
        for (const page of book.pages) {
          if (page.photo instanceof Blob) {
            items.push({
              key: `manan:backup:photo:${book.id}:${page.id}`,
              type: "blob",
              value: await blobToDataUrl(page.photo),
            });
          }
        }
      }
      continue;
    }
    if (value instanceof Blob) {
      items.push({ key, type: "blob", value: await blobToDataUrl(value) });
    } else {
      items.push({ key, type: "json", value });
    }
  }
  return { schema: "manan-local-backup", version: 1, created: Date.now(), items };
}

export async function backupJson(): Promise<string> {
  const json = JSON.stringify(await createBackup());
  if (new Blob([json]).size > MAX_BACKUP_BYTES) throw new Error("This backup is too large to export in the current format.");
  return json;
}

function dataUrlToBlob(value: unknown): Blob {
  if (!text(value) || !/^data:[^;]+;base64,/i.test(value)) throw new Error("The backup contains an invalid saved photo.");
  const comma = value.indexOf(",");
  const meta = value.slice(5, comma).split(";")[0];
  const binary = atob(value.slice(comma + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: meta || "application/octet-stream" });
}

function validateLibrary(value: unknown): asserts value is SavedBook[] {
  if (!Array.isArray(value)) throw new Error("The backup library data is invalid.");
  if (value.length > 500) throw new Error("The backup contains too many books.");
  const bookIds = new Set<string>(), pageIds = new Set<string>();
  for (const book of value) {
    if (!book || typeof book !== "object" || !text(book.id) || !text(book.title) || !isLang(book.from) || !isLang(book.to) || !Array.isArray(book.pages)) throw new Error("The backup contains an invalid book.");
    if (bookIds.has(book.id)) throw new Error("The backup contains duplicate book IDs.");
    bookIds.add(book.id);
    if (book.pages.length > 1000) throw new Error("A book contains too many pages.");
    for (const page of book.pages) {
      if (!page || !text(page.id) || !Array.isArray(page.blocks) || !Array.isArray(page.original)) throw new Error("The backup contains an invalid page.");
      if (pageIds.has(page.id)) throw new Error("The backup contains duplicate page IDs.");
      pageIds.add(page.id);
      if (page.blocks.length > 40 || page.original.length > 40) throw new Error("A page contains too many paragraphs.");
      for (const block of [...page.blocks, ...page.original]) {
        if (!block || !text(block.id) || !text(block.text) || block.text.length > 2000) throw new Error("The backup contains invalid page text.");
        if (block.box !== null && !(Array.isArray(block.box) && block.box.length === 4)) throw new Error("The backup contains invalid paragraph coordinates.");
      }
    }
  }
}

export function validateBackup(value: unknown): MananBackup {
  if (!value || typeof value !== "object") throw new Error("Choose a Manan backup file.");
  const backup = value as Partial<MananBackup>;
  if (backup.schema !== "manan-local-backup") throw new Error("This is not a Manan backup file.");
  if (backup.version !== 1) throw new Error("This backup version is not supported.");
  if (!Array.isArray(backup.items) || backup.items.length > MAX_ITEM_COUNT) throw new Error("The backup is malformed or too large.");
  for (const item of backup.items) {
    if (!item || !text(item.key) || !item.key.startsWith("manan:") || (item.type !== "json" && item.type !== "blob")) throw new Error("The backup contains an unsupported item.");
  }
  const library = backup.items.find((item) => item.key === LIBRARY_KEY);
  if (library) validateLibrary(library.type === "json" ? library.value : null);
  return backup as MananBackup;
}

export async function mergeBackup(backup: MananBackup): Promise<{ restored: number }> {
  let restored = 0;
  const libraryItem = backup.items.find((item) => item.key === LIBRARY_KEY && item.type === "json");
  if (libraryItem) {
    const incoming = (libraryItem.value as SavedBook[]).map((book) => ({
      ...book,
      pages: book.pages.map((page) => {
        const photoItem = backup.items.find((item) => item.key === `manan:backup:photo:${book.id}:${page.id}`);
        return { ...page, photo: photoItem ? dataUrlToBlob(photoItem.value) : page.photo };
      }),
    }));
    const existing = ((await get<SavedBook[]>(LIBRARY_KEY)) ?? []) as SavedBook[];
    const existingBookIds = new Set(existing.map((book) => book.id));
    const existingPageIds = new Set(existing.flatMap((book) => book.pages.map((page) => page.id)));
    for (const book of incoming) {
      if (existingBookIds.has(book.id)) throw new Error("The backup has a book ID that conflicts with your library. Choose replace instead.");
      for (const page of book.pages) {
        if (existingPageIds.has(page.id)) throw new Error("The backup has a page ID that conflicts with your library. Choose replace instead.");
      }
    }
    await set(LIBRARY_KEY, [...existing, ...incoming]);
    restored++;
  }
  for (const item of backup.items) {
    if (item.key === LIBRARY_KEY) continue;
    if (item.key === "manan:cards" && item.type === "json") {
      const existing = ((await get<unknown[]>("manan:cards")) ?? []) as Array<{ id?: string }>;
      const incoming = item.value as Array<{ id?: string }>;
      const ids = new Set(existing.map((card) => card.id).filter(Boolean));
      await set("manan:cards", [...existing, ...incoming.filter((card) => !card.id || !ids.has(card.id))]);
      restored++;
      continue;
    }
    if (item.key === "manan:log" && item.type === "json") {
      const existing = ((await get<Record<string, unknown>>("manan:log")) ?? {}) as Record<string, unknown>;
      await set("manan:log", { ...existing, ...(item.value as Record<string, unknown>) });
      restored++;
      continue;
    }
    if (await get(item.key) !== undefined) continue;
    await set(item.key, item.type === "blob" ? dataUrlToBlob(item.value) : item.value);
    restored++;
  }
  return { restored };
}

export async function replaceBackup(backup: MananBackup): Promise<{ restored: number }> {
  const existing = await keys();
  for (const key of existing) {
    if (text(key) && key.startsWith("manan:")) await del(key);
  }
  return mergeBackup(backup);
}
