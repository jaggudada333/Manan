"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { HoldToTalk } from "@/components/HoldToTalk";
import { Nav } from "@/components/Nav";
import { ReadingStats } from "@/components/ReadingStats";
import { post } from "@/lib/client/api";
import { DAY, dueCards, loadCards, review, type Card } from "@/lib/client/store";
import { say, stopVoice, transcribe, unlockAudio } from "@/lib/client/voice";

type Result = { recognised: string | null; answer: string; level: number; days: number };

const VERDICT = ["Not this time", "A little", "Mostly there", "Got it"];

export default function RecallPage() {
  const [bookFilter, setBookFilter] = useState<string | null>(null);
  const [all, setAll] = useState<Card[] | null>(null);
  const [queue, setQueue] = useState<Card[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recognised, setRecognised] = useState<string | null>(null);
  const [answerText, setAnswerText] = useState("");
  const [practice, setPractice] = useState(false);
  const [nextIn, setNextIn] = useState<{ days: number; book: string } | null>(null);
  const grading = useRef(false);

  useEffect(() => {
    Promise.all([loadCards(), dueCards()]).then(([cards, due]) => {
      const filter = new URLSearchParams(window.location.search).get("book");
      setBookFilter(filter);
      if (filter) { cards = cards.filter((c) => c.bookId === filter); due = due.filter((c) => c.bookId === filter); }
      setAll(cards);
      setQueue(due);
      const now = Date.now();
      const soon = cards.filter((c) => c.due > now).sort((a, b) => a.due - b.due)[0];
      if (soon) setNextIn({ days: Math.max(1, Math.round((soon.due - now) / DAY)), book: soon.book });
    });
    return () => stopVoice();
  }, []);

  const card = queue[0];

  async function answer(clip: Blob) {
    if (!card || busy) return;
    setBusy(true);
    setError(null);
    try {
      const said = await transcribe(clip, card.to);
      setRecognised(said);
      setAnswerText(said);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function checkAnswer() {
    if (!card || grading.current) return;
    const submitted = answerText.trim();
    if (!submitted) {
      setError("Write an answer or record one before checking it.");
      return;
    }
    grading.current = true;
    setBusy(true);
    setError(null);
    try {
      const question = card.kind === "word" ? `What does the word "${card.q}" mean?` : card.q;
      const { level } = await post<{ level: number }>("/api/grade", { question, model: card.a, answer: submitted });
      const days = practice ? 0 : await review(card.id, level);
      setResult({ recognised, answer: submitted, level, days });
      if (level < 3) say(card.a, card.to).catch(() => {});
    } catch (e) {
      setError((e as Error).message);
    } finally {
      grading.current = false;
      setBusy(false);
    }
  }

  function next() {
    stopVoice();
    setResult(null);
    setError(null);
    setRecognised(null);
    setAnswerText("");
    setQueue((q) => q.slice(1));
  }

  function practiseAll() {
    setPractice(true);
    setResult(null);
    setError(null);
    setRecognised(null);
    setAnswerText("");
    setQueue([...(all ?? [])].sort(() => Math.random() - 0.5).slice(0, 5));
  }

  return (
    <main className="grain min-h-screen">
      <Nav />
      <section className="mx-auto flex max-w-xl flex-col gap-8 px-5 pb-20 pt-10 md:pt-16">
        <h1 className="font-serif text-5xl leading-[1.05] tracking-tight">
          What do you remember<span className="text-maroon">?</span>
        </h1>
        {bookFilter && <p className="text-sm text-muted">Reviewing this book only. <Link href="/recall" className="text-maroon underline">All books and older cards</Link> · <Link href="/read" className="text-maroon underline">Back to your books</Link></p>}
        <ReadingStats />

        {all === null ? null : !card ? (
          <div className="flex flex-col gap-4 rounded-2xl border border-ink/15 p-6">
            {all.length === 0 ? (
              <>
                <p className="font-serif text-2xl">Nothing kept yet.</p>
                <p className="text-muted">Read a page and press “Keep this page”. Manan will ask you about it the next day.</p>
                <Link href="/read" className="self-start rounded-full bg-maroon px-5 py-3 font-medium text-paper">
                  Read a page
                </Link>
              </>
            ) : (
              <>
                <p className="font-serif text-2xl">You&apos;re done for today.</p>
                {nextIn && (
                  <p className="text-muted">
                    Next question in {nextIn.days} {nextIn.days === 1 ? "day" : "days"}, from {nextIn.book}.
                  </p>
                )}
                <button onClick={practiseAll} className="self-start rounded-full border border-ink/20 px-5 py-3 hover:border-maroon hover:text-maroon">
                  Practise anyway
                </button>
              </>
            )}
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={card.id}
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -30 }}
              className="flex flex-col gap-6"
            >
              <div className="rounded-3xl bg-ink p-6 text-paper shadow-2xl shadow-ink/30">
                <p className="text-xs uppercase tracking-widest text-paper/50">
                  {card.book} · {queue.length} left
                </p>
                {card.kind === "word" ? (
                  <>
                    <p className="mt-3 text-paper/60">What does this word mean?</p>
                    <p className="mt-1 font-deva text-5xl">{card.q}</p>
                  </>
                ) : (
                  <p className="mt-3 font-serif text-2xl leading-snug">{card.q}</p>
                )}
                <button
                  onClick={() => {
                    unlockAudio();
                    say(card.q, card.kind === "word" ? card.from : card.to).catch((e) => setError(e.message));
                  }}
                  className="mt-4 text-sm text-saffron hover:underline"
                >
                  {card.kind === "word" ? "Hear the word" : "Hear the question"}
                </button>
              </div>

              {result ? (
                <div className="flex flex-col gap-3 rounded-2xl border border-ink/15 p-5">
                  {result.recognised !== null && (
                    <>
                      <p className="text-sm text-muted">Recognised transcript</p>
                      <p>{result.recognised || "No words were recognised."}</p>
                    </>
                  )}
                  <p className="text-sm text-muted">Answer checked</p>
                  <p>{result.answer}</p>
                  <div className="flex items-center gap-2">
                    {[0, 1, 2, 3].map((i) => (
                      <span key={i} className={`h-2 flex-1 rounded-full ${i <= result.level ? "bg-maroon" : "bg-ink/10"}`} />
                    ))}
                  </div>
                  <p className="font-serif text-xl">{VERDICT[result.level]}</p>
                  {result.level < 3 && <p className="text-muted">{card.a}</p>}
                  {!practice && (
                    <p className="text-sm text-muted">
                      Back in {result.days} {result.days === 1 ? "day" : "days"}.
                    </p>
                  )}
                  <button onClick={next} className="self-start rounded-full bg-maroon px-5 py-3 font-medium text-paper">
                    Next
                  </button>
                </div>
              ) : (
                <>
                  <HoldToTalk label="Hold and answer out loud" busy={busy} onClip={answer} onError={setError} className="self-center" />
                  {recognised !== null && (
                    <div className="rounded-2xl border border-ink/15 p-5">
                      <p className="text-sm font-medium">Recognised transcript</p>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{recognised || "No words were recognised. Type an answer or record again."}</p>
                    </div>
                  )}
                  <label className="text-sm font-medium">
                    Your answer
                    <textarea
                      aria-label="Your answer"
                      value={answerText}
                      disabled={busy}
                      onChange={(event) => setAnswerText(event.target.value)}
                      maxLength={800}
                      rows={4}
                      placeholder="Type an answer, or record one above."
                      className="mt-2 w-full rounded-xl border border-ink/20 bg-paper p-3"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void checkAnswer()}
                    className="self-start rounded-full bg-maroon px-5 py-3 font-medium text-paper disabled:opacity-50"
                  >
                    {busy ? "Checking…" : "Check my answer"}
                  </button>
                </>
              )}
              {error && <p role="alert" className="rounded-xl bg-maroon/10 px-4 py-3 text-maroon">{error}</p>}
            </motion.div>
          </AnimatePresence>
        )}
      </section>
    </main>
  );
}
