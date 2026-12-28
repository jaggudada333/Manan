import { entries } from "idb-keyval";
import { isLang, type LangCode } from "@/lib/languages";
import { LIBRARY_KEY, type SavedBook, type SavedPage } from "./library";

export type BackupItem = {
  key: string;
  type: "json" | "blob";
  value: unknown;
};

export type MananBackup = {
  schema: "manan-local-backup";
  version: 1;
  created: number;
  items: BackupItem[];
};

export type PreparedRestore = {
  items: Map<string, unknown>;
  restoredKeyCount: number;
};

const MAX_BACKUP_BYTES = 80 * 1024 * 1024;
const MAX_ITEM_COUNT = 2_000;
const MAX_PHOTO_BYTES = 12 * 1024 * 1024;
const MAX_CLIP_BYTES = 12 * 1024 * 1024;
const MAX_TEXT_BYTES = 16 * 1024;
const MAX_BOOKS = 500;
const MAX_PAGES_PER_BOOK = 1_000;
const MAX_CARDS = 2_000;
const MAX_LOG_ENTRIES = 3_660;
const MAX_REFLECTION_LENGTH = 1_800;
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

const PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const CLIP_TYPES = new Set(["audio/webm", "audio/mp4", "audio/mpeg", "audio/wav", "audio/x-wav"]);
const CARD_KEY = "manan:cards";
const LOG_KEY = "manan:log";

function text(value: unknown): value is string {
  return typeof value === "string";
}

function finiteTimestamp(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 4102444800000;
}

function finiteCount(value: unknown, minimum: number, maximum: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= minimum && value <= maximum;
}

function plainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("A saved media item could not be read for export."));
    reader.readAsDataURL(blob);
  });
}

function decodeDataUrl(value: unknown, allowedTypes: Set<string>, maxBytes: number, label: string): Blob {
  if (!text(value)) throw new Error(`The backup contains an invalid ${label}.`);
  const match = /^data:([^;,]+);base64,([A-Za-z0-9+/]*={0,2})$/u.exec(value);
  if (!match) throw new Error(`The backup contains malformed or unsupported ${label} data.`);
  const type = match[1].toLowerCase();
  const encoded = match[2];
  if (!allowedTypes.has(type)) throw new Error(`The backup contains an unsupported ${label} media type.`);
  if (encoded.length > Math.ceil(maxBytes / 3) * 4 + 4) throw new Error(`The ${label} is too large.`);
  let binary: string;
  try {
    binary = atob(encoded);
  } catch {
    throw new Error(`The backup contains malformed base64 ${label} data.`);
  }
  if (binary.length < 1) throw new Error(`The backup contains an empty ${label}.`);
  if (binary.length > maxBytes) throw new Error(`The ${label} is too large.`);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type });
}

function rejectSecretKeys(value: unknown): void {
  if (!plainObject(value) && !Array.isArray(value)) return;
  if (Array.isArray(value)) {
    for (const item of value) rejectSecretKeys(item);
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    const normalized = key.toLowerCase();
    if (/^(authorization|authcookie|cookie|owner.?code|secret|api.?key|signed.?url|receipt|provider.?token|token)$/u.test(normalized)) {
      throw new Error("The backup contains excluded authentication or provider data.");
    }
    rejectSecretKeys(child);
  }
}

function validateBlock(value: unknown, label: string) {
  if (!plainObject(value)) throw new Error(`${label} is invalid.`);
  if (!text(value.id) || !ID_RE.test(value.id)) throw new Error(`${label} has an invalid paragraph ID.`);
  if (!text(value.text) || value.text.trim().length < 1 || value.text.length > 2_000) throw new Error(`${label} has invalid paragraph text.`);
  if (value.box !== null) {
    if (!Array.isArray(value.box) || value.box.length !== 4) throw new Error(`${label} has invalid bounding coordinates.`);
    const [x1, y1, x2, y2] = value.box;
    if (![x1, y1, x2, y2].every((n) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1)) {
      throw new Error(`${label} has invalid bounding coordinates.`);
    }
    if (x2 < x1 || y2 < y1) throw new Error(`${label} has invalid bounding coordinates.`);
  }
  return value;
}

function validateLibrary(value: unknown): SavedBook[] {
  if (!Array.isArray(value)) throw new Error("The backup library data is invalid.");
  if (value.length > MAX_BOOKS) throw new Error("The backup contains too many books.");
  const bookIds = new Set<string>();
  const pageIds = new Set<string>();
  for (const rawBook of value) {
    if (!plainObject(rawBook)) throw new Error("The backup contains an invalid book.");
    if (!text(rawBook.id) || !ID_RE.test(rawBook.id) || bookIds.has(rawBook.id)) throw new Error("The backup contains an invalid or duplicate book ID.");
    if (!text(rawBook.title) || !rawBook.title.trim() || rawBook.title.length > 120) throw new Error("The backup contains an invalid book name.");
    if (!isLang(rawBook.from) || !isLang(rawBook.to)) throw new Error("The backup contains an invalid language code.");
    if (!Array.isArray(rawBook.pages) || rawBook.pages.length > MAX_PAGES_PER_BOOK) throw new Error("The backup contains invalid pages.");
    if (!finiteTimestamp(rawBook.updated)) throw new Error("The backup contains an invalid book timestamp.");
    bookIds.add(rawBook.id);
    const pages = rawBook.pages as unknown[];
    if (rawBook.lastPage !== "" && (!text(rawBook.lastPage) || !ID_RE.test(rawBook.lastPage))) throw new Error("The backup contains an invalid resume page.");
    let lastSeen = "";
    for (let i = 0; i < pages.length; i++) {
      const page = pages[i];
      if (!plainObject(page)) throw new Error("The backup contains an invalid page.");
      if (!text(page.id) || !ID_RE.test(page.id) || pageIds.has(page.id)) throw new Error("The backup contains an invalid or duplicate page ID.");
      if (!finiteCount(page.number, 1, MAX_PAGES_PER_BOOK) || page.number !== i + 1) throw new Error("The backup contains invalid page numbers.");
      if (!finiteCount(page.revision, 1, 1_000_000) || typeof page.checked !== "boolean") throw new Error("The backup contains invalid page revision data.");
      if (page.step !== "read" && page.step !== "explain" && page.step !== "review") throw new Error("The backup contains an invalid reading step.");
      if (!Array.isArray(page.blocks) || page.blocks.length < 1 || page.blocks.length > 40) throw new Error("The backup contains invalid extracted text.");
      if (!Array.isArray(page.original) || page.original.length !== page.blocks.length || page.original.length > 40) throw new Error("The backup contains invalid original text.");
      if (!finiteCount(page.paragraph, 0, page.blocks.length - 1)) throw new Error("The backup contains an invalid reading paragraph.");
      if (!finiteTimestamp(page.created) || !finiteTimestamp(page.updated)) throw new Error("The backup contains invalid page timestamps.");
      let textLength = 0;
      for (let j = 0; j < page.blocks.length; j++) {
        validateBlock(page.blocks[j], `Page ${i + 1} paragraph ${j + 1}`);
        validateBlock(page.original[j], `Page ${i + 1} original paragraph ${j + 1}`);
        textLength += (page.blocks[j] as { text: string }).text.length;
      }
      if (textLength > MAX_TEXT_BYTES) throw new Error("The backup contains too much page text.");
      pageIds.add(page.id);
      lastSeen = page.id;
    }
    if (pages.length === 0) throw new Error("The backup contains a book without pages.");
    if (rawBook.lastPage !== "" && rawBook.lastPage !== lastSeen && !pages.some((p) => (p as SavedPage).id === rawBook.lastPage)) {
      throw new Error("The backup contains a lastPage reference outside the book.");
    }
  }
  return value as SavedBook[];
}

function validateCard(value: unknown): Record<string, unknown> {
  if (!plainObject(value)) throw new Error("The backup contains an invalid recall card.");
  if (!text(value.q) || !value.q.trim() || value.q.length > 500) throw new Error("The backup contains an invalid card question.");
  if (!text(value.a) || !value.a.trim() || value.a.length > 2_000) throw new Error("The backup contains an invalid card answer.");
  if (!text(value.book) || value.book.length > 120) throw new Error("The backup contains an invalid card book.");
  if (!isLang(value.from) || !isLang(value.to)) throw new Error("The backup contains an invalid card language.");
  if (value.kind !== undefined && value.kind !== "idea" && value.kind !== "word") throw new Error("The backup contains an invalid card type.");
  if (!finiteCount(value.step, 0, 4) || !finiteTimestamp(value.due) || !finiteTimestamp(value.made)) throw new Error("The backup contains invalid card scheduling.");
  if (value.id !== undefined && (!text(value.id) || !ID_RE.test(value.id))) throw new Error("The backup contains an invalid card ID.");
  const scoped = value.bookId !== undefined || value.pageId !== undefined || value.sourceRevision !== undefined;
  if (scoped) {
    if (!text(value.bookId) || !ID_RE.test(value.bookId) || !text(value.pageId) || !ID_RE.test(value.pageId)) throw new Error("The backup contains an invalid scoped card.");
    if (!finiteCount(value.sourceRevision, 1, 1_000_000)) throw new Error("The backup contains an invalid scoped card source revision.");
  }
  if (value.lastReview !== undefined) {
    if (!plainObject(value.lastReview) || !finiteCount(value.lastReview.level, 0, 3) || !finiteTimestamp(value.lastReview.at)) throw new Error("The backup contains invalid review history.");
  }
  return value;
}

function validateCards(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) throw new Error("The backup cards item must be an array.");
  if (value.length > MAX_CARDS) throw new Error("The backup contains too many recall cards.");
  const ids = new Set<string>();
  const cards = value.map(validateCard);
  for (const card of cards) {
    if (text(card.id)) {
      if (ids.has(card.id)) throw new Error("The backup contains duplicate card IDs.");
      ids.add(card.id);
    }
  }
  return cards;
}

function validateLog(value: unknown): Record<string, unknown> {
  if (!plainObject(value)) throw new Error("The backup reading log must be an object.");
  if (Object.keys(value).length > MAX_LOG_ENTRIES) throw new Error("The backup contains too many reading-log entries.");
  for (const [date, rawDay] of Object.entries(value)) {
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/u.test(date) || !plainObject(rawDay)) throw new Error("The backup contains an invalid reading-log entry.");
    if (!finiteCount(rawDay.pages, 0, 100_000) || !Array.isArray(rawDay.wpm) || rawDay.wpm.length > 1_000) throw new Error("The backup contains invalid reading statistics.");
    if (!rawDay.wpm.every((n) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 10_000)) throw new Error("The backup contains invalid fluency values.");
  }
  return value;
}

function parseReflectionKey(key: string): { bookId: string; pageId: string; revision: number; to: LangCode } | null {
  if (!key.startsWith("manan:page-reflection:v1:")) return null;
  const base = key.replace(/:(guide|clip|revision)$/u, "");
  const parts = base.split(":");
  if (parts.length !== 7) return null;
  const [, , , bookId, pageId, revisionText, to] = parts;
  const revision = Number(revisionText);
  if (!ID_RE.test(bookId) || !ID_RE.test(pageId) || !Number.isInteger(revision) || revision < 1 || !isLang(to)) return null;
  return { bookId, pageId, revision, to };
}

type LegacyReflection = { from: LangCode; to: LangCode; lines: string[] };

function parseLegacyReflectionKey(key: string): LegacyReflection | null {
  const prefix = "manan:reflection:v1:";
  if (!key.startsWith(prefix)) return null;
  const rest = key.slice(prefix.length);
  const firstColon = rest.indexOf(":");
  if (firstColon < 1) return null;
  const secondColon = rest.indexOf(":", firstColon + 1);
  if (secondColon < firstColon + 1) return null;
  const from = rest.slice(0, firstColon);
  const to = rest.slice(firstColon + 1, secondColon);
  const suffix = rest.slice(secondColon + 1);
  if (!isLang(from) || !isLang(to)) return null;
  let lines: unknown;
  try {
    lines = JSON.parse(suffix);
  } catch {
    return null;
  }
  if (!Array.isArray(lines) || lines.length < 1 || lines.length > 40) return null;
  if (!lines.every((line) => typeof line === "string" && line.trim().length > 0 && line.length <= 2_000)) return null;
  const textLength = lines.reduce((total, line) => total + line.length, 0);
  if (textLength > MAX_TEXT_BYTES) return null;
  return { from, to, lines: lines as string[] };
}

function legacyReflectionKey(key: string): boolean {
  return parseLegacyReflectionKey(key) !== null;
}

function validatePageReflectionKey(key: string, library: SavedBook[]) {
  const parsed = parseReflectionKey(key);
  if (!parsed) throw new Error("The backup contains an unsupported reflection key.");
  const book = library.find((b) => b.id === parsed.bookId);
  const page = book?.pages.find((p) => p.id === parsed.pageId);
  if (!book || !page || book.to !== parsed.to) throw new Error("The backup contains an unresolved reflection reference.");
  if (parsed.revision < 1 || parsed.revision > page.revision) throw new Error("The backup contains an invalid historical reflection revision.");
}

function validateGuide(value: unknown, library: SavedBook[], key: string) {
  if (!plainObject(value) || !text(value.note) || value.note.length > MAX_REFLECTION_LENGTH) throw new Error("The backup contains an invalid evidence guide.");
  if (!plainObject(value.guide)) throw new Error("The backup contains an invalid evidence guide.");
  const parsed = parseReflectionKey(key);
  if (!parsed) throw new Error("The backup contains an invalid evidence guide key.");
  const page = library.find((b) => b.id === parsed.bookId)?.pages.find((p) => p.id === parsed.pageId);
  if (!page) throw new Error("The backup contains an unresolved evidence guide.");
  const guide = value.guide;
  if (!Array.isArray(guide.ideas) || guide.ideas.length < 1 || guide.ideas.length > 3) throw new Error("The backup contains invalid evidence ideas.");
  if (!plainObject(guide.recall)) throw new Error("The backup contains an invalid recall guide.");
  const historical = parsed.revision !== page.revision;
  for (const idea of guide.ideas) {
    if (!plainObject(idea) || !text(idea.idea) || idea.idea.length > 500 || !text(idea.quote) || idea.quote.length > 800) throw new Error("The backup contains invalid evidence.");
    if (!finiteCount(idea.paragraph, 1, page.blocks.length)) throw new Error("The backup contains an invalid evidence paragraph.");
    if (!historical) {
      const quote = page.blocks[idea.paragraph - 1].text.replace(/\\s+/gu, " ").trim();
      if (!quote.includes(String(idea.quote).replace(/\\s+/gu, " ").trim())) throw new Error("The backup contains evidence that is not in the source page.");
    }
  }
  const recall = guide.recall;
  if (!text(recall.q) || recall.q.length > 300 || !text(recall.a) || recall.a.length > 500 || !text(recall.quote) || recall.quote.length > 800) throw new Error("The backup contains an invalid recall guide.");
  if (!finiteCount(recall.paragraph, 1, page.blocks.length)) throw new Error("The backup contains an invalid recall paragraph.");
  if (!historical) {
    const recallQuote = page.blocks[recall.paragraph - 1].text.replace(/\\s+/gu, " ").trim();
    if (!recallQuote.includes(recall.quote.replace(/\\s+/gu, " ").trim())) throw new Error("The backup contains recall evidence that is not in the source page.");
  }
}

export function validateBackup(value: unknown): MananBackup {
  prepareBackup(value);
  return value as MananBackup;
}

export function prepareBackup(value: unknown): PreparedRestore {
  if (!plainObject(value)) throw new Error("Choose a Manan backup file.");
  if (value.schema !== "manan-local-backup") throw new Error("This is not a Manan backup file.");
  if (value.version !== 1) throw new Error("This backup version is not supported.");
  if (!Array.isArray(value.items) || value.items.length < 1 || value.items.length > MAX_ITEM_COUNT) throw new Error("The backup is malformed or too large.");
  rejectSecretKeys(value);

  const keys = new Set<string>();
  const itemMap = new Map<string, unknown>();
  let library: SavedBook[] = [];
  const blobItems = new Map<string, Blob>();

  for (const rawItem of value.items) {
    if (!plainObject(rawItem)) throw new Error("The backup contains an invalid item.");
    if (!text(rawItem.key) || !ID_RE.test(rawItem.key.split(":").pop() ?? "") && !rawItem.key.startsWith("manan:")) throw new Error("The backup contains an invalid storage key.");
    if (keys.has(rawItem.key)) throw new Error("The backup contains duplicate storage keys.");
    keys.add(rawItem.key);
    if (rawItem.type !== "json" && rawItem.type !== "blob") throw new Error("The backup contains an unsupported item type.");
    if (!text(rawItem.key) || !rawItem.key.startsWith("manan:")) throw new Error("The backup contains an unsupported storage key.");
  }

  for (const rawItem of value.items as BackupItem[]) {
    const key = rawItem.key;
    if (key === LIBRARY_KEY) {
      if (rawItem.type !== "json") throw new Error("The library item must use JSON storage.");
      library = validateLibrary(rawItem.value);
      itemMap.set(key, library);
      continue;
    }
    if (key === CARD_KEY) {
      if (rawItem.type !== "json") throw new Error("The cards item must use JSON storage.");
      const cards = validateCards(rawItem.value);
      itemMap.set(key, cards);
      continue;
    }
    if (key === LOG_KEY) {
      if (rawItem.type !== "json") throw new Error("The reading log item must use JSON storage.");
      itemMap.set(key, validateLog(rawItem.value));
      continue;
    }
    const transport = /^manan:backup:photo:([A-Za-z0-9_-]{1,128}):([A-Za-z0-9_-]{1,128})$/u.exec(key);
    if (transport) {
      if (rawItem.type !== "blob") throw new Error("The backup photo transport item must use blob storage.");
      blobItems.set(key, decodeDataUrl(rawItem.value, PHOTO_TYPES, MAX_PHOTO_BYTES, "page photo"));
      continue;
    }
    const parsed = parseReflectionKey(key);
    if (parsed) {
      if (key.endsWith(":clip")) {
        if (rawItem.type !== "blob") throw new Error("A saved reflection recording must use blob storage.");
        itemMap.set(key, decodeDataUrl(rawItem.value, CLIP_TYPES, MAX_CLIP_BYTES, "reflection recording"));
        continue;
      }
      if (rawItem.type === "json") {
        if (key.endsWith(":guide")) {
          if (rawItem.value === null) continue;
          itemMap.set(key, rawItem.value);
          continue;
        }
        if (key.endsWith(":revision")) {
          if (!text(rawItem.value) || rawItem.value.length > MAX_REFLECTION_LENGTH) throw new Error("The backup contains an invalid revised reflection.");
          itemMap.set(key, rawItem.value);
          continue;
        }
        if (!key.endsWith(":guide") && !key.endsWith(":clip") && !key.endsWith(":revision")) {
          if (!text(rawItem.value) || rawItem.value.length > MAX_REFLECTION_LENGTH) throw new Error("The backup contains an invalid reflection.");
          itemMap.set(key, rawItem.value);
          continue;
        }
      }
      throw new Error("The backup contains an invalid reflection item.");
    }
    if (legacyReflectionKey(key)) {
      if (rawItem.type !== "json" || !text(rawItem.value) || rawItem.value.length > MAX_REFLECTION_LENGTH) throw new Error("The backup contains an invalid legacy reflection.");
      itemMap.set(key, rawItem.value);
      continue;
    }
    throw new Error("The backup contains an unsupported storage key.");
  }

  if (!itemMap.has(LIBRARY_KEY)) throw new Error("The backup does not contain a library item.");

  for (const [key] of itemMap) {
    if (key !== LIBRARY_KEY && key !== CARD_KEY && key !== LOG_KEY && !key.startsWith("manan:page-reflection:v1:") && !legacyReflectionKey(key)) {
      throw new Error("The backup contains an unsupported storage key.");
    }
  }

  for (const book of library) {
    for (const page of book.pages) {
      const transportKey = `manan:backup:photo:${book.id}:${page.id}`;
      const photo = blobItems.get(transportKey);
      if (!photo) throw new Error(`The backup is missing the photo for page ${page.number}.`);
      (page as SavedPage & { photo: Blob }).photo = photo;
    }
  }
  itemMap.set(LIBRARY_KEY, library);

  for (const key of itemMap.keys()) {
    if (key.startsWith("manan:page-reflection:v1:")) validatePageReflectionKey(key, library);
  }
  for (const [key, guideValue] of itemMap) {
    if (key.endsWith(":guide")) validateGuide(guideValue, library, key);
  }

  const cards = itemMap.get(CARD_KEY);
  if (cards) {
    for (const rawCard of cards as Record<string, unknown>[]) {
      if (rawCard.bookId !== undefined || rawCard.pageId !== undefined || rawCard.sourceRevision !== undefined) {
        const book = library.find((b) => b.id === rawCard.bookId);
        const page = book?.pages.find((p) => p.id === rawCard.pageId);
        if (!book || !page) throw new Error("The backup contains a recall card that does not belong to a saved page.");
        if (typeof rawCard.sourceRevision !== "number" || rawCard.sourceRevision < 1 || rawCard.sourceRevision > page.revision) {
          throw new Error("The backup contains an invalid historical recall revision.");
        }
      }
    }
  }

  return { items: itemMap, restoredKeyCount: itemMap.size };
}

export async function createBackup(): Promise<MananBackup> {
  const items: BackupItem[] = [];
  for (const [key, value] of await entries()) {
    if (typeof key !== "string" || !key.startsWith("manan:")) continue;
    if (key.startsWith("manan:backup:photo:")) continue;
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
    } else if (value !== undefined) {
      if (key.endsWith(":guide") && value === null) continue;
      items.push({ key, type: "json", value });
    }
  }
  return { schema: "manan-local-backup", version: 1, created: Date.now(), items };
}

export async function backupJson(): Promise<string> {
  const backup = await createBackup();
  prepareBackup(backup);
  const json = JSON.stringify(backup);
  if (new Blob([json]).size > MAX_BACKUP_BYTES) throw new Error("This backup is too large to export in the current format.");
  return json;
}

function openKeyvalTransaction(mode: IDBTransactionMode): Promise<{ db: IDBDatabase; tx: IDBTransaction; store: IDBObjectStore }> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("keyval-store");
    request.onerror = () => reject(request.error ?? new Error("Could not open browser storage."));
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains("keyval")) request.result.createObjectStore("keyval");
    };
    request.onsuccess = () => {
      const db = request.result;
      try {
        const tx = db.transaction("keyval", mode);
        resolve({ db, tx, store: tx.objectStore("keyval") });
      } catch (error) {
        db.close();
        reject(error);
      }
    };
  });
}

function stableLegacyCardId(card: Record<string, unknown>, index: number): string {
  const source = `${card.kind ?? "idea"}|${String(card.q)}|${String(card.a)}|${String(card.book)}|${String(card.from)}|${String(card.to)}|${index}`;
  let hash = 2166136261;
  for (let i = 0; i < source.length; i++) {
    hash ^= source.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `legacy-${(hash >>> 0).toString(16)}`;
}

function normalizeCards(cards: Record<string, unknown>[]): Record<string, unknown>[] {
  return cards.map((card, index) => text(card.id) ? card : { ...card, id: stableLegacyCardId(card, index) });
}

function runRestore(prepared: PreparedRestore, mode: "merge" | "replace"): Promise<{ restored: number }> {
  return new Promise((resolve, reject) => {
    let settled = false;
    openKeyvalTransaction("readwrite").then(({ db, tx, store }) => {
      tx.oncomplete = () => { db.close(); if (!settled) { settled = true; resolve({ restored: prepared.restoredKeyCount }); } };
      tx.onabort = () => { db.close(); if (!settled) { settled = true; reject(tx.error ?? new Error("The restore transaction was aborted.")); } };
      tx.onerror = () => { try { tx.abort(); } catch {} };

      const current = new Map<string, unknown>();
      let cursorRequest: IDBRequest<IDBCursorWithValue | null>;
      try {
        cursorRequest = store.openCursor();
      } catch {
        tx.abort();
        return;
      }
      cursorRequest.onerror = () => { try { tx.abort(); } catch {} };
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (cursor) {
          current.set(String(cursor.key), cursor.value);
          cursor.continue();
          return;
        }
        try {
          if (mode === "replace") {
            for (const key of current.keys()) {
              if (key.startsWith("manan:")) store.delete(key);
            }
          }

          const incomingLibrary = prepared.items.get(LIBRARY_KEY) as SavedBook[] | undefined;
          if (incomingLibrary) {
            if (mode === "merge") {
              const rawExisting = current.get(LIBRARY_KEY);
              const existing = Array.isArray(rawExisting) ? rawExisting as SavedBook[] : [];
              validateLibrary(existing);
              const existingBookIds = new Set(existing.map((b) => b.id));
              const existingPageIds = new Set(existing.flatMap((b) => b.pages.map((p) => p.id)));
              for (const book of incomingLibrary) {
                if (existingBookIds.has(book.id)) throw new Error("The backup has a book ID that conflicts with your library. Choose replace instead.");
                for (const page of book.pages) {
                  if (existingPageIds.has(page.id)) throw new Error("The backup has a page ID that conflicts with your library. Choose replace instead.");
                }
              }
              store.put([...existing, ...incomingLibrary], LIBRARY_KEY);
            } else {
              store.put(incomingLibrary, LIBRARY_KEY);
            }
          }

          const incomingCards = prepared.items.get(CARD_KEY);
          if (incomingCards) {
            const normalized = normalizeCards(incomingCards as Record<string, unknown>[]);
            if (mode === "merge") {
              const existing = Array.isArray(current.get(CARD_KEY)) ? current.get(CARD_KEY) as Record<string, unknown>[] : [];
              const existingIds = new Set(existing.map((card) => card.id).filter(Boolean));
              const merged = [...existing];
              for (const card of normalized) {
                if (!text(card.id) || !existingIds.has(card.id)) {
                  merged.push(card);
                  if (text(card.id)) existingIds.add(card.id);
                }
              }
              store.put(merged, CARD_KEY);
            } else {
              store.put(normalized, CARD_KEY);
            }
          }

          const incomingLog = prepared.items.get(LOG_KEY);
          if (incomingLog) {
            if (mode === "merge") {
              const existing = plainObject(current.get(LOG_KEY)) ? current.get(LOG_KEY) as Record<string, unknown> : {};
              store.put({ ...existing, ...(incomingLog as Record<string, unknown>) }, LOG_KEY);
            } else {
              store.put(incomingLog, LOG_KEY);
            }
          }

          for (const [key, value] of prepared.items) {
            if (key === LIBRARY_KEY || key === CARD_KEY || key === LOG_KEY) continue;
            if (mode === "merge" && current.has(key)) continue;
            store.put(value, key);
          }
        } catch (error) {
          try { tx.abort(); } catch {}
          db.close();
          if (!settled) { settled = true; reject(error instanceof Error ? error : new Error("The restore could not be completed.")); }
        }
      };
    }).catch((error) => {
      if (!settled) { settled = true; reject(error instanceof Error ? error : new Error("Could not open browser storage.")); }
    });
  });
}

export async function mergeBackup(backup: MananBackup): Promise<{ restored: number }> {
  const prepared = prepareBackup(backup);
  return runRestore(prepared, "merge");
}

export async function replaceBackup(backup: MananBackup): Promise<{ restored: number }> {
  const prepared = prepareBackup(backup);
  return runRestore(prepared, "replace");
}
