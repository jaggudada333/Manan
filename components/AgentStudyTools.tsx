"use client";

import { useEffect, useRef, useState } from "react";
import { post, reply } from "@/lib/client/api";
import { loadCards, type Card } from "@/lib/client/store";
import { TeachbackSession } from "@/lib/client/teachback";
import { linesFrom } from "@/lib/agent-stream";
import type { TeachbackLine } from "@/lib/agent-input";
import type { LangCode } from "@/lib/languages";

type FileItem = { id: string; name: string };
type ReviewStatus = { text: string; files: FileItem[]; state: string };
export function AgentStudyTools({ lines, to, book, note, storageKey, disabled, onBegin, onBusyChange, source = {} }: { lines: string[]; to: LangCode; book: string; note: string; storageKey: string; disabled: boolean; onBegin: () => void; onBusyChange: (busy: boolean) => void; source?: { bookId?: string; pageId?: string; sourceRevision?: number } }) {
  const [access, setAccess] = useState({ enabled: false, unlocked: false, ready: false });
  const [code, setCode] = useState(""), [error, setError] = useState("");
  const [authBusy, setAuthBusy] = useState(false), [voiceState, setVoiceState] = useState("Stopped"), [voiceLive, setVoiceLive] = useState(false), [muted, setMuted] = useState(false);
  const [transcript, setTranscript] = useState<TeachbackLine[]>([]), [audioHeard, setAudioHeard] = useState(false);
  const [cards, setCards] = useState<Card[]>([]), [selected, setSelected] = useState<string[]>([]);
  const [includeNote, setIncludeNote] = useState(false), [includeTalk, setIncludeTalk] = useState(false), [document, setDocument] = useState(false);
  const [reviewBusy, setReviewBusy] = useState(false), [reviewText, setReviewText] = useState(""), [receipt, setReceipt] = useState(""), [files, setFiles] = useState<FileItem[]>([]), [status, setStatus] = useState("");
  const [download, setDownload] = useState<{ id: string; url: string } | null>(null), [checking, setChecking] = useState(false);
  const [reviewPending, setReviewPending] = useState(false);
  const mounted = useRef(true), operation = useRef(false), voice = useRef<TeachbackSession | null>(null), request = useRef<AbortController | null>(null);
  const savedKey = `${storageKey}:cowork`;
  useEffect(() => {
    mounted.current = true;
    void fetch("/api/agents/access").then(reply<{ enabled: boolean; unlocked: boolean }>).then((value) => { if (mounted.current) setAccess({ ...value, ready: true }); }).catch(() => { if (mounted.current) setAccess({ enabled: false, unlocked: false, ready: true }); });
    void loadCards().then((all) => { if (mounted.current) setCards(all.filter((card) => (source.bookId ? card.bookId === source.bookId : card.book === book) && card.to === to).slice(-12).reverse()); }).catch(() => {});
    void Promise.resolve().then(() => { if (mounted.current) { try { const saved = sessionStorage.getItem(savedKey) || ""; setReceipt(saved); setReviewPending(!!saved); } catch {} } });
    const stop = () => { void voice.current?.stop(); };
    const hide = () => { if (window.document.hidden) stop(); };
    window.addEventListener("pagehide", stop); window.addEventListener("manan:stop-speech", stop); window.document.addEventListener("visibilitychange", hide);
    return () => { mounted.current = false; request.current?.abort(); void voice.current?.stop(); window.removeEventListener("pagehide", stop); window.removeEventListener("manan:stop-speech", stop); window.document.removeEventListener("visibilitychange", hide); };
  }, [book, to, savedKey, source.bookId]);
  async function unlock(event: React.FormEvent) {
    event.preventDefault(); setAuthBusy(true); setError("");
    try { await post("/api/agents/access", { code }); setCode(""); if (mounted.current) setAccess({ enabled: true, unlocked: true, ready: true }); }
    catch (err) { if (mounted.current) setError((err as Error).message); }
    finally { if (mounted.current) setAuthBusy(false); }
  }
  async function lock() {
    await voice.current?.stop(); request.current?.abort();
    try { await fetch("/api/agents/access", { method: "DELETE" }); } catch {}
    setAccess((value) => ({ ...value, unlocked: false })); setReceipt(""); setReviewPending(false); setReviewText(""); setFiles([]); setDownload(null);
    try { sessionStorage.removeItem(savedKey); } catch {}
  }
  async function startVoice() {
    if (operation.current || disabled) return;
    onBegin(); window.document.querySelectorAll("audio").forEach((player) => player.pause());
    operation.current = true; onBusyChange(true); setVoiceLive(true); setError(""); setTranscript([]); setMuted(false); setAudioHeard(false);
    const session = new TeachbackSession({
      state: (value) => { if (mounted.current) { setVoiceState(value); if (value === "Stopped") { setVoiceLive(false); operation.current = false; onBusyChange(false); } } },
      transcript: (role, text) => { if (mounted.current) setTranscript((all) => [...all, { role: role === "user" ? "reader" : "agent", text }].slice(-12)); },
      error: (value) => { if (mounted.current) setError(value); }, audio: () => { if (mounted.current) setAudioHeard(true); },
    });
    voice.current = session; await session.start({ lines, to, book });
  }
  async function checkReview(value = receipt) {
    if (!value) return; setChecking(true); setError("");
    try {
      const data = await post<ReviewStatus>("/api/agents/review/status", { receipt: value });
      if (mounted.current) { if (data.text) setReviewText(data.text); setFiles(data.files); setReviewPending(data.state === "processing"); setStatus(data.state === "processing" ? "Your existing review is still being prepared." : data.state === "empty" ? "No completed answer was found yet. Check again before starting another review." : "Existing review loaded. No new generation was started."); }
    } catch (err) { if (mounted.current) setError((err as Error).message); }
    finally { if (mounted.current) setChecking(false); }
  }
  async function generateReview() {
    if (operation.current || disabled || reviewPending) return;
    operation.current = true; onBusyChange(true); setReviewBusy(true); setError(""); setReviewText(""); setFiles([]); setDownload(null); setStatus("Preparing your review…");
    const controller = new AbortController(); request.current = controller; let newReceipt = "";
    try {
      const talk: TeachbackLine[] = []; let size = 0;
      if (includeTalk) for (const line of transcript.slice(-8)) { const text = line.text.slice(0, Math.min(800, 3000 - size)); if (!text) break; talk.push({ role: line.role, text }); size += text.length; }
      const response = await fetch("/api/agents/review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requestId: crypto.randomUUID(), lines, to, book, note: includeNote ? note : "", recall: cards.filter((card) => selected.includes(card.id)).map((card) => ({ q: card.q.slice(0, 400), a: card.a.slice(0, 800), level: card.lastReview?.level ?? null })), teachback: talk, document }), signal: controller.signal });
      if (!response.ok) await reply(response);
      if (!response.body) throw new Error("The review connection did not open.");
      for await (const line of linesFrom(response.body)) {
        if (!line || !mounted.current) continue;
        const event = JSON.parse(line);
        if (event.type === "receipt") { newReceipt = event.receipt; setReceipt(newReceipt); setReviewPending(true); try { sessionStorage.setItem(savedKey, newReceipt); } catch {} }
        else if (event.type === "text") setReviewText((text) => (text + event.text).slice(0, 24000));
        else if (event.type === "file") setFiles((all) => [...all.filter((file) => file.id !== event.id), { id: event.id, name: event.name }]);
        else if (event.type === "error") throw new Error(event.message);
        else if (event.type === "done") setStatus("Review completed. Compare its claims with the source page.");
      }
      if (newReceipt && mounted.current) await checkReview(newReceipt);
    } catch (err) { if (mounted.current) { setError((err as Error).name === "AbortError" ? "Stopped waiting. Cowork may still finish; use Check existing review before generating again." : (err as Error).message); setStatus(""); } }
    finally { operation.current = false; if (mounted.current) { setReviewBusy(false); onBusyChange(false); } }
  }
  function saveBriefReview() {
    if (!reviewText || reviewBusy || reviewPending || checking) return;
    const blob = new Blob([`Manan reading review\n${book || "Untitled page"}\n\n${reviewText}\n`], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob), link = window.document.createElement("a");
    link.href = url; link.download = "manan-reading-review.txt";
    window.document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function prepareDownload(file: FileItem) {
    setError(""); setChecking(true);
    try { const data = await post<{ url: string }>("/api/agents/review/download", { receipt, file: file.id }); if (mounted.current) setDownload({ id: file.id, url: data.url }); }
    catch (err) { if (mounted.current) setError((err as Error).message); }
    finally { if (mounted.current) setChecking(false); }
  }
  const button = "rounded-full border border-ink/20 px-4 py-2 text-sm disabled:opacity-50";
  return <section id="page-study" tabIndex={-1} aria-label="Private study tools" className="scroll-mt-24 mt-5 rounded-xl border border-ink/20 bg-paper p-4">
    <h3 className="font-serif text-xl">A conversation, then a plan</h3>
    <p className="mt-2 text-sm text-muted">Explain this page out loud. Turn selected notes, your conversation and recorded recall results into your next reading session.</p>
    {!access.ready ? <p className="mt-3 text-sm">Checking private access…</p> : !access.enabled ? <p className="mt-3 text-sm">Private study tools are unavailable in this build.</p> : !access.unlocked ? <form onSubmit={unlock} className="mt-4 space-y-2"><label htmlFor="agent-code" className="block text-sm">Owner access code</label><input id="agent-code" type="password" autoComplete="off" maxLength={200} value={code} onChange={(event) => setCode(event.target.value)} className="w-full rounded-lg border border-ink/20 bg-paper p-2" /><button className={button} disabled={authBusy || !code}>{authBusy ? "Unlocking…" : "Unlock private tools"}</button><p className="text-xs text-muted">These tools use the owner&apos;s Sarvam credits and are kept private.</p></form> : <>
      <div className="mt-4 flex items-center justify-between gap-3"><p className="text-xs text-muted">Private access expires in one hour. New sessions have a daily allowance and a one-minute cooldown.</p><button type="button" className="shrink-0 text-xs underline" onClick={lock}>Lock tools</button></div>
      <div className="mt-5 border-t border-ink/15 pt-4">
        <h4 className="font-serif text-lg">Explain it back, out loud</h4><p className="mt-1 text-sm text-muted">One question at a time, grounded in this page. Page text and live microphone audio go to Sarvam Voice Agents when you start.</p>
        {!voiceLive ? <button type="button" className={`${button} mt-3 bg-ink text-paper`} disabled={disabled || reviewBusy || !["hi-IN", "mr-IN", "en-IN"].includes(to)} onClick={startVoice}>Start 90-second teach-back</button> : <div className="mt-3 flex flex-wrap gap-2"><button type="button" className={`${button} bg-maroon text-paper`} onClick={() => void voice.current?.stop()}>Stop teach-back</button><button type="button" className={button} onClick={() => { voice.current?.mute(!muted); setMuted(!muted); }}>{muted ? "Unmute" : "Mute microphone"}</button></div>}
        {!["hi-IN", "mr-IN", "en-IN"].includes(to) && <p className="mt-2 text-xs text-muted">Choose Hindi, Marathi or English as your thinking language for spoken teach-back.</p>}
        <p role="status" className="mt-2 text-sm">{voiceState}{voiceLive && muted ? " · microphone muted" : ""}{audioHeard ? " · agent audio received" : ""}</p>
        {!!transcript.length && <div role="log" aria-label="Teach-back transcript" className="mt-3 max-h-72 space-y-2 overflow-y-auto rounded-lg bg-ink/5 p-3">{transcript.map((line, i) => <p key={i} className="text-sm"><strong>{line.role === "reader" ? "You" : "Manan"}:</strong> {line.text}</p>)}</div>}
      </div>
      <div className="mt-5 border-t border-ink/15 pt-4"><h4 className="font-serif text-lg">Build my next reading session</h4><p className="mt-1 text-sm text-muted">Cowork uses this page and only the items you select below. A brief text review is the default; creating a Word file takes longer.</p>
        <label className="mt-3 flex gap-2 text-sm"><input type="checkbox" checked={includeNote} disabled={!note.trim() || reviewBusy || voiceLive} onChange={(event) => setIncludeNote(event.target.checked)} />Include my written reflection</label>
        <label className="mt-2 flex gap-2 text-sm"><input type="checkbox" checked={includeTalk} disabled={!transcript.length || reviewBusy || voiceLive} onChange={(event) => setIncludeTalk(event.target.checked)} />Include this teach-back transcript (up to eight short turns)</label>
        {!!cards.length && <fieldset disabled={reviewBusy || voiceLive} className="mt-3"><legend className="text-sm">Include up to three saved recall items</legend>{cards.map((card) => <label key={card.id} className="mt-2 flex gap-2 text-sm"><input type="checkbox" checked={selected.includes(card.id)} disabled={!selected.includes(card.id) && selected.length >= 3} onChange={(event) => setSelected((all) => event.target.checked ? [...all, card.id] : all.filter((id) => id !== card.id))} /><span>{card.q}<span className="block text-xs text-muted">{card.lastReview ? `Last recorded recall level: ${card.lastReview.level}/3` : "No recall result recorded"}</span></span></label>)}</fieldset>}
        <label className="mt-3 flex gap-2 text-sm"><input type="checkbox" checked={document} disabled={reviewBusy || voiceLive} onChange={(event) => setDocument(event.target.checked)} />Create an editable Word document (slower)</label>
        <details className="mt-3 text-sm"><summary className="cursor-pointer underline">Review what will be sent</summary><div className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-ink/5 p-3"><p>{lines.map((line, i) => `[P${i + 1}] ${line}`).join("\n\n")}</p>{includeNote && <p className="mt-3">Reflection: {note}</p>}{includeTalk && <p className="mt-3">Conversation: {transcript.slice(-8).map((line) => `${line.role}: ${line.text.slice(0, 800)}`).join("\n").slice(0, 3000)}</p>}{cards.filter((card) => selected.includes(card.id)).map((card) => <p key={card.id} className="mt-3">Recall: {card.q}\nSaved answer: {card.a}\nRecorded level: {card.lastReview?.level ?? "Not recorded"}</p>)}</div></details>
        <button type="button" className={`${button} mt-3 bg-ink text-paper`} disabled={disabled || reviewBusy || reviewPending || voiceLive} onClick={generateReview}>{reviewBusy ? "Preparing review…" : document ? "Create my Word review" : "Create my brief reading review"}</button>
        {reviewBusy && <button type="button" className={`${button} ml-2 mt-2`} onClick={() => request.current?.abort()}>Stop waiting</button>}
        {receipt && <button type="button" className="mt-3 block text-sm underline disabled:opacity-50" disabled={checking || reviewBusy} onClick={() => void checkReview()}>{checking ? "Checking…" : "Check existing review (no new generation)"}</button>}
        {status && <p role="status" className="mt-3 text-sm">{status}</p>}{reviewText && <div className="mt-3 max-h-[32rem] overflow-auto whitespace-pre-wrap rounded-lg bg-ink/5 p-4 text-sm leading-relaxed" aria-label="Cowork reading review">{reviewText}</div>}
        {!!reviewText && <button type="button" className="mt-3 block text-sm text-maroon underline disabled:opacity-50" disabled={reviewBusy || reviewPending || checking} onClick={saveBriefReview}>Save this review as text · no new generation</button>}
        {files.map((file) => <div key={file.id} className="mt-3 text-sm">{download?.id === file.id ? <a className="text-maroon underline" href={download.url} target="_blank" rel="noopener noreferrer">Open {file.name}</a> : <button type="button" className="text-maroon underline disabled:opacity-50" disabled={checking} onClick={() => void prepareDownload(file)}>Prepare download: {file.name}</button>}</div>)}
        <p className="mt-3 text-xs text-muted">If a request is interrupted, check its existing result before generating again. Stopping the wait may not stop Cowork&apos;s work or billing. Review AI interpretations against the page.</p>
      </div>
    </>}
    {error && <p role="alert" className="mt-3 text-sm text-maroon">{error}</p>}
  </section>;
}
