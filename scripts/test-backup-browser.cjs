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
      {
        key: `manan:page-reflection:v1:${bookId}:${pageId}:1:hi-IN:guide`,
        type: "json",
        value: {
          note: "The library helps children choose stories.",
          guide: {
            ideas: [{ idea: "The library helps children.", paragraph: 1, quote: "Children come in the morning." }],
            recall: { q: "When do children visit?", a: "In the morning.", paragraph: 1, quote: "Children come in the morning." },
          },
        },
      },
    ],
  };
}

async function setDb(page, values) {
  await page.evaluate(async (seed) => {
    const restoreMedia = (value) => {
      if (value && value.__blobType && typeof value.__blobBase64 === "string") {
        const binary = atob(value.__blobBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        return new Blob([bytes], { type: value.__blobType });
      }
      if (Array.isArray(value)) return value.map(restoreMedia);
      if (value && typeof value === "object") {
        const out = {};
        for (const [key, child] of Object.entries(value)) out[key] = restoreMedia(child);
        return out;
      }
      return value;
    };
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
        for (const [key, value] of Object.entries(seed)) store.put(restoreMedia(value), key);
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onabort = tx.onerror = () => reject(tx.error ?? new Error("Fixture seed failed"));
      };
      open.onerror = () => reject(open.error);
    });
  }, values);
}

async function snapshotDb(page) {
  return page.evaluate(async () => {
    const mediaSnapshot = async (value) => {
      if (value instanceof Blob) {
        const bytes = new Uint8Array(await value.arrayBuffer());
        let binary = "";
        for (const byte of bytes) binary += String.fromCharCode(byte);
        return { __blobType: value.type, __blobBytes: btoa(binary) };
      }
      if (Array.isArray(value)) {
        const out = [];
        for (const item of value) out.push(await mediaSnapshot(item));
        return out;
      }
      if (value && typeof value === "object") {
        const out = {};
        for (const [key, child] of Object.entries(value)) out[key] = await mediaSnapshot(child);
        return out;
      }
      return value;
    };
    return new Promise((resolve, reject) => {
      const open = indexedDB.open("keyval-store");
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction("keyval", "readonly");
        const store = tx.objectStore("keyval");
        const keys = store.getAllKeys();
        const values = store.getAll();
        tx.oncomplete = () => {
          (async () => {
            const result = {};
            for (let i = 0; i < keys.result.length; i++) {
              result[String(keys.result[i])] = await mediaSnapshot(values.result[i]);
            }
            db.close();
            resolve(result);
          })();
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

async function exportJson(page) {
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export backup" }).click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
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
        photo: { __blobType: "image/jpeg", __blobBase64: Buffer.from("existing-photo").toString("base64") },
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
    "manan:page-reflection:v1:existing-book:existing-page:1:hi-IN:guide": null,
    'manan:reflection:v1:mr-IN:hi-IN:["आमच्या गावात: एक वाचनालय.","शाळेनंतर बालक येतात: “पुस्तक”\\nयोग्य अर्थ"]': "समज: “Children”\\nदुसरी ओळ",
    "manan:page-reflection:v1:existing-book:existing-page:1:hi-IN:clip": { __blobType: "audio/webm", __blobBase64: Buffer.from("fixture-recording").toString("base64") },
    "unrelated:keep": { keep: true },
  };
  await setDb(page, existing);

  const exported = await exportJson(page);
  assert.equal(exported.items.some((item) => item.key.endsWith(":guide") && item.value === null), false);
  assert.equal(exported.items.some((item) => item.key.startsWith("manan:reflection:v1:mr-IN:hi-IN:")), true);

  const beforeInvalid = await snapshotDb(page);
  const nullCards = fixture("invalid-book", "invalid-page");
  nullCards.items.find((item) => item.key === "manan:cards").value = null;
  await upload(page, nullCards);
  await page.locator('p[role="alert"]').filter({ hasText: /cards|library|array/i }).waitFor();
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
  const malformedGuide = fixture("malformed-guide", "malformed-guide-page");
  malformedGuide.items.find((item) => item.key.endsWith(":guide")).value = { guide: { bad: true } };
  invalidCases.push(malformedGuide);
  const unsupportedKey = fixture("unsupported-key", "unsupported-key-page");
  unsupportedKey.items.push({ key: "manan:provider:receipt", type: "json", value: "excluded" });
  invalidCases.push(unsupportedKey);
  for (const invalid of invalidCases) {
    await upload(page, invalid);
    await page.locator('p[role="alert"]').waitFor();
    assert.deepEqual(await snapshotDb(page), beforeInvalid);
  }

  const malformedLate = fixture("late-book", "late-page");
  malformedLate.items.push({ key: "manan:cards", type: "json", value: [{ bad: true }] });
  await upload(page, malformedLate);
  await page.locator('p[role="alert"]').filter({ hasText: /duplicate|cards|item/i }).waitFor();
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
  await page.locator('p[role="alert"]').filter({ hasText: /Restoration did not complete.*conflict|Restoration did not complete.*existing|Restoration did not complete.*unchanged/i }).waitFor();
  const afterConflict = await snapshotDb(page);
  assert.equal(afterConflict["manan:library:v1"].length, 2);
  assert.equal(afterConflict["manan:cards"].length, 2);

  await setDb(page, existing);
  const beforeMergeFailure = await snapshotDb(page);
  await upload(page, fixture("merge-fail-book", "merge-fail-page"));
  await page.getByRole("button", { name: "Merge backup" }).waitFor();
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    let failed = false;
    IDBObjectStore.prototype.put = function (...args) {
      if (!failed && args[1] === "manan:library:v1") {
        failed = true;
        throw new DOMException("Fixture merge quota failure", "QuotaExceededError");
      }
      return original.apply(this, args);
    };
  });
  await page.getByRole("button", { name: "Merge backup" }).click();
  await page.locator('p[role="alert"]').filter({ hasText: /Restoration did not complete|unchanged/i }).waitFor();
  assert.deepEqual(await snapshotDb(page), beforeMergeFailure);
  assert.equal(await page.getByRole("status").filter({ hasText: /Backup restored/ }).count(), 0);

  await page.reload();
  await page.getByRole("heading", { name: "Your books, saved here." }).waitFor();
  await setDb(page, existing);
  const beforeAsyncMergeFailure = await snapshotDb(page);
  await upload(page, fixture("async-merge-book", "async-merge-page"));
  await page.getByRole("button", { name: "Merge backup" }).waitFor();
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const request = original.apply(this, args);
      if (args[1] === "manan:cards") request.onsuccess = () => request.transaction.abort();
      return request;
    };
  });
  await page.getByRole("button", { name: "Merge backup" }).click();
  await page.locator('p[role="alert"]').filter({ hasText: /Restoration did not complete|unchanged|aborted/i }).waitFor();
  assert.deepEqual(await snapshotDb(page), beforeAsyncMergeFailure);
  assert.equal(await page.getByRole("status").filter({ hasText: /Backup restored/ }).count(), 0);

  await page.reload();
  await page.getByRole("heading", { name: "Your books, saved here." }).waitFor();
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
  await page.locator('p[role="alert"]').filter({ hasText: /Restoration did not complete|unchanged/i }).waitFor();
  assert.deepEqual(await snapshotDb(page), beforeFailure);

  await page.reload();
  await page.getByRole("heading", { name: "Your books, saved here." }).waitFor();
  await setDb(page, existing);
  const beforeAsyncReplaceFailure = await snapshotDb(page);
  await upload(page, validReplace);
  await page.getByRole("button", { name: "Replace local library" }).waitFor();
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const request = original.apply(this, args);
      if (args[1] === "manan:cards") request.onsuccess = () => request.transaction.abort();
      return request;
    };
  });
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Replace local library" }).click();
  await page.locator('p[role="alert"]').filter({ hasText: /Restoration did not complete|unchanged|aborted/i }).waitFor();
  assert.deepEqual(await snapshotDb(page), beforeAsyncReplaceFailure);
  assert.equal(await page.getByRole("status").filter({ hasText: /Backup restored/ }).count(), 0);

  assert.deepEqual(errors, []);
  await browser.close();
  console.log("PASS: real IndexedDB merge/replace, malformed input, conflict and injected transaction rollback.");
})().catch((error) => {
  console.error("FAIL:", error);
  process.exit(1);
});
