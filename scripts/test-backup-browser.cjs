/* eslint-disable @typescript-eslint/no-require-imports -- Standalone optional Playwright runner. */
const { chromium } = require(process.env.MANAN_PLAYWRIGHT || "playwright");
const assert = require("node:assert/strict");

const base = process.env.MANAN_TEST_URL || "http://localhost:3000";

function photoData() {
  return `data:image/jpeg;base64,${Buffer.from("fixture-jpeg").toString("base64")}`;
}

function fixture(bookId = "import-book", pageId = "import-page") {
  return {
    schema: "manan-local-backup",
    version: 1,
    created: 1710000000000,
    items: [
      {
        key: "manan:library:v1",
        type: "json",
        value: [{
          id: bookId,
          title: "Imported reader",
          from: "mr-IN",
          to: "hi-IN",
          pages: [{
            id: pageId,
            number: 1,
            photo: undefined,
            blocks: [{ id: "p1", text: "Children come in the morning.", box: [0, 0.1, 1, 0.2] }],
            original: [{ id: "p1", text: "Children come in the morning.", box: [0, 0.1, 1, 0.2] }],
            revision: 1,
            checked: true,
            step: "read",
            paragraph: 0,
            created: 1710000000000,
            updated: 1710000000000,
          }],
          lastPage: pageId,
          updated: 1710000000000,
        }],
      },
      { key: `manan:backup:photo:${bookId}:${pageId}`, type: "blob", value: photoData() },
      {
        key: "manan:cards",
        type: "json",
        value: [{
          id: "card-import",
          q: "When do children visit?",
          a: "In the morning.",
          book: "Imported reader",
          from: "mr-IN",
          to: "hi-IN",
          step: 0,
          due: 1710086400000,
          made: 1710000000000,
          bookId,
          pageId,
          sourceRevision: 1,
        }],
      },
      { key: "manan:log", type: "json", value: { "2026-03-10": { pages: 1, wpm: [80] } } },
      { key: `manan:page-reflection:v1:${bookId}:${pageId}:1:hi-IN`, type: "json", value: "The library helps children choose stories." },
    ],
  };
}

async function setDb(page, values) {
  await page.evaluate(async (seed) => {
    await new Promise((resolve, reject) => {
      const open = indexedDB.open("keyval-store");
      open.onupgradeneeded = () => {
        if (!open.result.objectStoreNames.contains("keyval")) open.result.createObjectStore("keyval");
      };
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction("keyval", "readwrite");
        const store = tx.objectStore("keyval");
        store.clear();
        for (const [key, value] of Object.entries(seed)) store.put(value, key);
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onabort = tx.onerror = () => reject(tx.error ?? new Error("Fixture seed failed"));
      };
      open.onerror = () => reject(open.error);
    });
  }, values);
}

async function snapshotDb(page) {
  return page.evaluate(async () => {
    return new Promise((resolve, reject) => {
      const open = indexedDB.open("keyval-store");
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction("keyval", "readonly");
        const store = tx.objectStore("keyval");
        const keys = store.getAllKeys();
        const values = store.getAll();
        tx.oncomplete = () => {
          const result = {};
          for (let i = 0; i < keys.result.length; i++) {
            const key = String(keys.result[i]);
            const value = values.result[i];
            if (value instanceof Blob) result[key] = { blob: [value.type, value.size] };
            else result[key] = value;
          }
          db.close();
          resolve(result);
        };
        tx.onabort = tx.onerror = () => reject(tx.error ?? new Error("Snapshot failed"));
      };
      open.onerror = () => reject(open.error);
    });
  });
}

async function upload(page, backup, name = "fixture.json") {
  await page.locator('input[type="file"]').setInputFiles({
    name,
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backup)),
  });
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.MANAN_CHROMIUM ? { executablePath: process.env.MANAN_CHROMIUM } : {}),
  });
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${base}/books`);
  await page.getByRole("heading", { name: "Your books, saved here." }).waitFor();

  const existing = {
    "manan:library:v1": [{
      id: "existing-book",
      title: "Existing reader",
      from: "mr-IN",
      to: "hi-IN",
      pages: [{
        id: "existing-page",
        number: 1,
        photo: new Blob(["existing"], { type: "image/jpeg" }),
        blocks: [{ id: "p1", text: "Existing source text.", box: [0, 0, 1, 0.5] }],
        original: [{ id: "p1", text: "Existing source text.", box: [0, 0.1, 1, 0.5] }],
        revision: 1,
        checked: true,
        step: "read",
        paragraph: 0,
        created: 1700000000000,
        updated: 1700000000000,
      }],
      lastPage: "existing-page",
      updated: 1700000000000,
    }],
    "manan:cards": [{ id: "existing-card", q: "Existing?", a: "Yes.", book: "Existing", from: "mr-IN", to: "hi-IN", step: 0, due: 1710000000000, made: 1700000000000 }],
    "manan:log": { "2026-01-01": { pages: 1, wpm: [50] } },
    "unrelated:keep": { keep: true },
  };
  await setDb(page, existing);

  const beforeInvalid = await snapshotDb(page);
  const nullCards = fixture("invalid-book", "invalid-page");
  nullCards.items.find((item) => item.key === "manan:cards").value = null;
  await upload(page, nullCards);
  await page.getByRole("alert").filter({ hasText: /cards|library|array/i }).waitFor();
  assert.deepEqual(await snapshotDb(page), beforeInvalid);
  assert.equal(await page.getByRole("button", { name: "Merge backup" }).count(), 0);

  const invalidCases = [];
  const duplicateKey = fixture("duplicate-key", "duplicate-page");
  duplicateKey.items.push({ ...duplicateKey.items[0] });
  invalidCases.push(duplicateKey);
  const invalidLanguage = fixture("invalid-language", "invalid-language-page");
  invalidLanguage.items[0].value[0].from = "xx-IN";
  invalidCases.push(invalidLanguage);
  const missingPhoto = fixture("missing-photo", "missing-photo-page");
  missingPhoto.items = missingPhoto.items.filter((item) => !item.key.startsWith("manan:backup:photo:"));
  invalidCases.push(missingPhoto);
  const malformedPhoto = fixture("bad-photo", "bad-photo-page");
  malformedPhoto.items.find((item) => item.key.startsWith("manan:backup:photo:")).value = "data:image/jpeg;base64,%%%";
  invalidCases.push(malformedPhoto);
  const unsupported = fixture("unsupported", "unsupported-page");
  unsupported.version = 2;
  invalidCases.push(unsupported);
  for (const invalid of invalidCases) {
    await upload(page, invalid);
    await page.locator('p[role="alert"]').waitFor();
    assert.deepEqual(await snapshotDb(page), beforeInvalid);
  }

  const malformedLate = fixture("late-book", "late-page");
  malformedLate.items.push({ key: "manan:cards", type: "json", value: [{ bad: true }] });
  await upload(page, malformedLate);
  await page.getByRole("alert").filter({ hasText: /duplicate|cards|item/i }).waitFor();
  assert.deepEqual(await snapshotDb(page), beforeInvalid);

  const validMerge = fixture("merge-book", "merge-page");
  await upload(page, validMerge);
  await page.getByRole("button", { name: "Merge backup" }).waitFor();
  await page.getByRole("button", { name: "Merge backup" }).click();
  await page.getByRole("status").filter({ hasText: /Backup restored/ }).waitFor();
  const merged = await snapshotDb(page);
  assert.equal(merged["unrelated:keep"].keep, true);
  assert.equal(merged["manan:library:v1"].length, 2);
  assert.equal(merged["manan:cards"].length, 2);
  assert.equal(Object.keys(merged).some((key) => key.startsWith("manan:backup:photo:")), false);

  await upload(page, validMerge);
  await page.getByRole("button", { name: "Merge backup" }).waitFor();
  await page.getByRole("button", { name: "Merge backup" }).click();
  await page.getByRole("alert").filter({ hasText: /conflict|existing|unchanged/i }).waitFor();
  const afterConflict = await snapshotDb(page);
  assert.equal(afterConflict["manan:library:v1"].length, 2);
  assert.equal(afterConflict["manan:cards"].length, 2);

  await setDb(page, existing);
  const validReplace = fixture("replace-book", "replace-page");
  await upload(page, validReplace);
  await page.getByRole("button", { name: "Replace local library" }).waitFor();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Replace local library" }).click();
  await page.getByRole("status").filter({ hasText: /Backup restored/ }).waitFor();
  const replaced = await snapshotDb(page);
  assert.equal(replaced["unrelated:keep"].keep, true);
  assert.equal(replaced["manan:library:v1"].length, 1);
  assert.equal(replaced["manan:library:v1"][0].id, "replace-book");
  assert.equal(replaced["manan:cards"][0].id, "card-import");

  await setDb(page, existing);
  const beforeFailure = await snapshotDb(page);
  await upload(page, validReplace);
  await page.getByRole("button", { name: "Replace local library" }).waitFor();
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    let failed = false;
    IDBObjectStore.prototype.put = function (...args) {
      if (!failed && args[1] === "manan:library:v1") {
        failed = true;
        throw new DOMException("Fixture quota failure", "QuotaExceededError");
      }
      return original.apply(this, args);
    };
  });
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Replace local library" }).click();
  await page.getByRole("alert").filter({ hasText: /Restoration did not complete|unchanged/i }).waitFor();
  assert.deepEqual(await snapshotDb(page), beforeFailure);

  assert.deepEqual(errors, []);
  await browser.close();
  console.log("PASS: real IndexedDB merge/replace, malformed input, conflict and injected transaction rollback.");
})().catch((error) => {
  console.error("FAIL:", error);
  process.exit(1);
});
