"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { loadResumeOverview, type ResumeOverview } from "@/lib/client/reader-data";
import type { SavedBook, SavedPage } from "@/lib/client/library";
import { langName } from "@/lib/languages";

export function ResumeCard({ book, page }: { book: SavedBook; page: SavedPage }) {
  const [overview, setOverview] = useState<ResumeOverview | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    loadResumeOverview(book, page)
      .then((result) => { if (active) setOverview(result); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [book, page]);

  return (
    <section aria-label={`Continue ${book.title}`} className="mt-5 rounded-2xl border border-maroon/25 bg-maroon/5 p-5">
      <p className="label text-maroon">Return to reading</p>
      <h3 className="mt-2 font-serif text-2xl">{book.title}</h3>
      <p className="mt-2 text-sm text-muted">
        Page {page.number} · {page.step} · {langName(book.from)} → {langName(book.to)}
      </p>
      {overview?.explanation && (
        <div className="mt-4">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Your latest saved explanation</p>
          <p className="mt-1 break-words text-sm">{overview.explanation}</p>
        </div>
      )}
      {overview?.quote && (
        <blockquote className="mt-4 break-words border-l-2 border-saffron pl-3 font-deva text-sm">
          <span className="mb-1 block font-sans text-xs text-muted">Saved quote from this page</span>
          {overview.quote}
        </blockquote>
      )}
      {overview?.question ? (
        <div className="mt-4 rounded-xl bg-paper/80 p-3">
          <p className="text-xs font-medium uppercase tracking-wide text-maroon">
            {overview.questionTiming === "due" ? "Due recall question" : "Early practice"}
          </p>
          <p className="mt-1 break-words font-medium">{overview.question.q}</p>
        </div>
      ) : overview && (
        <p className="mt-4 text-sm text-muted">No recall question is saved for this book yet. You can keep one after reading.</p>
      )}
      {failed && <p role="status" className="mt-4 text-sm text-muted">Saved notes are unavailable right now. Your page can still be reopened.</p>}
      {!overview && !failed && <p role="status" className="mt-4 text-sm text-muted">Opening saved reading details…</p>}
      <div className="mt-5 flex flex-wrap gap-3">
        <Link href={`/read?book=${encodeURIComponent(book.id)}&page=${encodeURIComponent(page.id)}`} className="rounded-full bg-ink px-5 py-3 font-medium text-paper hover:bg-maroon">
          Continue reading
        </Link>
        <Link href={`/recall?book=${encodeURIComponent(book.id)}`} className="rounded-full border border-ink/20 px-5 py-3 font-medium hover:border-maroon hover:text-maroon">
          Review
        </Link>
      </div>
    </section>
  );
}
