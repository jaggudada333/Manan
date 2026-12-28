"use client";

import { useEffect, useRef, useState } from "react";
import { get, set } from "idb-keyval";
import { post, reply } from "@/lib/client/api";
import { addCards } from "@/lib/client/store";
import { Recorder } from "@/lib/client/voice";
import type { LangCode } from "@/lib/languages";
import type { ReadingGuide } from "@/lib/reading-guide";
import { ReflectionDub } from "./ReflectionDub";
import { AgentStudyTools } from "./AgentStudyTools";

export function ReadingReflection({ lines, from, to, book, onLocate, onBegin }: { lines: string[]; from: LangCode; to: LangCode; book: string; onLocate: (i: number) => void; onBegin: () => void }) {
  const key = `manan:reflection:v1:${from}:${to}:${JSON.stringify(lines)}`;
  const [note, setNote] = useState("");
  const [ready, setReady] = useState(false);
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [guide, setGuide] = useState<ReadingGuide | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [kept, setKept] = useState(false);
  const [clip, setClip] = useState<Blob | null>(null);
  const [agentBusy, setAgentBusy] = useState(false);
  const recorder = useRef<Recorder | null>(null), timer = useRef<ReturnType<typeof setTimeout> | null>(null), started = useRef(0), mounted = useRef(true), starting = useRef(false);
  useEffect(() => {
    mounted.current = true;
    get(key).then((value) => { if (mounted.current) { if (typeof value === "string") setNote(value); setReady(true); } }).catch(() => { if (mounted.current) { setReady(true); setError("Could not restore the saved reflection."); } });
    return () => { mounted.current = false; if (timer.current) clearTimeout(timer.current); const rec = recorder.current; recorder.current = null; if (rec) void rec.stop(); };
  }, [key]);
  function edit(value: string) { setNote(value); setGuide(null); setKept(false); setStatus(""); }
  async function finish() {
    const rec = recorder.current; if (!rec) return;
    recorder.current = null; if (timer.current) clearTimeout(timer.current);
    setLive(false); setBusy(true); setError(null);
    try {
      const clip = await rec.stop(); if (!mounted.current) return;
      setClip(clip);
      const form = new FormData();
      form.append("audio", new File([clip], "reflection.webm", { type: clip.type.split(";")[0] }));
      form.append("lang", to); form.append("duration", String(Date.now() - started.current)); form.append("reference", lines.join("\n"));
      const result = await reply<{ text: string; degraded: string | null }>(await fetch("/api/reflection", { method: "POST", body: form }));
      if (!mounted.current) return;
      edit(result.text); setStatus(result.degraded ? "Raw transcript returned; review it before saving." : "Reflection transcribed. Review and save it below.");
    } catch (err) { if (mounted.current) setError((err as Error).message); }
    finally { if (mounted.current) setBusy(false); }
  }
  async function record() {
    if (live) return finish();
    if (starting.current || busy) return;
    starting.current = true; setBusy(true); setError(null); onBegin();
    const rec = new Recorder();
    try {
      await rec.start(); if (!mounted.current) { await rec.stop(); return; }
      recorder.current = rec; started.current = Date.now(); setLive(true);
      timer.current = setTimeout(() => void finish(), 25000);
    } catch { await rec.stop(); if (mounted.current) setError("Allow microphone access to record a reflection."); }
    finally { starting.current = false; if (mounted.current) setBusy(false); }
  }
  async function save() {
    setBusy(true); setError(null);
    try { await set(key, note.trim()); if (mounted.current) setStatus("Reflection saved in this browser."); }
    catch { if (mounted.current) setError("Could not save your reflection. Copy the text before leaving."); }
    finally { if (mounted.current) setBusy(false); }
  }
  async function generate() {
    onBegin(); setBusy(true); setError(null); setGuide(null); setKept(false);
    try { const data = await post<ReadingGuide>("/api/guide", { lines, to, note }); if (mounted.current) setGuide(data); }
    catch (err) { if (mounted.current) setError((err as Error).message); }
    finally { if (mounted.current) setBusy(false); }
  }
  async function keep() {
    if (!guide || kept) return;
    setBusy(true); setError(null);
    try { await addCards([{ q: guide.recall.q, a: guide.recall.a, book, from, to }]); if (mounted.current) setKept(true); }
    catch { if (mounted.current) setError("Could not save the recall question. Please try again."); }
    finally { if (mounted.current) setBusy(false); }
  }
  const button = "rounded-full border border-ink/20 px-4 py-2 text-sm hover:border-maroon disabled:opacity-50";
  return <section id="page-reflection" tabIndex={-1} className="scroll-mt-24 rounded-2xl border border-maroon/25 bg-maroon/5 p-5" aria-label="Reflect and connect">
    <h2 className="font-serif text-2xl">What did this page mean to you?</h2>
    <p className="mt-2 text-sm text-muted">Speak your reflection, then connect it to the page&apos;s own words. Your notes stay in this browser when you save them.</p>
    <button type="button" className={`${button} mt-4 ${live ? "bg-maroon text-paper" : ""}`} disabled={busy || agentBusy || !ready} onClick={record}>{live ? "Stop recording" : "Record a reflection"}</button>
    <p className="mt-2 text-xs text-muted">Recording stops automatically after 25 seconds. Audio is sent to Sarvam Dictate; the page text is sent as vocabulary context.</p>
    <label className="mt-4 block text-sm" htmlFor="reading-reflection">Your reflection</label>
    <textarea id="reading-reflection" value={note} maxLength={1800} disabled={busy || live || agentBusy || !ready} onChange={(e) => edit(e.target.value)} rows={3} className="mt-2 w-full rounded-xl border border-ink/20 bg-paper p-3" placeholder="I understood… I wonder… This connects to…" />
    <div className="mt-3 flex flex-wrap gap-2">
      <button type="button" className={button} disabled={busy || live || agentBusy || !ready} onClick={save}>Save reflection</button>
      <button type="button" className={`${button} bg-ink text-paper`} disabled={busy || live || agentBusy || !ready} onClick={generate}>{busy ? "Working…" : "Connect ideas to evidence"}</button>
    </div>
    <p className="mt-2 text-xs text-muted">Generating the guide sends this page and your reflection to Sarvam Token Factory.</p>
    {status && <p role="status" className="mt-3 text-sm">{status}</p>}
    {error && <p role="alert" className="mt-3 text-sm text-maroon">{error}</p>}
    <ReflectionDub clip={clip} from={to} storageKey={key} disabled={busy || live || agentBusy || !ready} onBegin={onBegin} />
    <AgentStudyTools lines={lines} to={to} book={book} note={note} storageKey={key} disabled={busy || live || !ready} onBegin={onBegin} onBusyChange={setAgentBusy} />
    {guide && <div className="mt-5 space-y-4">
      <h3 className="font-serif text-xl">An evidence map for your reading</h3>
      {guide.ideas.map((idea, i) => <div key={i} className="rounded-xl bg-paper p-4"><p>{idea.idea}</p><blockquote className="mt-2 border-l-2 border-maroon pl-3 font-deva">{idea.quote}</blockquote><button type="button" className="mt-2 text-sm text-maroon underline" onClick={() => onLocate(idea.paragraph - 1)}>Find paragraph {idea.paragraph}</button></div>)}
      <div className="rounded-xl bg-ink p-4 text-paper"><p className="text-sm text-paper/70">Try answering without looking</p><p className="mt-2 font-serif text-xl">{guide.recall.q}</p><details className="mt-3"><summary className="cursor-pointer">Check the answer and evidence</summary><p className="mt-2">{guide.recall.a}</p><blockquote className="mt-2 border-l-2 border-saffron pl-3 font-deva">{guide.recall.quote}</blockquote><button type="button" className="mt-2 text-sm text-saffron underline" onClick={() => onLocate(guide.recall.paragraph - 1)}>Find paragraph {guide.recall.paragraph}</button></details></div>
      <button type="button" disabled={busy || kept} className={button} onClick={keep}>{kept ? "Kept for tomorrow’s recall" : "Keep this recall question"}</button>
      <p className="text-xs text-muted">Quotes are checked against the page. Interpretations are AI-generated; compare them with the evidence.</p>
    </div>}
  </section>;
}
