"use client";

import { useRef, useState } from "react";
import { post } from "@/lib/client/api";
import type { LangCode } from "@/lib/languages";
import type { Block } from "@/app/api/page/route";

type Props = {
  bookId: string | null;
  pageId: string | null;
  revision: number | null;
  blocks: Block[];
  initialParagraph: number | null;
  from: LangCode;
  to: LangCode;
};

type Answer = { context: string; prompt: string; text: string };
type Failure = { context: string; message: string };

export default function ParagraphHelp({
  bookId,
  pageId,
  revision,
  blocks,
  initialParagraph,
  from,
  to,
}: Props) {
  const [selected, setSelected] = useState(() => Math.min(Math.max(initialParagraph ?? 0, 0), blocks.length - 1));
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [pending, setPending] = useState(false);
  const cache = useRef(new Map<string, string>());
  const inFlight = useRef(new Set<string>());
  const block = blocks[selected];

  if (!block) return null;

  function sourceKey() {
    return JSON.stringify([bookId, pageId, revision, block.id, selected, block.text, from, to]);
  }

  function answerKey(action: "explain" | "question", prompt: string) {
    return JSON.stringify([sourceKey(), action, prompt]);
  }

  async function request(action: "explain" | "question", rawPrompt: string) {
    const prompt = rawPrompt.trim();
    if (!prompt || inFlight.current.size > 0) return;
    const key = answerKey(action, prompt);
    const cached = cache.current.get(key);
    if (cached) {
      setAnswer({ context: sourceKey(), prompt, text: cached });
      setFailure(null);
      return;
    }

    inFlight.current.add(key);
    setPending(true);
    setAnswer(null);
    setFailure(null);
    try {
      const result = await post<{ answer: string }>("/api/ask", {
        question: prompt,
        lines: [block.text],
        from,
        to,
      });
      cache.current.set(key, result.answer);
      setAnswer({ context: sourceKey(), prompt, text: result.answer });
    } catch (error) {
      setFailure({ context: sourceKey(), message: error instanceof Error ? error.message : "Could not get an explanation. Try again." });
    } finally {
      inFlight.current.delete(key);
      setPending(false);
    }
  }

  const context = sourceKey();

  return (
    <section aria-label="Paragraph-focused help" className="rounded-2xl border border-ink/15 bg-paper p-5">
      <h2 className="font-serif text-2xl">Understand one paragraph</h2>
      <p className="mt-1 text-sm text-muted">Choose a paragraph, then ask for help with its current text.</p>
      <div role="group" aria-label="Choose a paragraph" className="mt-3 flex flex-wrap gap-2">
        {blocks.map((item, index) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={selected === index}
            onClick={() => setSelected(index)}
            className={`rounded-full border border-ink/20 px-3 py-2 text-sm ${selected === index ? "bg-ink text-paper" : ""}`}
          >
            Paragraph {index + 1}
          </button>
        ))}
      </div>
      <blockquote className="mt-4 border-l-2 border-saffron pl-3 font-deva text-lg leading-relaxed" aria-label="Selected source paragraph">
        {block.text}
      </blockquote>
      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={() => void request("explain", "Explain this paragraph simply in plain language.")}
          className="rounded-full bg-maroon px-4 py-2 text-sm font-medium text-paper disabled:opacity-50"
        >
          {pending ? "Preparing…" : "Explain simply"}
        </button>
      </div>
      <label className="mt-4 block text-sm font-medium" htmlFor="paragraph-question">Your question about this paragraph</label>
      <div className="mt-2 flex flex-wrap gap-2">
        <input
          id="paragraph-question"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          maxLength={400}
          className="min-w-0 flex-1 rounded-xl border border-ink/20 bg-paper px-3 py-2"
        />
        <button
          type="button"
          disabled={pending || !question.trim()}
          onClick={() => void request("question", question)}
          className="rounded-full border border-ink/20 px-4 py-2 text-sm font-medium disabled:opacity-50"
        >
          Ask about this paragraph
        </button>
      </div>
      {pending && <p role="status" className="mt-3 text-sm text-muted">Preparing an answer from this paragraph…</p>}
      {failure && failure.context === context && <p role="alert" className="mt-3 text-sm text-maroon">{failure.message}</p>}
      {answer && answer.context === context && (
        <div role="region" aria-label="Generated paragraph explanation, not your saved reflection" className="mt-4 rounded-xl bg-saffron/10 p-4">
          <p className="text-xs font-medium text-maroon">{answer.prompt === "Explain this paragraph simply in plain language." ? "Simple explanation" : `Answer to: ${answer.prompt}`} · generated help, not your saved reflection</p>
          <blockquote className="mt-2 border-l-2 border-saffron pl-3 font-deva text-sm">{block.text}</blockquote>
          <p className="mt-3 leading-relaxed">{answer.text}</p>
        </div>
      )}
    </section>
  );
}
