"use client";

import Link from "next/link";
import { get, set } from "idb-keyval";
import { addPage, applyCorrection, loadLibrary, reflectionKey, updatePage, type ReadingStep, type SavedBook, type SavedPage } from "@/lib/client/library";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Block } from "@/app/api/page/route";
import { HoldToTalk } from "@/components/HoldToTalk";
import { ReadingReflection } from "@/components/ReadingReflection";
import ParagraphHelp from "@/components/ParagraphHelp";
import { Footer } from "@/components/Footer";
import { Nav } from "@/components/Nav";
import { LANGUAGES, isLang, langName, type LangCode } from "@/lib/languages";
import { post, reply, sentences } from "@/lib/client/api";
import { SAMPLE_BOOK, SAMPLE_LINES, samplePage } from "@/lib/client/sample";
import { check } from "@/lib/client/align";
import { addCards, addWord, logFluency, logPage, loadCards, type Card } from "@/lib/client/store";
import { fetchSpeech, play, say, speechFile, stopVoice, transcribe, unlockAudio } from "@/lib/client/voice";

type Stage = "pick" | "reading" | "verify" | "page";
// book: the page as written; mine: in the reader's language; both: each sentence, then its meaning.
type Mode = "book" | "mine" | "both";
type Lens = { word: string; x: number; y: number; data?: WordInfo; error?: string };
type WordInfo = { word: string; roman: string | null; meaning: string; simple: string; root: string };
type Coach = { i: number; ok?: boolean[]; said?: string; busy?: boolean; wpm?: number };
type Talk = { question: string; answer?: string; onPage?: boolean };
type ReaderPreferences = { fontSize: number; lineSpacing: number; tone: "light" | "dark" };
const PREFERENCES_KEY = "manan:reader-preferences:v1";
const DEFAULT_PREFERENCES: ReaderPreferences = { fontSize: 20, lineSpacing: 1.9, tone: "light" };

export default function ReadPage() {
  const [library, setLibrary] = useState<SavedBook[]>([]);
  const [libraryReady, setLibraryReady] = useState(false);
  const [bookId, setBookId] = useState<string | null>(null);
  const [savedPage, setSavedPage] = useState<SavedPage | null>(null);
  const [title, setTitle] = useState("");
  const [step, setStep] = useState<ReadingStep>("read");
  const [drafts, setDrafts] = useState<string[]>([]);
  const [pendingPhoto, setPendingPhoto] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [childBusy, setChildBusy] = useState(false);
  const [micLive, setMicLive] = useState(false);
  const [pageCards, setPageCards] = useState<Card[]>([]);
  const [notice, setNotice] = useState("");
  const [from, setFrom] = useState<LangCode>("mr-IN");
  const [to, setTo] = useState<LangCode>("hi-IN");
  const [stage, setStage] = useState<Stage>("pick");
  const [photo, setPhoto] = useState<string | null>(null);
  const [book, setBook] = useState("");
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [demoMode, setDemoMode] = useState(false);
  const [showFirstRead, setShowFirstRead] = useState(true);
  const [preferences, setPreferences] = useState<ReaderPreferences>(DEFAULT_PREFERENCES);
  const [preferencesReady, setPreferencesReady] = useState(false);
  const reducedMotion = useReducedMotion();

  const [playing, setPlaying] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const [mode, setMode] = useState<Mode>("book");
  const [pace, setPace] = useState(1);
  const translations = useRef(new Map<string, string>());
  const run = useRef(0);
  const [saying, setSaying] = useState<string | null>(null); // translated line being spoken

  const [lens, setLens] = useState<Lens | null>(null);
  const [coach, setCoach] = useState<Coach | null>(null);
  const [talk, setTalk] = useState<Talk | null>(null);
  const [thinking, setThinking] = useState(false);
  const [kept, setKept] = useState<number | null>(null);
  const [keeping, setKeeping] = useState(false);
  const [sharing, setSharing] = useState<string | null>(null);
  const [parcel, setParcel] = useState<{ file: File; note: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const scanning = useRef(false);
  const sampleOwnerId = useRef<string | null>(null);

  const locked = (!!lens && !lens.data && !lens.error) || saving || thinking || keeping || sharing === "Preparing the audio…" || !!coach?.busy || childBusy || micLive;
  const pageLines = useMemo(() => blocks.map((b) => b.text), [blocks]);
  const source = savedPage && bookId ? { bookId, pageId: savedPage.id, sourceRevision: savedPage.revision } : {};
  const recallUrl = bookId ? `/recall?book=${encodeURIComponent(bookId)}` : "/recall";
  useEffect(() => { let mounted = true; loadLibrary().then((all) => { if (mounted) { setLibrary(all); setLibraryReady(true); } }).catch(() => { if (mounted) { setLibraryReady(true); setError("Could not open your library. Allow browser storage and try again."); } }); return () => { mounted = false; }; }, []);
  async function refreshLibrary() { setLibrary(await loadLibrary()); }
  async function refreshCards() { const all = await loadCards(); setPageCards(all.filter((c) => c.pageId === savedPage?.id && c.bookId === bookId)); }
  useEffect(() => { let current = true; loadCards().then((all) => { if (current) setPageCards(all.filter((c) => c.pageId === savedPage?.id && c.bookId === bookId)); }).catch(() => {}); return () => { current = false; }; }, [savedPage?.id, savedPage?.revision, bookId, kept, step]);

  const stop = useCallback(() => {
    window.dispatchEvent(new Event("manan:stop-speech"));
    run.current++;
    stopVoice();
    setPlaying(false);
    setSaying(null);
  }, []);

  useEffect(() => {
    try {
      setShowFirstRead(window.localStorage.getItem("manan:first-read-guidance-dismissed:v1") !== "yes");
      const saved: unknown = JSON.parse(window.localStorage.getItem(PREFERENCES_KEY) ?? "null");
      if (saved && typeof saved === "object") {
        const value = saved as Partial<ReaderPreferences>;
        setPreferences({
          fontSize: [18, 20, 22, 24].includes(value.fontSize as number) ? value.fontSize as number : DEFAULT_PREFERENCES.fontSize,
          lineSpacing: [1.6, 1.8, 2, 2.2].includes(value.lineSpacing as number) ? value.lineSpacing as number : DEFAULT_PREFERENCES.lineSpacing,
          tone: value.tone === "dark" ? "dark" : "light",
        });
      }
    } catch {
      setShowFirstRead(true);
    } finally {
      setPreferencesReady(true);
    }
  }, []);

  useEffect(() => {
    if (!preferencesReady) return;
    try {
      window.localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
    } catch {
      setError("Reading preferences could not be saved in this browser.");
    }
  }, [preferences, preferencesReady]);

  const readFile = useCallback(
    async (raw: File, lang: LangCode, name: string) => {
      if (scanning.current) return;
      scanning.current = true;
      stop();
      setError(null);
      setDemoMode(false);
      sampleOwnerId.current = null;
      setKept(null);
      setTalk(null);
      setLens(null);
      setCoach(null);
      setParcel(null);
      setSharing(null);
      setBlocks([]); setSavedPage(null); setPendingPhoto(null); setActive(null); setNotice("");
      translations.current.clear();
      setBook(name);
      setStage("reading");
      try {
        const file = await shrink(raw);
        setPhoto((old) => {
          if (old) URL.revokeObjectURL(old);
          return URL.createObjectURL(file);
        });
        const form = new FormData();
        form.append("image", file);
        form.append("lang", lang);
        const { job } = await reply<{ job: string }>(await fetch("/api/page", { method: "POST", body: form }));

        const started = Date.now();
        for (let wait = 1200; ; wait = Math.min(wait * 1.3, 4000)) {
          await new Promise((r) => setTimeout(r, wait));
          const res = await reply<{ state: string; blocks?: Block[] }>(await fetch(`/api/page?job=${encodeURIComponent(job)}`));
          if (res.state === "done") {
            if (!res.blocks?.length) throw new Error("No text found. Try a clearer, closer photo.");
            setBlocks(res.blocks); setDrafts(res.blocks.map((b) => b.text));
            setStep("read");
            try {
              const saved = await addPage(bookId, name, lang, to, file, res.blocks);
              setBookId(saved.book.id); setBook(saved.book.title); setTitle(saved.book.title); setSavedPage(saved.page);
              await refreshLibrary();
            } catch {
              const now = Date.now();
              setPendingPhoto(file); setSavedPage({ id: "unsaved", number: (library.find((b) => b.id === bookId)?.pages.length ?? 0) + 1, photo: file, original: res.blocks, blocks: res.blocks, revision: 1, checked: false, step: "read", paragraph: 0, created: now, updated: now });
              setError("The text was extracted, but browser storage failed. Keep this tab open, allow storage or free space, then Confirm text to retry saving. No new OCR call is needed.");
            }
            setStage("verify");
            logPage().catch(() => {});
            return;
          }
          if (res.state === "failed") throw new Error("Could not read that photo. Try a clearer, closer one.");
          if (Date.now() - started > 120_000) throw new Error("Reading is taking too long. Try again.");
        }
      } catch (e) {
        setError((e as Error).message);
        setStage("pick");
      } finally { scanning.current = false; }
    },
    [stop, bookId, to, library],
  );

  const trySample = useCallback(async () => {
    stop();
    setError(null);
    setNotice("");
    setDemoMode(true);
    sampleOwnerId.current = bookId;
    setBookId(null);
    setFrom("mr-IN");
    const sampleTitle = title.trim() || SAMPLE_BOOK;
    setBook(sampleTitle);
    setTitle(sampleTitle);
    setTalk(null);
    setLens(null);
    setCoach(null);
    setParcel(null);
    setSharing(null);
    setKept(null);
    setPageCards([]);
    translations.current.clear();
    const file = await samplePage();
    const now = Date.now();
    const sampleBlocks = SAMPLE_LINES.map((text, index) => ({ id: `sample-${index + 1}`, text, box: null }));
    setPhoto((old) => {
      if (old) URL.revokeObjectURL(old);
      return URL.createObjectURL(file);
    });
    setBlocks(sampleBlocks);
    setDrafts(SAMPLE_LINES.slice());
    setSavedPage({
      id: "sample-preview",
      number: 1,
      photo: file,
      blocks: sampleBlocks,
      original: sampleBlocks,
      revision: 1,
      checked: false,
      step: "read",
      paragraph: 0,
      created: now,
      updated: now,
    });
    setPendingPhoto(file);
    setStep("read");
    setActive(null);
    setStage("verify");
  }, [bookId, stop, title]);

  const sampleRequested = useRef(false);
  useEffect(() => {
    if (!libraryReady || stage !== "pick" || sampleRequested.current) return;
    if (new URLSearchParams(window.location.search).get("sample") !== "1") return;
    sampleRequested.current = true;
    void trySample();
  }, [libraryReady, stage, trySample]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const timer = setTimeout(() => {
      const a = params.get("from"), b = params.get("to");
      if (isLang(a)) setFrom(a);
      if (isLang(b)) setTo(b);
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => () => stopVoice(), []);

  async function translate(text: string) {
    if (from === to) return text;
    const hit = translations.current.get(text);
    if (hit) return hit;
    const res = await post<{ text: string }>("/api/translate", { text, from, to });
    translations.current.set(text, res.text);
    return res.text;
  }

  // The list of clips to play for one paragraph, as [text, language] pairs.
  async function clipsFor(i: number, how: Mode): Promise<[string, LangCode][]> {
    const text = blocks[i].text;
    if (how === "book" || from === to) return sentences(text).map((s) => [s, from]);
    if (how === "mine") return sentences(await translate(text)).map((s) => [s, to]);
    const out: [string, LangCode][] = [];
    for (const s of sentences(text)) out.push([s, from], [await translate(s), to]);
    return out;
  }

  async function readFrom(start: number) {
    if (locked) return;
    unlockAudio();
    const me = ++run.current;
    stopVoice();
    setPlaying(true);
    setLens(null);
    const how = mode;
    try {
      for (let i = start; i < blocks.length; i++) {
        if (run.current !== me) return;
        setActive(i);
        const clips = await clipsFor(i, how);
        let next = fetchSpeech(clips[0][0], clips[0][1], pace);
        for (let p = 0; p < clips.length; p++) {
          const url = await next;
          if (p + 1 < clips.length) next = fetchSpeech(clips[p + 1][0], clips[p + 1][1], pace);
          if (run.current !== me) return;
          setSaying(clips[p][1] === from ? null : clips[p][0]);
          await play(url);
        }
      }
      setSaying(null);
      if (run.current === me) setActive(null);
    } catch (e) {
      if (run.current === me) setError((e as Error).message);
    } finally {
      if (run.current === me) setPlaying(false);
    }
  }

  async function openWord(word: string, i: number, e: React.MouseEvent) {
    stop();
    const clean = word.replace(/[।॥,.;:!?"'“”‘’()]/g, "");
    if (!clean) return;
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const at = { word: clean, x: box.left + box.width / 2, y: box.bottom + window.scrollY };
    setLens(at);
    try {
      const data = await post<WordInfo>("/api/word", { word: clean, sentence: blocks[i].text, from, to });
      setLens((l) => (l?.word === clean ? { ...at, data } : l));
      if (data.meaning) addWord({ word: clean, meaning: data.meaning, book: book || "A page", from, to, ...source }).catch(() => {});
    } catch (err) {
      setLens((l) => (l?.word === clean ? { ...at, error: (err as Error).message } : l));
    }
  }

  async function ask(clip: Blob) {
    stop();
    setLens(null);
    setThinking(true);
    setError(null);
    try {
      const question = await transcribe(clip, to);
      if (!question.trim()) throw new Error("Didn't catch that. Try again a little closer.");
      setTalk({ question });
      const res = await post<{ answer: string; line: number | null; onPage: boolean }>("/api/ask", {
        question,
        lines: blocks.map((b) => b.text),
        from,
        to,
      });
      setTalk({ question, answer: res.answer, onPage: res.onPage });
      if (res.line !== null && res.line < blocks.length) setActive(res.line);
      setThinking(false);
      await say(res.answer, to);
    } catch (e) {
      setTalk((current) => current?.answer ? current : null);
      setError((e as Error).message);
    } finally {
      setThinking(false);
    }
  }

  function startCoach() {
    stop();
    setLens(null);
    setTalk(null);
    setCoach({ i: active ?? 0 });
  }

  async function coachRead(clip: Blob, ms: number) {
    if (!coach) return;
    const i = coach.i;
    setCoach({ i, busy: true });
    setError(null);
    try {
      const said = await transcribe(clip, from);
      const ok = check(blocks[i].text, said);
      // Correct words per minute, the usual measure of reading fluency.
      const wpm = ok.filter(Boolean).length / Math.max(ms / 60000, 0.05);
      if (ok.some(Boolean)) logFluency(wpm).catch(() => {});
      setCoach({ i, said, ok, wpm });
    } catch (e) {
      setCoach({ i });
      setError((e as Error).message);
    }
  }

  async function keep() {
    stop();
    setLens(null);
    setKeeping(true);
    setError(null);
    try {
      const { cards } = await post<{ cards: { q: string; a: string }[] }>("/api/cards", {
        lines: blocks.map((b) => b.text),
        from,
        to,
      });
      await addCards(cards.map((c) => ({ ...c, book: book || "A page", from, to, ...source })));
      setKept(cards.length);
      setStep("review");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setKeeping(false);
    }
  }

  // Turns the page into one audio file in the reader's language and hands it to WhatsApp or the share sheet.
  async function sendToFamily() {
    // Phones only open the share sheet straight after a tap, so preparing and sharing are two taps.
    if (parcel) {
      try {
        await navigator.share({ files: [parcel.file], title: book || "A page", text: parcel.note });
        setSharing(null);
        setParcel(null);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError("Could not open sharing on this device.");
      }
      return;
    }
    stop();
    setError(null);
    setSharing("Preparing the audio…");
    try {
      const text = (await Promise.all(blocks.map((b) => translate(b.text)))).join("\n\n");
      const parts: Blob[] = [];
      let chunk = "";
      for (const s of sentences(text)) {
        if ((chunk + " " + s).length > 1200 && chunk) {
          parts.push(await speechFile(chunk, to, pace));
          chunk = "";
        }
        chunk = chunk ? `${chunk} ${s}` : s;
      }
      if (chunk) parts.push(await speechFile(chunk, to, pace));
      const file = new File(parts, `${(book || "page").replace(/[^\p{L}\p{M}\p{N} -]/gu, "").slice(0, 40) || "page"}.mp3`, { type: "audio/mpeg" });
      const note = `${book || "A page"} — read aloud in ${langName(to)} with Manan.\n\n${text.slice(0, 600)}`;
      if (navigator.canShare?.({ files: [file] })) {
        setParcel({ file, note });
        setSharing("Ready. Tap Share to send it on WhatsApp.");
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(file);
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
        setSharing("Audio saved. Attach it in WhatsApp or any chat.");
      }
    } catch (e) {
      setSharing(null);
      if ((e as Error).name !== "AbortError") setError((e as Error).message);
    }
  }

  async function goStep(next: ReadingStep) {
    if (locked) return;
    stop(); setStep(next); requestAnimationFrame(() => document.getElementById("page-reading")?.scrollIntoView({ block: "start", behavior: "smooth" }));
    if (!demoMode && savedPage && bookId) try { await updatePage(bookId, savedPage.id, (page) => ({ ...page, step: next, updated: Date.now() })); } catch { setError("Could not save reading position. Keep this tab open."); }
  }
  const openSaved = useCallback(async (owner: SavedBook, page: SavedPage) => {
    if (locked) return;
    stop(); setSaving(true); setError(null);
    try {
      await updatePage(owner.id, page.id, (p) => p);
      setDemoMode(false); setPendingPhoto(null); setNotice(""); setBookId(owner.id); setBook(owner.title); setTitle(owner.title); setFrom(owner.from); setTo(owner.to); setSavedPage(page);
      setBlocks(page.blocks); setDrafts(page.blocks.map((b) => b.text)); setStep(page.step); setActive(page.paragraph);
      setPhoto((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(page.photo); });
      translations.current.clear(); setTalk(null); setLens(null); setCoach(null); setParcel(null); setSharing(null); setKept(null);
      setStage(page.checked ? "page" : "verify"); await refreshLibrary();
    } catch { setError("Could not reopen this page. Check browser storage and try again."); }
    finally { setSaving(false); }
  }, [locked, stop]);
  useEffect(() => {
    if (!libraryReady || stage !== "pick") return;
    const params = new URLSearchParams(window.location.search);
    const bookIdParam = params.get("book");
    const pageIdParam = params.get("page");
    if (!bookIdParam) return;
    const owner = library.find((item) => item.id === bookIdParam);
    if (!owner) return;
    const target = pageIdParam ? owner.pages.find((page) => page.id === pageIdParam) : owner.pages.find((page) => page.id === owner.lastPage) ?? owner.pages[0];
    if (target) void openSaved(owner, target);
  }, [libraryReady, library, stage, openSaved]);
  function libraryHome() { if (locked) return; stop(); setDemoMode(false); setActive(null); setStage("pick"); void refreshLibrary().catch(() => setError("Could not load your books.")); }
  function editSource() { if (locked) return; stop(); setDrafts(blocks.map((b) => b.text)); setStage("verify"); }
  async function confirmSource() {
    if (!savedPage || saving) return;
    setSaving(true); setError(null);
    try {
      if (demoMode) {
        const preview = { ...applyCorrection(savedPage, drafts), photo: pendingPhoto ?? savedPage.photo, checked: true };
        setSavedPage(preview);
        setBlocks(preview.blocks);
        setStep(preview.step);
        setActive(preview.paragraph);
        setStage("page");
        setNotice("This is an example page. No scan, notes, reading stats or book were saved.");
        return;
      }
      let current = savedPage, ownerId = bookId;
      if (pendingPhoto) {
        // Validate locally before retrying storage; never restart paid OCR.
        applyCorrection(current, drafts);
        const stored = await addPage(bookId, book, from, to, pendingPhoto, current.original);
        current = stored.page; ownerId = stored.book.id; setBookId(ownerId); setBook(stored.book.title); setTitle(stored.book.title); setPendingPhoto(null); setSavedPage(current);
      }
      if (!ownerId) throw new Error("Choose a book before saving this page.");
      const corrected = applyCorrection(current, drafts);
      if (corrected.revision !== current.revision) {
        const note = await get(reflectionKey(ownerId, current, to));
        if (typeof note === "string") await set(reflectionKey(ownerId, corrected, to), note);
      }
      await updatePage(ownerId, current.id, (latest) => { if (latest.revision !== current.revision) throw new Error("This page changed in another tab. Reopen it from Your books before correcting it."); return corrected; });
      stop(); translations.current.clear(); setTalk(null); setLens(null); setCoach(null); setParcel(null); setSharing(null); setKept(null); setActive(corrected.paragraph);
      setSavedPage(corrected); setBlocks(corrected.blocks); setStep(corrected.step); setStage("page");
      setNotice(corrected.revision !== savedPage.revision ? "Text corrected. Old AI results and recall cards are excluded; your reflection is preserved for rechecking." : "Page text checked and saved in this browser.");
      await refreshLibrary();
    } catch (err) { setError((err as Error).message); }
    finally { setSaving(false); }
  }
  async function saveSample() {
    if (!demoMode || !savedPage || saving) return;
    setSaving(true);
    setError(null);
    try {
      const corrected = applyCorrection(savedPage, drafts);
      const sampleTitle = title.trim() || SAMPLE_BOOK;
      const stored = await addPage(sampleOwnerId.current, sampleTitle, from, to, pendingPhoto ?? savedPage.photo, corrected.blocks);
      const checkedPage = await updatePage(stored.book.id, stored.page.id, (page) => ({ ...page, checked: true, step, paragraph: active ?? 0 }));
      setDemoMode(false);
      sampleOwnerId.current = null;
      setPendingPhoto(null);
      setBookId(stored.book.id);
      setBook(stored.book.title);
      setTitle(stored.book.title);
      setSavedPage(checkedPage);
      setBlocks(checkedPage.blocks);
      setDrafts(checkedPage.blocks.map((block) => block.text));
      setStage("page");
      setNotice("The sample page was saved to Your books because you chose Save sample.");
      await refreshLibrary();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }
  function dismissFirstRead() {
    setShowFirstRead(false);
    try { window.localStorage.setItem("manan:first-read-guidance-dismissed:v1", "yes"); }
    catch { setError("Guidance was hidden for now but could not be remembered by this browser."); }
  }
  useEffect(() => {
    if (demoMode || stage !== "page" || !savedPage || !bookId) return;
    const timer = setTimeout(() => { void updatePage(bookId, savedPage.id, (p) => ({ ...p, paragraph: active ?? p.paragraph, step })).catch(() => setError("Reading position could not be saved.")); }, 250);
    return () => clearTimeout(timer);
  }, [active, bookId, demoMode, savedPage, stage, step]);

  function pick() {
    unlockAudio();
    if (input.current) {
      input.current.value = "";
      input.current.click();
    }
  }

  return (
    <main className="grain min-h-screen" onClick={() => lens && setLens(null)}>
      <Nav />
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void readFile(f, from, bookId ? book : (title.trim() || "My book"));
        }}
      />

      <AnimatePresence mode="wait">
        {stage === "pick" && (
          <motion.section
            key="pick"
            initial={reducedMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: -12 }}
            className="mx-auto flex max-w-xl flex-col gap-8 px-5 pb-20 pt-10 md:pt-20"
          >
            <h1 className="font-serif text-5xl leading-[1.05] tracking-tight md:text-6xl">
              Show me the page<span className="text-maroon">.</span>
            </h1>
            {showFirstRead && (
              <aside aria-label="How to start reading" className="rounded-2xl border border-saffron/50 bg-saffron/10 p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-medium">A simple way to begin</p>
                    <p className="mt-1 text-sm text-ink/75">Read a page → explain it in your words → review one question.</p>
                    <p className="mt-1 text-xs text-muted">Nothing starts until you choose an action. A sample is an example and stays unsaved unless you save it.</p>
                  </div>
                  <button type="button" onClick={dismissFirstRead} aria-label="Dismiss reading guidance" className="shrink-0 rounded-full border border-ink/20 px-3 py-1 text-sm hover:border-maroon">Dismiss</button>
                </div>
              </aside>
            )}
            <section aria-label="Your books" className="rounded-2xl border border-ink/20 p-4">
              <h2 className="font-serif text-2xl">Your books</h2>
              <p className="mt-2 text-sm text-muted">Pages, photos and notes stay in this browser. Clearing site data removes them; there is no account sync.</p>
              {!libraryReady ? <p role="status">Opening your library…</p> : library.length === 0 ? <p className="mt-3 text-sm">No saved books yet. Start reading below.</p> : library.map((item) => <div key={item.id} className="mt-4 border-t border-ink/15 pt-3"><h3 className="font-medium">{item.title}</h3><p className="text-xs text-muted">{item.pages.length} saved {item.pages.length === 1 ? "page" : "pages"} · {langName(item.from)} → {langName(item.to)}</p><div className="mt-2 flex flex-wrap gap-2"><button disabled={saving} onClick={() => void openSaved(item, item.pages.find((p) => p.id === item.lastPage) || item.pages[0])} className="rounded-full bg-ink px-4 py-2 text-sm text-paper">Continue reading: {item.title}</button>{item.pages.map((p) => <button key={p.id} disabled={saving} onClick={() => void openSaved(item, p)} className="rounded-full border border-ink/20 px-3 py-2 text-sm">Page {p.number}{!p.checked ? " · check text" : ""}</button>)}</div></div>)}
              <button onClick={() => { setDemoMode(false); setBookId(null); setSavedPage(null); setTitle(""); setBook(""); }} className="mt-4 text-sm text-maroon underline">Start a new book</button>
            </section>
            <label className="text-sm">{bookId ? "Adding the next page to" : "Book title"}<input aria-label="Book title" maxLength={120} value={title} readOnly={!!bookId} onChange={(e) => setTitle(e.target.value)} placeholder="For example, My Marathi reader" className="mt-2 w-full rounded-xl border border-ink/20 bg-paper p-3" /></label>
            <div className="grid grid-cols-2 gap-3">
              <LangSelect label="The book is in" value={from} onChange={setFrom} disabled={!!bookId} />
              <LangSelect label="I think in" value={to} onChange={setTo} disabled={!!bookId} />
            </div>
            <div className="flex flex-col gap-3">
              <button onClick={pick} disabled={!libraryReady || saving} className="rounded-2xl bg-maroon px-6 py-5 text-lg font-semibold text-paper hover:bg-ink">
                Start reading · photograph a page
              </button>
              <button onClick={trySample} disabled={!libraryReady || saving} className="rounded-2xl border border-ink/20 px-6 py-4 text-ink hover:border-maroon hover:text-maroon">
                Try a sample · no scan or save
              </button>
            </div>
            <p className="text-xs text-muted">The sample uses prewritten example text locally. It makes no provider request and does not change your books or reading statistics unless you explicitly save it.</p>
            {error && <p className="rounded-xl bg-maroon/10 px-4 py-3 text-maroon">{error}</p>}
            <p className="text-sm text-muted">Hold the phone flat over one page, in good light. Page photos are saved in your browser and sent to Sarvam when scanned.</p>
          </motion.section>
        )}

        {stage === "reading" && (
          <motion.section
            key="reading"
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0 }}
            className="mx-auto flex max-w-md flex-col items-center gap-6 px-5 pt-10"
          >
            <div className="relative w-full overflow-hidden rounded-2xl shadow-2xl shadow-ink/20">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {photo && <img src={photo} alt="Your page" className="w-full" />}
              <motion.div
                className="absolute inset-x-0 h-24 bg-gradient-to-b from-transparent via-saffron/40 to-transparent"
                animate={reducedMotion ? undefined : { top: ["-20%", "100%"] }}
                transition={reducedMotion ? { duration: 0 } : { duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
              />
            </div>
            <p className="font-serif text-2xl">Reading the {langName(from)} page…</p>
          </motion.section>
        )}

        {stage === "verify" && savedPage && (
          <section aria-label="Check page text" className="mx-auto grid max-w-6xl gap-6 px-5 py-8 md:grid-cols-2">
            <div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {photo && <img src={photo} alt="Original page for checking extracted text" className="w-full rounded-xl" />}
            </div>
            <div><p className="label">{demoMode ? "Example page · not saved" : `${book} · Page ${savedPage.number}`}</p><h1 className="mt-3 font-serif text-4xl">Check the page text</h1><p className="mt-3 text-sm text-muted">{demoMode ? "This sample uses prewritten example text. It does not scan the image, call a provider or save a book." : "Compare each paragraph with the photo before listening or asking questions. Corrections stay local and do not run OCR again."}</p>{!demoMode && <p className="mt-2 text-sm text-muted">Changing source text clears old answers, translations, evidence and review links. Old recall cards are excluded; your saved reflection stays for rechecking.</p>}
              {drafts.map((text, i) => <label key={i} className="mt-4 block text-sm">Paragraph {i + 1}<textarea aria-label={`Paragraph ${i + 1} text`} value={text} maxLength={2000} disabled={saving} onChange={(e) => setDrafts((all) => all.map((t, j) => j === i ? e.target.value : t))} rows={4} className="mt-2 w-full rounded-xl border border-ink/20 bg-paper p-3 font-deva text-lg" /></label>)}
              <div className="mt-5 flex flex-wrap gap-3"><button disabled={saving} onClick={() => void confirmSource()} className="rounded-full bg-maroon px-5 py-3 text-paper">{saving ? "Saving…" : "Confirm text and read"}</button>{demoMode && <button disabled={saving} onClick={() => void saveSample()} className="rounded-full border border-ink/20 px-4 py-3">Save sample to Your books</button>}<button disabled={saving} onClick={() => setDrafts(savedPage.original.map((b) => b.text))} className="rounded-full border border-ink/20 px-4 py-3">Restore original extraction</button>{savedPage.checked && !demoMode && <button disabled={saving} onClick={() => { setStage("page"); setError(null); }} className="text-sm underline">Cancel corrections</button>}<button disabled={saving} onClick={libraryHome} className="text-sm underline">Back to books</button></div>
              {error && <p role="alert" className="mt-4 text-maroon">{error}</p>}
            </div>
          </section>
        )}

        {stage === "page" && (
          <motion.section
            key="page"
            initial={reducedMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: -12 }}
            className="mx-auto grid max-w-6xl gap-8 px-5 pb-40 pt-4 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:px-10"
          >
            <nav aria-label="Page reading tools" className="rounded-2xl border border-ink/15 bg-paper p-5 md:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="font-serif text-2xl">{book} · Page {savedPage?.number}</h1><p className="text-xs text-muted">{blocks.length} paragraphs · {langName(from)} → {langName(to)} · {demoMode ? "example only · not saved" : "saved on this device"}</p></div><div className="flex flex-wrap gap-3"><button disabled={locked} onClick={editSource} className="text-sm text-maroon underline">Correct page text</button>{demoMode && <button disabled={saving} onClick={() => void saveSample()} className="text-sm text-maroon underline">Save sample to Your books</button>}<button disabled={locked} onClick={libraryHome} className="text-sm underline">Your books / next page</button></div></div>
              <div className="mt-4 flex flex-wrap gap-2">{(["read", "explain", "review"] as const).map((item, i) => <button key={item} disabled={locked} aria-current={step === item ? "step" : undefined} onClick={() => void goStep(item)} className={`rounded-full border border-ink/20 px-5 py-2 capitalize ${step === item ? "bg-ink text-paper" : ""}`}>{i + 1}. {item}</button>)}</div>
              <p className="mt-3 text-sm text-muted">{step === "read" ? "Listen or explore a paragraph, then explain the idea in your words." : step === "explain" ? "Make a reflection, check its evidence, then keep a question for review." : "Revisit questions saved from this page, or add another page to your book."}</p>
              {notice && <p role="status" className="mt-3 text-sm">{notice}</p>}
              <fieldset aria-label="Reading preferences" className="mt-4 flex flex-wrap items-end gap-3 rounded-xl border border-ink/10 p-3">
                <legend className="px-1 text-xs font-medium text-muted">Reading comfort</legend>
                <label className="flex flex-col gap-1 text-xs text-muted">Text size
                  <select aria-label="Reading text size" value={preferences.fontSize} onChange={(event) => setPreferences((current) => ({ ...current, fontSize: Number(event.target.value) }))} className="rounded-lg border border-ink/20 bg-paper px-3 py-2 text-sm text-ink">
                    {[18, 20, 22, 24].map((size) => <option key={size} value={size}>{size}px</option>)}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-xs text-muted">Line spacing
                  <select aria-label="Reading line spacing" value={preferences.lineSpacing} onChange={(event) => setPreferences((current) => ({ ...current, lineSpacing: Number(event.target.value) }))} className="rounded-lg border border-ink/20 bg-paper px-3 py-2 text-sm text-ink">
                    {[1.6, 1.8, 2, 2.2].map((spacing) => <option key={spacing} value={spacing}>{spacing}×</option>)}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-xs text-muted">Page appearance
                  <select aria-label="Reading page appearance" value={preferences.tone} onChange={(event) => setPreferences((current) => ({ ...current, tone: event.target.value === "dark" ? "dark" : "light" }))} className="rounded-lg border border-ink/20 bg-paper px-3 py-2 text-sm text-ink">
                    <option value="light">Light</option><option value="dark">Dark</option>
                  </select>
                </label>
                <p className="basis-full text-xs text-muted">These choices stay in this browser and do not change your backup or reading position.</p>
              </fieldset>
            </nav>
            <div className="md:sticky md:top-6 md:self-start">
              <div className="relative overflow-hidden rounded-2xl shadow-2xl shadow-ink/20">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {photo && <img src={photo} alt="Your page" className="w-full" />}
                {blocks.map((b, i) =>
                  b.box ? (
                    <button
                      key={b.id}
                      aria-label={`Read from paragraph ${i + 1}`}
                      disabled={locked} onClick={() => readFrom(i)}
                      className={`absolute rounded-md transition ${
                        active === i ? "bg-saffron/35 ring-2 ring-saffron" : "hover:bg-saffron/15"
                      }`}
                      style={{
                        left: `${b.box[0] * 100}%`,
                        top: `${b.box[1] * 100}%`,
                        width: `${(b.box[2] - b.box[0]) * 100}%`,
                        height: `${(b.box[3] - b.box[1]) * 100}%`,
                      }}
                    />
                  ) : null,
                )}
              </div>
              <p className="mt-3 text-sm text-muted">{book}</p>
            </div>

            <div id="page-reading" tabIndex={-1} className="flex scroll-mt-24 flex-col gap-6">
              <div hidden={step !== "read"}>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={() => (playing ? stop() : readFrom(active ?? 0))}
                  className="rounded-full bg-maroon px-6 py-3 font-semibold text-paper hover:bg-ink"
                >
                  {playing ? "Stop" : active !== null ? "Read from here" : "Read it to me"}
                </button>
                {from !== to && (
                  <div className="flex rounded-full border border-ink/15 p-1 text-sm">
                    {(["book", "both", "mine"] as const).map((m) => (
                      <button
                        key={m}
                        onClick={() => {
                          stop();
                          setMode(m);
                        }}
                        className={`rounded-full px-3 py-1.5 ${mode === m ? "bg-ink text-paper" : ""}`}
                      >
                        {m === "book" ? langName(from) : m === "mine" ? langName(to) : "Both"}
                      </button>
                    ))}
                  </div>
                )}
                <button
                  onClick={() => (coach ? setCoach(null) : startCoach())}
                  className={`rounded-full border px-4 py-2 text-sm font-medium ${
                    coach ? "border-maroon bg-maroon/10 text-maroon" : "border-ink/15 hover:border-maroon hover:text-maroon"
                  }`}
                >
                  {coach ? "Done reading" : "I'll read it myself"}
                </button>
                <button
                  onClick={sendToFamily}
                  disabled={sharing === "Preparing the audio…"}
                  className="rounded-full border border-ink/15 px-4 py-2 text-sm font-medium hover:border-maroon hover:text-maroon disabled:opacity-50"
                >
                  {parcel ? "Share" : "Send to family"}
                </button>
                <label className="flex items-center gap-2 text-sm text-muted">
                  Speed
                  <input
                    type="range"
                    min={0.7}
                    max={1.3}
                    step={0.1}
                    value={pace}
                    onChange={(e) => setPace(Number(e.target.value))}
                    className="w-20 accent-maroon"
                  />
                </label>
              </div>

              <article className={`flex flex-col gap-4 rounded-xl p-2 ${preferences.tone === "dark" ? "bg-[#241b17] text-[#fff5e8]" : "bg-paper text-ink"}`}>
                {blocks.map((b, i) => {
                  let n = -1;
                  const marks = coach?.i === i ? coach.ok : undefined;
                  return (
                  <p
                    key={b.id}
                    onClick={() => coach && !coach.busy && setCoach({ i })}
                    className={`break-words rounded-xl px-3 py-2 font-deva transition ${
                      coach?.i === i ? "bg-maroon/5 ring-1 ring-maroon/30" : active === i ? "bg-saffron/20" : ""
                    }`}
                    style={{ fontSize: `${preferences.fontSize}px`, lineHeight: preferences.lineSpacing }}
                  >
                    {b.text.split(/(\s+)/).map((w, k) => {
                      if (/\s/.test(w) || !w) return w;
                      n++;
                      const missed = marks ? marks[n] === false : false;
                      return (
                        <span
                          key={k}
                          role="button"
                          tabIndex={0}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (missed) say(w.replace(/[।॥,.;:!?"'“”‘’()]/g, ""), from, 0.7).catch(() => {});
                            else openWord(w, i, e);
                          }}
                          className={`cursor-pointer rounded decoration-2 underline-offset-4 ${
                            missed
                              ? preferences.tone === "dark" ? "bg-maroon/60 text-[#fff5e8] underline decoration-saffron decoration-wavy" : "bg-maroon/15 text-maroon underline decoration-maroon decoration-wavy"
                              : marks
                                ? "text-emerald-800"
                                : "decoration-saffron hover:underline"
                          }`}
                        >
                          {w}
                        </span>
                      );
                    })}
                    {active === i && saying && (
                      <span className="mt-2 block border-l-2 border-maroon pl-3 font-deva text-lg leading-relaxed text-maroon">{saying}</span>
                    )}
                  </p>
                  );
                })}
              </article>
              <ParagraphHelp
                key={`${bookId}:${savedPage?.id}:${savedPage?.revision}:${demoMode ? "example" : "saved"}`}
                bookId={bookId}
                pageId={savedPage?.id ?? null}
                revision={savedPage?.revision ?? null}
                blocks={blocks}
                initialParagraph={active}
                from={from}
                to={to}
              />
              {coach && (
                <div className="rounded-2xl border border-maroon/30 bg-maroon/5 p-5">
                  {coach.ok ? (
                    <CoachResult ok={coach.ok} wpm={coach.wpm} onAgain={() => setCoach({ i: coach.i })} onNext={() => coach.i + 1 < blocks.length && setCoach({ i: coach.i + 1 })} />
                  ) : (
                    <p className="text-ink/80">
                      Hold the button below and read paragraph {coach.i + 1} out loud. Manan will mark any word that needs practice. Tap another paragraph
                      to switch.
                    </p>
                  )}
                </div>
              )}
              <p className="text-sm text-muted">Tap any word for its meaning in {langName(to)}.</p>
              <button disabled={locked} onClick={() => void goStep("explain")} className="mt-5 rounded-full bg-ink px-5 py-3 text-paper">Next: Explain in my words →</button>
              </div>
              <div hidden={step !== "explain"}>
              {demoMode ? <section aria-label="Example explanation" className="rounded-2xl border border-saffron/40 bg-saffron/10 p-5"><p className="label text-maroon">Example · not a saved explanation</p><h2 className="mt-2 font-serif text-2xl">Explain it in your own words</h2><p className="mt-3 text-sm text-muted">This sample shows the kind of connection a reader might make. It is prewritten example content, not your reflection.</p><p className="mt-3 rounded-xl bg-paper p-4">Example: The librarian helps children find stories they can enjoy.</p><blockquote className="mt-3 border-l-2 border-saffron pl-3 font-deva text-sm">{SAMPLE_LINES[1]}</blockquote><button onClick={() => void goStep("review")} className="mt-4 rounded-full bg-ink px-5 py-3 text-paper">Next: Review example →</button></section> : <ReadingReflection key={`${bookId}:${savedPage?.id}:${savedPage?.revision}:${from}:${to}`} lines={pageLines} from={from} to={to} book={book || "A page"} source={source} storageKey={savedPage && bookId ? reflectionKey(bookId, savedPage, to) : undefined} onBusyChange={setChildBusy} onKept={() => { void refreshCards(); setStep("review"); }} onBegin={stop} onLocate={(i) => { stop(); setActive(i); setStep("read"); document.querySelectorAll("article > p")[i]?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "center" }); }} />}

              <button disabled={locked} onClick={() => void goStep("review")} className="mt-5 rounded-full bg-ink px-5 py-3 text-paper">Next: Review saved questions →</button>
              </div>
              {step === "review" && <section id="page-review" aria-label="Review this page" className="rounded-2xl border border-ink/20 p-5"><h2 className="font-serif text-3xl">Make this page stay with you.</h2>{demoMode ? <div className="mt-4 rounded-xl bg-saffron/10 p-4"><p className="label text-maroon">Example question · not saved or scheduled</p><p className="mt-2 font-serif text-xl">Who suggests a new story to each child?</p><details className="mt-3"><summary className="cursor-pointer">Show example answer</summary><p className="mt-2">The librarian suggests a story.</p></details><p className="mt-3 text-sm text-muted">Save the sample to Your books if you want to keep reading it. This example does not change your recall schedule.</p></div> : <><p className="mt-3 text-sm text-muted">{pageCards.length} questions and words saved from this version of the page. Practising early does not change their due dates.</p>{pageCards.map((card) => <details key={card.id} className="mt-4 rounded-xl bg-paper p-3"><summary>{card.q}</summary><p className="mt-2">{card.a}</p></details>)}{!pageCards.length && <p className="mt-3 text-sm">Keep a question from your evidence map, or use Keep this page to generate recall cards.</p>}<div className="mt-5 flex flex-wrap gap-3"><Link href={recallUrl} className="rounded-full bg-maroon px-5 py-3 text-paper">Practise this book aloud →</Link><button disabled={locked} onClick={libraryHome} className="rounded-full border border-ink/20 px-5 py-3">Add the next page / resume another</button></div></>}</section>}
              <AnimatePresence>
                {talk && step === "read" && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="rounded-2xl bg-ink p-5 text-paper"
                  >
                    <p className="text-sm text-paper/60">You asked</p>
                    <p className="mb-3">{talk.question}</p>
                    {talk.answer ? (
                      <>
                        <p className="font-serif text-xl leading-relaxed">{talk.answer}</p>
                        {talk.onPage === false && <p className="mt-2 text-sm text-saffron">This isn&apos;t on the page, so Manan won&apos;t guess.</p>}
                      </>
                    ) : (
                      <p className="text-paper/60">Thinking…</p>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              {kept !== null ? (
                <div className="rounded-2xl border border-maroon/30 bg-maroon/5 p-5">
                  <p className="font-serif text-xl">
                    {kept} {kept === 1 ? "idea" : "ideas"} kept. Manan will ask you tomorrow.
                  </p>
                  <Link href={recallUrl} className="mt-2 inline-block text-maroon underline underline-offset-4">
                    See your recall list
                  </Link>
                </div>
              ) : null}

              {sharing && <p className="text-sm text-ink/70">{sharing}</p>}
              {error && <p className="rounded-xl bg-maroon/10 px-4 py-3 text-maroon">{error}</p>}
            </div>

            <div className="fixed inset-x-0 bottom-0 z-30 flex flex-wrap justify-center gap-3 bg-gradient-to-t from-paper via-paper/95 to-transparent px-4 pb-5 pt-10">
              {coach ? (
                <HoldToTalk label={`Hold and read paragraph ${coach.i + 1}`} busy={locked && !micLive} onRecordingChange={setMicLive} onClip={coachRead} onError={setError} />
              ) : (
                <HoldToTalk label={`Hold to ask in ${langName(to)}`} busy={locked && !micLive} onRecordingChange={setMicLive} onClip={ask} onError={setError} />
              )}
              <button
                onClick={() => demoMode ? void saveSample() : void keep()}
                disabled={locked || (!demoMode && kept !== null)}
                className="rounded-full border border-ink/20 bg-paper px-5 py-3 font-medium hover:border-maroon hover:text-maroon disabled:opacity-50"
              >
                {demoMode ? saving ? "Saving…" : "Save sample to Your books" : keeping ? "Keeping…" : kept !== null ? "Kept" : "Keep this page"}
              </button>
              <button disabled={locked} onClick={libraryHome} className="hidden rounded-full px-4 py-3 text-muted hover:text-ink sm:block">
                New page
              </button>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {lens && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="absolute z-40 w-72 -translate-x-1/2 rounded-2xl bg-ink p-4 text-paper shadow-2xl"
            style={{ left: clampX(lens.x), top: lens.y + 8 }}
          >
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-deva text-2xl">{lens.word}</p>
              <button onClick={() => say(lens.word, from).catch(() => {})} className="text-sm text-saffron hover:underline">
                Hear it
              </button>
            </div>
            {lens.data ? (
              <div className="mt-1 flex flex-col gap-1">
                {lens.data.roman && <p className="text-sm italic text-paper/60">{lens.data.roman}</p>}
                <p className="text-lg">{lens.data.meaning}</p>
                {lens.data.simple && <p className="text-sm text-paper/75">{lens.data.simple}</p>}
                {lens.data.root && lens.data.root !== lens.word && (
                  <p className="text-xs text-paper/50">Root: {lens.data.root}</p>
                )}
                <p className="mt-1 text-xs text-saffron/80">Saved to your word bank</p>
              </div>
            ) : lens.error ? (
              <p className="mt-2 text-sm text-saffron">{lens.error}</p>
            ) : (
              <p className="mt-2 text-sm text-paper/60">Looking it up…</p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      <Footer />
    </main>
  );
}

function CoachResult({ ok, wpm, onAgain, onNext }: { ok: boolean[]; wpm?: number; onAgain: () => void; onNext: () => void }) {
  const good = ok.filter(Boolean).length;
  const all = good === ok.length;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline gap-3">
        <p className="font-serif text-4xl text-maroon">
          {good}/{ok.length}
        </p>
        <p className="text-ink/80">{all ? "Every word, clearly read." : "words read clearly. Tap a marked word to hear it slowly."}</p>
      </div>
      {wpm !== undefined && good > 0 && (
        <p className="text-sm text-ink/70">
          <b className="text-ink">{Math.round(wpm)}</b> correct words a minute. Your week is on the Recall screen.
        </p>
      )}
      <div className="flex gap-2">
        <button onClick={onAgain} className="rounded-full border border-ink/20 px-4 py-2 text-sm hover:border-maroon">
          Try again
        </button>
        <button onClick={onNext} className="rounded-full bg-maroon px-4 py-2 text-sm text-paper">
          Next paragraph
        </button>
      </div>
    </div>
  );
}

function LangSelect({ label, value, onChange, disabled = false }: { label: string; value: LangCode; onChange: (v: LangCode) => void; disabled?: boolean }) {
  return (
    <label className="flex flex-col gap-1 rounded-2xl border border-ink/15 px-4 py-3">
      <span className="text-xs uppercase tracking-widest text-muted">{label}</span>
      <select disabled={disabled} value={value} onChange={(e) => onChange(e.target.value as LangCode)} className="bg-transparent text-lg outline-none">
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.name} · {l.native}
          </option>
        ))}
      </select>
    </label>
  );
}

function clampX(x: number) {
  if (typeof window === "undefined") return x;
  return Math.min(Math.max(x, 152), window.innerWidth - 152);
}

// Phone photos are large; scale to a size that reads well and uploads fast.
async function shrink(file: File): Promise<File> {
  if (file.size < 1.5 * 1024 * 1024 && /jpe?g|png|webp/.test(file.type)) return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, 2200 / Math.max(bitmap.width, bitmap.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bitmap.width * scale);
  c.height = Math.round(bitmap.height * scale);
  c.getContext("2d")!.drawImage(bitmap, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.88));
  return blob ? new File([blob], "page.jpg", { type: "image/jpeg" }) : file;
}
