"use client";

import { useEffect, useRef, useState } from "react";
import { Recorder, stopVoice, unlockAudio } from "@/lib/client/voice";

type Props = {
  label: string;
  busy?: boolean;
  onClip: (clip: Blob, ms: number) => void;
  onError: (message: string) => void;
  onRecordingChange?: (live: boolean) => void;
  className?: string;
};

// Hold to speak, let go to send. Easier than tap-to-start for shaky hands and noisy rooms.
export function HoldToTalk({ label, busy, onClip, onError, onRecordingChange, className = "" }: Props) {
  const rec = useRef<Recorder | null>(null);
  const started = useRef(0);
  const [live, setLive] = useState(false);

  const sequence = useRef(0);
  const ready = useRef<Promise<void> | null>(null);
  useEffect(() => () => { sequence.current++; const recording = rec.current; rec.current = null; void recording?.stop(); onRecordingChange?.(false); }, [onRecordingChange]);

  async function down(e: React.PointerEvent) {
    if (busy || rec.current) return;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    unlockAudio(); stopVoice();
    const recording = new Recorder(), token = ++sequence.current;
    rec.current = recording; started.current = Date.now();
    setLive(true); onRecordingChange?.(true);
    try {
      ready.current = recording.start();
      await ready.current;
      if (sequence.current !== token) await recording.stop();
    } catch {
      if (sequence.current !== token) return;
      rec.current = null; setLive(false); onRecordingChange?.(false);
      onError("Allow the microphone to ask out loud.");
    }

  }

  async function keyboardDown(e: React.KeyboardEvent) {
    if (e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    if (e.repeat || busy || rec.current) return;
    unlockAudio(); stopVoice();
    const recording = new Recorder(), token = ++sequence.current;
    rec.current = recording; started.current = Date.now();
    setLive(true); onRecordingChange?.(true);
    try {
      ready.current = recording.start();
      await ready.current;
      if (sequence.current !== token) await recording.stop();
    } catch {
      if (sequence.current !== token) return;
      rec.current = null; setLive(false); onRecordingChange?.(false);
      onError("Allow the microphone to ask out loud.");
    }
  }

  async function up() {
    const recording = rec.current;
    if (!recording) return;
    // Keep source navigation locked until pending permission and microphone cleanup finish.
    try {
      await ready.current;
      if (rec.current !== recording) return;
      rec.current = null; sequence.current++;
      const clip = await recording.stop(), ms = Date.now() - started.current;
      setLive(false); onRecordingChange?.(false);
      if (ms < 500) return onError("Hold the button while you speak.");
      onClip(clip, ms);
    } catch { rec.current = null; setLive(false); onRecordingChange?.(false); }
  }

  return (
    <button
      type="button"
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={keyboardDown}
      onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") void up(); }}
      onContextMenu={(e) => e.preventDefault()}
      disabled={busy}
      aria-live="polite"
      aria-pressed={live}
      className={`relative flex touch-none select-none items-center gap-2 rounded-full px-5 py-3 font-medium transition ${
        live ? "scale-105 bg-maroon text-paper" : "bg-ink text-paper hover:bg-maroon"
      } disabled:opacity-50 ${className}`}
    >
      <span className={`relative flex h-3 w-3 items-center justify-center`}>
        {live && <span className="absolute h-6 w-6 animate-ping rounded-full bg-saffron/60" />}
        <span className={`h-3 w-3 rounded-full ${live ? "bg-saffron" : "bg-paper/80"}`} />
      </span>
      {busy ? "Thinking…" : live ? "Listening… let go to send" : label}
    </button>
  );
}
