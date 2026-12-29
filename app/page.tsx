import Link from "next/link";
import { Hero3D } from "@/components/Hero3D";
import { Nav } from "@/components/Nav";
import { HearSection } from "@/components/HearSection";
import { MistReveal } from "@/components/MistReveal";
import { RecallOrb } from "@/components/RecallOrb";
import { ScriptTunnel } from "@/components/ScriptTunnel";
import { Footer } from "@/components/Footer";
import { WordRain } from "@/components/WordRain";

const PITCH = [
  {
    title: "The problem",
    body: "A printed page can become difficult when the book is in one language and your explanation language is another. One hard word can interrupt reading.",
  },
  {
    title: "What Manan does",
    body: "Read or photograph a page, hear it, explain it in your words, check exact source quotations and save a question for later spoken recall.",
  },
  {
    title: "Who it is for",
    body: "The first audience is students reading Marathi material who prefer explanations in Hindi. It also supports other saved language pairs and readers who prefer audio.",
  },
];

const PRODUCTS = ["Sarvam Vision", "Bulbul", "Saaras", "Sarvam Translate", "Sarvam 105B", "Sarvam Prism", "Token Factory", "Dictate", "Content Studio", "Voice Agents · private", "Cowork · private"];

const STEPS = [
  { name: "Snap", body: "Photograph a printed page in any of 11 Indian languages.", uses: "Sarvam Vision" },
  { name: "Listen", body: "Hear it read aloud: in the book's language, in yours, or both, sentence by sentence. Tap any word to see what it means.", uses: "Bulbul · Translate · Transliterate" },
  { name: "Read along", body: "Read a paragraph out loud yourself. Manan marks the words you stumbled on and plays them slowly.", uses: "Saaras" },
  { name: "Ask", body: "Ask anything about the page, out loud, and hear the answer. If the page doesn't say, Manan won't guess.", uses: "Saaras · Sarvam 105B" },
  { name: "Recall", body: "Keep the page. Over the next days, answer questions on its ideas and words out loud. Prism scores how much you remembered and spaces the next one out.", uses: "Sarvam 105B · Sarvam Prism" },
];

export default function Home() {
  return (
    <main className="overflow-x-clip">
      <Nav overlay />

      {/* Hero */}
      <section className="relative h-[100svh] min-h-[640px] bg-[radial-gradient(120%_90%_at_70%_20%,#f6eeea_0%,#e9dcd8_55%,#d9cac6_100%)]">
        <Hero3D />
        <div className="absolute inset-x-0 bottom-0 px-6 pb-14 md:px-12 md:pb-20">
          <p className="label text-ink/60">Track 01 — Read more books</p>
          <h1 className="display mt-5 text-[clamp(3rem,7.2vw,6rem)]">
            <span className="text-ink/35">Read any page.</span>
            <br />
            Remember it.
          </h1>
          <p className="mt-6 max-w-md text-[17px] leading-relaxed text-ink/70">
            Read a page in its language, explain it in your own words and check the answer against exact source text. The sample starts only when you choose it.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-6">
            <Link href="/read" className="rounded-full bg-ink px-6 py-3.5 text-[15px] font-medium text-paper hover:bg-maroon">
              Start reading →
            </Link>
            <Link href="/read?sample=1" className="border-b border-ink/40 pb-0.5 text-[15px] hover:border-maroon hover:text-maroon">
              Try a local sample →
            </Link>
          </div>
        </div>
      </section>

      {/* Pitch */}
      <section id="pitch" className="bg-[#f3ede4] px-6 py-28 md:px-12">
        <p className="label text-ink/50">Sarvam Year-End Hackathon · Track 01 · Read more books</p>
        <h2 className="display mt-6 text-[clamp(2.6rem,6vw,5rem)]">
          <span className="text-ink/35">The book is in Marathi.</span>
          <br />
          The reader thinks in Hindi.
        </h2>
        <div className="mt-20 grid gap-12 border-t border-ink/10 pt-12 md:grid-cols-3">
          {PITCH.map((p) => (
            <div key={p.title}>
              <h3 className="label text-maroon">{p.title}</h3>
              <p className="mt-4 text-[15px] leading-relaxed text-ink/75">{p.body}</p>
            </div>
          ))}
        </div>
        <div className="mt-16 flex flex-wrap items-baseline gap-x-8 gap-y-3 border-t border-ink/10 pt-8">
          <span className="label text-ink/50">Built on</span>
          {PRODUCTS.map((p) => (
            <span key={p} className="display text-xl">
              {p}
            </span>
          ))}
        </div>
      </section>

      <section aria-labelledby="journey-heading" className="px-6 py-24 md:px-12">
        <p className="label text-maroon">One page, one reading journey</p>
        <h2 id="journey-heading" className="display mt-5 text-[clamp(2.5rem,5vw,4.5rem)]">Read → Explain → Review</h2>
        <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-ink/15 bg-ink/15 md:grid-cols-3">
          <article className="bg-paper p-7"><p className="label text-maroon">Read</p><h3 className="mt-4 font-serif text-2xl">Hear the printed line</h3><p className="mt-3 text-[15px] leading-relaxed text-ink/70">Check the extracted paragraph, listen in Marathi or Hindi and tap a word to see it in context.</p></article>
          <article className="bg-paper p-7"><p className="label text-maroon">Explain</p><h3 className="mt-4 font-serif text-2xl">Write your own meaning</h3><p className="mt-3 text-[15px] leading-relaxed text-ink/70">Example: “The librarian helps children choose stories.” Manan connects that reflection to exact source quotations.</p></article>
          <article className="bg-paper p-7"><p className="label text-maroon">Review</p><h3 className="mt-4 font-serif text-2xl">Keep one question</h3><p className="mt-3 text-[15px] leading-relaxed text-ink/70">Example: “Who helps the children choose a story?” Answer aloud later. The result is recorded as feedback, not a certification.</p></article>
        </div>
        <p className="mt-5 text-sm text-ink/60">Loading the Marathi sample uses prewritten example text locally, with no scan or provider request. Optional audio and study tools still run only when you choose them.</p>
      </section>

      <ScriptTunnel />
      <HearSection />
      <WordRain />
      <MistReveal />
      <RecallOrb />

      <section aria-labelledby="reflect-heading" className="px-6 py-24 md:px-12">
        <p className="label text-maroon">After the last line</p>
        <h2 id="reflect-heading" className="display mt-6 text-[clamp(2.4rem,5vw,4.2rem)]">What did you take from it?</h2>
        <div className="mt-12 grid gap-8 border-t border-ink/15 pt-8 md:grid-cols-3">
          <article><h3 className="font-serif text-2xl">Say it in your words.</h3><p className="mt-3 text-[15px] leading-relaxed text-ink/70">Dictate a reflection, check your ideas against exact page quotes, then keep a question for tomorrow. Translate the recorded explanation into family audio and subtitles when you choose.</p></article>
          <article><p className="label mb-3 text-maroon">Private · Voice Agents</p><h3 className="font-serif text-2xl">Talk the page through.</h3><p className="mt-3 text-[15px] leading-relaxed text-ink/70">Explain what you understood in a short teach-back conversation. Follow the transcript and return to the page when an idea needs another look.</p></article>
          <article><p className="label mb-3 text-maroon">Private · Cowork</p><h3 className="font-serif text-2xl">Choose what comes next.</h3><p className="mt-3 text-[15px] leading-relaxed text-ink/70">Turn selected notes and actual recall results into a brief study review. An editable Word document is optional; private tools require the owner’s access code.</p></article>
        </div>
        <Link href="/use-cases#reading-tools" className="mt-8 inline-block border-b border-maroon/40 pb-1 text-sm text-maroon hover:border-maroon">See the tools and where to find them →</Link>
      </section>

      {/* How it works */}
      <section id="how" className="bg-[#f3ede4] px-6 py-28 md:px-12">
        <p className="label text-ink/50">06 — How it works</p>
        <h2 className="display mt-6 text-[clamp(2.4rem,5vw,4.2rem)]">
          <span className="text-ink/35">Reading is easy.</span>
          <br />
          Remembering is the hard part.
        </h2>
        <ol className="mt-16 border-t border-ink/10">
          {STEPS.map((s, i) => (
            <li key={s.name} className="grid gap-3 border-b border-ink/10 py-8 md:grid-cols-[80px_220px_1fr_260px] md:items-baseline">
              <span className="label text-ink/40">0{i + 1}</span>
              <span className="display text-3xl">{s.name}</span>
              <p className="max-w-lg text-[15px] leading-relaxed text-ink/70">{s.body}</p>
              <span className="label text-ink/45 md:text-right">{s.uses}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* Call to action */}
      <section className="flex flex-col items-start justify-between gap-10 bg-[#1d1612] px-6 py-24 text-paper md:flex-row md:items-center md:px-12">
        <h2 className="display text-[clamp(2.6rem,5.5vw,4.6rem)]">
          <span className="text-paper/45">Pick up the book</span>
          <br />
          on your shelf.
        </h2>
        <Link href="/read" className="rounded-full bg-paper px-6 py-3.5 text-[15px] font-medium text-ink hover:bg-saffron">
          Snap a page →
        </Link>
      </section>

      <Footer />
    </main>
  );
}
