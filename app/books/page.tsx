"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Footer } from "@/components/Footer";
import { Nav } from "@/components/Nav";
import { langName } from "@/lib/languages";
import { deleteBook, deletePage, loadLibrary, renameBook, type SavedBook } from "@/lib/client/library";
import { backupJson, mergeBackup, replaceBackup, validateBackup, type MananBackup } from "@/lib/client/backup";

export default function BooksPage() {
  const [books, setBooks] = useState<SavedBook[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [storage, setStorage] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [pending, setPending] = useState<MananBackup | null>(null);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function refresh() {
    setBooks(await loadLibrary());
  }

  useEffect(() => {
    void loadLibrary()
      .then((items) => { setBooks(items); setReady(true); })
      .catch(() => { setReady(true); setError("Could not open this browser library."); });
    void navigator.storage?.estimate?.().then((info) => {
      if (info.usage === undefined || info.quota === undefined) { setStorage("Storage usage is unavailable in this browser."); return; }
      const used = info.usage / 1024 / 1024;
      setStorage(`Approx. ${used < 1 ? "<1" : used.toFixed(1)} MB used of ${(info.quota / 1024 / 1024).toFixed(0)} MB browser allowance.`);
    }).catch(() => setStorage("Storage usage is unavailable in this browser."));
  }, []);

  async function exportBackup() {
    setError("");
    setStatus("");
    try {
      const json = await backupJson();
      const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `manan-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatus("Backup downloaded. It can contain photos, reflections and reading material.");
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function chooseFile(file: File) {
    setPending(null);
    setError("");
    setStatus("");
    if (file.size > 80 * 1024 * 1024) { setError("This backup is larger than 80 MB and was not imported."); return; }
    try {
      const text = await file.text();
      const value = validateBackup(JSON.parse(text));
      setPending(value);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function restore(mode: "merge" | "replace") {
    if (!pending || restoreBusy) return;
    if (mode === "replace" && !window.confirm("Replace this browser library? The current Manan local data will be overwritten.")) return;
    setRestoreBusy(true);
    setError("");
    setStatus("");
    try {
      const result = mode === "merge" ? await mergeBackup(pending) : await replaceBackup(pending);
      setPending(null);
      await refresh();
      setStatus(`Backup restored. ${result.restored} local items restored.`);
    } catch (err) {
      setError(`Restoration did not complete. Existing Manan data remains unchanged. ${(err as Error).message}`);
    } finally {
      setRestoreBusy(false);
    }
  }

  return (
    <main className="min-h-screen">
      <Nav />
      <section className="mx-auto max-w-5xl px-6 pb-24 pt-10 md:px-12">
        <p className="label text-maroon">Your library</p>
        <h1 className="display mt-4 text-[clamp(2.8rem,7vw,5rem)]">Your books, saved here.</h1>
        <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-ink/70">Rename books, manage pages or make a versioned local backup. Backups contain reading material and saved photos, but never owner codes or provider credentials.</p>
        <p className="mt-3 text-sm text-muted">{storage}</p>

        <div className="mt-10 flex flex-wrap gap-3">
          <button disabled={restoreBusy} onClick={exportBackup} className="rounded-full bg-ink px-5 py-3 font-medium text-paper disabled:opacity-50">Export backup</button>
          <input ref={fileRef} type="file" accept=".json,application/json" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file) void chooseFile(file); event.target.value = ""; }} />
          <button disabled={restoreBusy} onClick={() => fileRef.current?.click()} className="rounded-full border border-ink/20 px-5 py-3 disabled:opacity-50">Restore backup</button>
          <Link href="/read" className="rounded-full border border-ink/20 px-5 py-3">Add or resume reading</Link>
        </div>

        {pending && (
          <div role="alert" className="mt-6 rounded-2xl border border-maroon/30 bg-maroon/5 p-5">
            <p className="font-serif text-xl">How should this backup be restored?</p>
            <p className="mt-2 text-sm text-ink/70">Merge keeps existing books when IDs do not conflict. Replace deletes the current Manan local library after your confirmation.</p>
            <div className="mt-4 flex gap-3">
              <button disabled={restoreBusy} onClick={() => void restore("merge")} className="rounded-full bg-ink px-5 py-3 text-paper disabled:opacity-50">{restoreBusy ? "Restoring…" : "Merge backup"}</button>
              <button disabled={restoreBusy} onClick={() => void restore("replace")} className="rounded-full border border-maroon px-5 py-3 text-maroon disabled:opacity-50">{restoreBusy ? "Restoring…" : "Replace local library"}</button>
              <button disabled={restoreBusy} onClick={() => setPending(null)} className="px-3 py-2 text-sm underline disabled:opacity-50">Cancel</button>
            </div>
          </div>
        )}

        {status && <p role="status" className="mt-5 text-sm text-ink/70">{status}</p>}
        {error && <p role="alert" className="mt-5 text-sm text-maroon">{error}</p>}

        <div className="mt-10">
          {!ready ? <p role="status">Opening your library…</p> : books.length === 0 ? (
            <div className="rounded-2xl border border-ink/15 p-6"><p className="font-serif text-2xl">No saved books yet.</p><Link href="/read" className="mt-4 inline-block text-maroon underline">Start reading</Link></div>
          ) : books.map((book) => (
            <article key={book.id} className="mt-5 rounded-2xl border border-ink/15 p-5">
              {renaming === book.id ? (
                <div className="flex flex-wrap gap-3">
                  <label className="sr-only" htmlFor={`rename-${book.id}`}>Book name</label>
                  <input id={`rename-${book.id}`} value={name} maxLength={120} onChange={(event) => setName(event.target.value)} className="min-w-64 flex-1 rounded-xl border border-ink/20 p-3" />
                  <button disabled={restoreBusy} onClick={async () => { try { await renameBook(book.id, name); setRenaming(null); await refresh(); } catch (err) { setError((err as Error).message); } }} className="rounded-full bg-ink px-4 py-2 text-paper disabled:opacity-50">Save name</button>
                  <button disabled={restoreBusy} onClick={() => setRenaming(null)} className="text-sm underline disabled:opacity-50">Cancel</button>
                </div>
              ) : (
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div><h2 className="font-serif text-3xl">{book.title}</h2><p className="mt-2 text-sm text-muted">{book.pages.length} {book.pages.length === 1 ? "page" : "pages"} · {langName(book.from)} → {langName(book.to)}</p></div>
                  <button disabled={restoreBusy} onClick={() => { setRenaming(book.id); setName(book.title); }} className="text-sm text-maroon underline disabled:opacity-50">Rename</button>
                </div>
              )}
              <div className="mt-5 grid gap-3">
                {book.pages.map((page) => (
                  <div key={page.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-ink/10 pt-3">
                    <div><p className="font-medium">Page {page.number}{page.id === book.lastPage ? " · resume point" : ""}</p><p className="text-xs text-muted">{page.checked ? "Text checked" : "Text still needs checking"} · {page.step}</p></div>
                    <div className="flex gap-3">
                      <Link href={`/read?book=${encodeURIComponent(book.id)}&page=${encodeURIComponent(page.id)}`} className="text-sm text-maroon underline">Resume page</Link>
                      <button disabled={restoreBusy} onClick={async () => { if (!window.confirm(`Delete page ${page.number} and its associated notes, evidence and recall cards?`)) return; try { await deletePage(book.id, page.id); await refresh(); setStatus(`Page ${page.number} deleted.`); } catch (err) { setError((err as Error).message); } }} className="text-sm underline disabled:opacity-50">Delete page</button>
                    </div>
                  </div>
                ))}
              </div>
              <button disabled={restoreBusy} onClick={async () => { if (!window.confirm(`Delete “${book.title}” and every page and associated local note? This cannot be undone.`)) return; try { await deleteBook(book.id); await refresh(); setStatus(`${book.title} deleted. Provider-side private conversations are not deleted.`); } catch (err) { setError((err as Error).message); } }} className="mt-5 text-sm text-maroon underline disabled:opacity-50">Delete book</button>
            </article>
          ))}
        </div>
      </section>
      <Footer />
    </main>
  );
}
