"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Recorder, stopVoice, unlockAudio } from "@/lib/client/voice";

type Props = {
  label: string;
  busy?: boolean;
  onClip: (clip: Blob, ms: number) => void;
  onError: (message: string) => void;
  onRecordingChange?: (live: boolean) => void;
  className?: string;
};

export function HoldToTalk({ label, busy, onClip, onError, onRecordingChange, className = "" }: Props) {
  const rec = useRef<Recorder | null>(null);
  const ready = useRef<Promise<void> | null>(null);
  const started = useRef(0);
  const sequence = useRef(0);
  const mode = useRef<"pointer" | "keyboard" | null>(null);
  const submitted = useRef(false);
  const [live, setLive] = useState(false);

  const cancelRecording = useCallback(() => {
    sequence.current++;
    const recording = rec.current;
    rec.current = null;
    ready.current = null;
    mode.current = null;
    submitted.current = false;
    recording?.cancel();
    setLive(false);
    onRecordingChange?.(false);
  }, [onRecordingChange]);

  useEffect(() => {
    const visibility = () => { if (document.hidden) cancelRecording(); };
    const windowBlur = () => cancelRecording();
    const pageHide = () => cancelRecording();
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("blur", windowBlur);
    window.addEventListener("pagehide", pageHide);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("blur", windowBlur);
      window.removeEventListener("pagehide", pageHide);
      cancelRecording();
    };
  }, [cancelRecording]);

  async function startRecording(nextMode: "pointer" | "keyboard") {
    if (busy || rec.current || mode.current) return;
    unlockAudio();
    stopVoice();
    const recording = new Recorder();
    const token = ++sequence.current;
    rec.current = recording;
    ready.current = recording.start();
    started.current = Date.now();
    mode.current = nextMode;
    submitted.current = false;
    setLive(true);
    onRecordingChange?.(true);
    try {
      await ready.current;
      if (sequence.current !== token) await recording.cancel();
    } catch (error) {
      if (sequence.current !== token) return;
      rec.current = null;
      ready.current = null;
      mode.current = null;
      setLive(false);
      onRecordingChange?.(false);
      onError(error instanceof DOMException && error.name === "AbortError"
        ? "Recording cancelled."
        : "Allow the microphone to ask out loud.");
    }
  }

  async function finishRecording(expectedMode: "pointer" | "keyboard") {
    if (mode.current !== expectedMode) return;
    const recording = rec.current;
    if (!recording) return;
    const startup = ready.current;
    if (!startup) return;
    const token = sequence.current;
    try {
      await startup;
      if (sequence.current !== token || rec.current !== recording || submitted.current) return;
      rec.current = null;
      ready.current = null;
      mode.current = null;
      submitted.current = true;
      const clip = await recording.stop();
      const duration = Date.now() - started.current;
      setLive(false);
      onRecordingChange?.(false);
      if (duration < 500) {
        submitted.current = false;
        onError("Hold the button while you speak.");
        return;
      }
      onClip(clip, duration);
    } catch {
      rec.current = null;
      ready.current = null;
      mode.current = null;
      setLive(false);
      onRecordingChange?.(false);
    }
  }

  async function pointerDown(e: React.PointerEvent<HTMLButtonElement>) {
    try { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); } catch {}
    await startRecording("pointer");
  }

  async function keyboardDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    if (e.repeat) return;
    await startRecording("keyboard");
  }

  function blur() {
    cancelRecording();
  }

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      <button
        type="button"
        onPointerDown={pointerDown}
        onPointerUp={() => void finishRecording("pointer")}
        onPointerCancel={cancelRecording}
        onKeyDown={keyboardDown}
        onKeyUp={(e) => {
          if (e.key === " " || e.key === "Enter") void finishRecording("keyboard");
        }}
        onBlur={blur}
        onContextMenu={(e) => e.preventDefault()}
        disabled={busy}
        aria-live="polite"
        aria-pressed={live}
        className={`relative flex touch-none select-none items-center gap-2 rounded-full px-5 py-3 font-medium transition ${
          live ? "scale-105 bg-maroon text-paper" : "bg-ink text-paper hover:bg-maroon"
        } disabled:opacity-50`}
      >
        <span className="relative flex h-3 w-3 items-center justify-center">
          {live && <span className="absolute h-6 w-6 animate-ping rounded-full bg-saffron/60" />}
          <span className={`h-3 w-3 rounded-full ${live ? "bg-saffron" : "bg-paper/80"}`} />
        </span>
        {busy ? "Thinking…" : live ? "Listening…" : label}
      </button>
      {live && (
        <button
          type="button"
          onClick={cancelRecording}
          className="rounded-full border border-maroon px-4 py-2 text-sm font-medium text-maroon"
        >
          Stop recording
        </button>
      )}
    </div>
  );
}
