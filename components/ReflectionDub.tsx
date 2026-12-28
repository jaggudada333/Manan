"use client";

import { useEffect, useRef, useState } from "react";
import { LANGUAGES, langName, type LangCode } from "@/lib/languages";
import { post, reply } from "@/lib/client/api";
import { reflectionWav } from "@/lib/client/reflection-audio";

type Result = { state: "processing" | "ready" | "failed"; progress: number; audio: string | null; subtitles: string | null; to: LangCode };
export function ReflectionDub({ clip, from, storageKey, disabled, onBegin, onBusyChange }: { clip: Blob | null; from: LangCode; storageKey: string; disabled: boolean; onBegin: () => void; onBusyChange?: (busy: boolean) => void }) {
  const [to, setTo] = useState<LangCode>(from === "hi-IN" ? "mr-IN" : "hi-IN");
  const player = useRef<HTMLAudioElement | null>(null);
  const [receipt, setReceipt] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false), [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const mounted = useRef(true);
  useEffect(() => { onBusyChange?.(busy || checking); return () => onBusyChange?.(false); }, [busy, checking, onBusyChange]);
  useEffect(() => {
    mounted.current = true;
    void Promise.resolve().then(() => { if (mounted.current) { try { setReceipt(sessionStorage.getItem(`${storageKey}:dub`) || ""); } catch {} } });
    return () => { mounted.current = false; };
  }, [storageKey]);
  useEffect(() => { if (!clip || !player.current) return; const url = URL.createObjectURL(clip); player.current.src = url; return () => URL.revokeObjectURL(url); }, [clip]);
  useEffect(() => {
    if (!receipt) return;
    let cancelled = false, timer: ReturnType<typeof setTimeout>, attempts = 0;
    async function poll() {
      try {
        const data = await post<Result>("/api/dub/status", { receipt });
        if (cancelled) return;
        setResult(data); setError("");
        if (data.state === "processing" && ++attempts < 12) timer = setTimeout(poll, 5000);
      } catch (err) { if (!cancelled) setError((err as Error).message); }
    }
    void poll();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [receipt]);
  async function check() {
    setChecking(true); setError("");
    try { const data = await post<Result>("/api/dub/status", { receipt }); if (mounted.current) setResult(data); }
    catch (err) { if (mounted.current) setError((err as Error).message); }
    finally { if (mounted.current) setChecking(false); }
  }
  async function generate() {
    if (!clip || busy) return;
    setBusy(true); setError(""); onBegin();
    try {
      const wav = await reflectionWav(clip), form = new FormData();
      form.append("audio", new File([wav], "reflection.wav", { type: "audio/wav" })); form.append("from", from); form.append("to", to);
      const data = await reply<{ receipt: string }>(await fetch("/api/dub", { method: "POST", body: form }));
      if (!mounted.current) return;
      setResult(null); setReceipt(data.receipt);
      try { sessionStorage.setItem(`${storageKey}:dub`, data.receipt); } catch {}
    } catch (err) { if (mounted.current) setError((err as Error).message); }
    finally { if (mounted.current) setBusy(false); }
  }
  const running = !!receipt && result?.state !== "ready" && result?.state !== "failed";
  return <div id="page-sharing" tabIndex={-1} className="mt-5 scroll-mt-24 rounded-xl border border-ink/15 bg-paper p-4" aria-label="Share your understanding">
    <h3 className="font-serif text-xl">Tell your family what you understood</h3>
    <p className="mt-2 text-sm text-muted">Dub your recorded reflection into their language, with audio and subtitles. This uses your original recording; edits to the written note do not change the dub.</p>
    {clip ? <audio ref={player} aria-label="Your original reflection" className="mt-3 w-full" controls onPlay={onBegin} /> : <p className="mt-3 text-sm">Record a reflection above to begin.</p>}
    <label className="mt-3 block text-sm" htmlFor="reflection-dub-language">Your family&apos;s language</label>
    <select id="reflection-dub-language" className="mt-2 rounded-lg border border-ink/20 bg-paper p-2" value={to} disabled={busy || running || disabled} onChange={(e) => setTo(e.target.value as LangCode)}>{LANGUAGES.filter((lang) => lang.code !== from).map((lang) => <option key={lang.code} value={lang.code}>{lang.native} · {lang.name}</option>)}</select>
    <p className="mt-2 text-xs text-muted">Only click if you want this audio sent to Sarvam Content Studio. A preset voice is used; your voice is not cloned. Review the translation before sharing. Audio and subtitle links are temporary.</p>
    <button type="button" className="mt-3 rounded-full bg-ink px-4 py-2 text-sm text-paper disabled:opacity-50" disabled={!clip || busy || running || disabled} onClick={generate}>{busy ? "Uploading reflection…" : "Create translated audio + subtitles"}</button>
    {receipt && <div className="mt-3" aria-live="polite">
      <p className="text-sm">{result?.state === "ready" ? `Your ${langName(result.to)} reflection is ready.` : result?.state === "failed" ? "Sarvam could not finish this dub. You can try a new recording." : `Preparing your reflection${result ? ` · ${Math.round(result.progress)}%` : "…"}. You can check again while exports finish.`}</p>
      <button type="button" className="mt-2 text-sm underline disabled:opacity-50" disabled={checking} onClick={check}>{checking ? "Checking…" : "Check status / refresh links"}</button>
      {error && <button type="button" className="ml-4 text-sm underline" onClick={() => { setReceipt(""); setResult(null); setError(""); try { sessionStorage.removeItem(`${storageKey}:dub`); } catch {} }}>Forget this job locally (does not cancel it)</button>}
      <div className="mt-2 flex flex-wrap gap-4">{result?.audio && <a className="text-sm text-maroon underline" href={result.audio} target="_blank" rel="noopener noreferrer">Open translated audio</a>}{result?.subtitles && <a className="text-sm text-maroon underline" href={result.subtitles} target="_blank" rel="noopener noreferrer">Open subtitles (.srt)</a>}</div>
    </div>}
    {error && <p role="alert" className="mt-3 text-sm text-maroon">{error}</p>}
  </div>;
}
