"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Footer } from "@/components/Footer";
import { Nav } from "@/components/Nav";
import { langName } from "@/lib/languages";
import { loadHistoricalReflection, type HistoricalReflection } from "@/lib/client/reader-data";

type ViewState =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "error" }
  | { status: "ready"; reflection: HistoricalReflection };

export default function HistoryPage() {
  const [view, setView] = useState<ViewState>({ status: "loading" });

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const bookId = params.get("book");
    const pageId = params.get("page");
    const key = params.get("key");
    const loading = bookId && pageId && key
      ? loadHistoricalReflection(bookId, pageId, key)
      : Promise.resolve(null);
    void loading
      .then((reflection) => {
        if (active) setView(reflection ? { status: "ready", reflection } : { status: "missing" });
      })
      .catch(() => {
        if (active) setView({ status: "error" });
      });
    return () => { active = false; };
  }, []);

  const reflection = view.status === "ready" ? view.reflection : null;

  return (
    <main className="min-h-screen">
      <Nav />
      <section className="mx-auto max-w-3xl px-6 pb-24 pt-10 md:px-12">
        <p className="label text-maroon">Saved reading · historical</p>
        <h1 className="display mt-4 text-[clamp(2.5rem,6vw,4.5rem)]">Earlier reflection</h1>
        {view.status === "loading" && <p role="status" className="mt-6">Opening the saved reflection…</p>}
        {view.status === "missing" && (
          <div role="status" className="mt-6 rounded-2xl border border-ink/15 p-5">
            <p>This historical reflection is unavailable. Its book, page, or saved text may have been deleted. Your current reading was not changed.</p>
            <Link href="/books" className="mt-4 inline-block text-maroon underline">Back to your books</Link>
          </div>
        )}
        {view.status === "error" && (
          <div role="alert" className="mt-6 rounded-2xl border border-maroon/30 bg-maroon/5 p-5">
            <p>Could not open this saved reflection. Check local browser storage and try again.</p>
            <Link href="/books" className="mt-4 inline-block text-maroon underline">Back to your books</Link>
          </div>
        )}
        {reflection && (
          <article className="mt-6 rounded-2xl border border-saffron/40 bg-saffron/10 p-5">
            <h2 className="font-serif text-2xl">{reflection.bookTitle} · Page {reflection.pageNumber}</h2>
            <p className="mt-2 text-sm text-muted">
              {langName(reflection.from)} → {langName(reflection.to)} · {reflection.kind === "reflection" ? "Reader reflection" : "Revised explanation"}
            </p>
            <p className="mt-4 rounded-full bg-paper/80 px-3 py-2 text-sm text-ink">
              Historical source · read-only · not current evidence
              {reflection.sourceRevision === null
                ? " · legacy source"
                : ` · source revision ${reflection.sourceRevision}; current revision ${reflection.currentRevision}`}
            </p>
            <blockquote className="mt-5 whitespace-pre-wrap border-l-2 border-maroon pl-4 text-lg leading-relaxed">{reflection.text}</blockquote>
            <Link
              href={`/read?book=${encodeURIComponent(reflection.bookId)}&page=${encodeURIComponent(reflection.pageId)}`}
              className="mt-6 inline-block rounded-full bg-ink px-5 py-3 font-medium text-paper"
            >
              Open current page
            </Link>
          </article>
        )}
      </section>
      <Footer />
    </main>
  );
}
