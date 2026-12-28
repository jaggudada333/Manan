import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/Footer";
import { Nav } from "@/components/Nav";
import { PageHead } from "@/components/PageHead";

export const metadata: Metadata = { title: "Use cases — Manan" };

const PEOPLE = [
  {
    who: "Students",
    line: "A Marathi-medium textbook, a Hindi-speaking child.",
    body: "Snap the chapter, hear it in both languages sentence by sentence, and ask what a paragraph means out loud. Recall brings the key ideas back before the exam.",
  },
  {
    who: "Grandparents",
    line: "Old favourites, eyes that tire quickly.",
    body: "Manan reads the page in a calm voice at a slower pace. Large text, one big button to ask a question, no typing anywhere.",
  },
  {
    who: "Parents and children",
    line: "Reading together in a language one of you reads slowly.",
    body: "The child reads a paragraph aloud and Manan marks the words that need practice, with a words-per-minute score that grows over the week.",
  },
  {
    who: "New readers of a language",
    line: "You speak Tamil at home but never learnt to read it.",
    body: "Tap any word for its sound in Latin letters and its meaning in your language. Every word you look up comes back later as a recall card.",
  },
  {
    who: "Teachers",
    line: "Thirty children, one copy of the story.",
    body: "Snap the page, play it to the class in two languages, and download the audio to share with parents on WhatsApp.",
  },
  {
    who: "Libraries and book clubs",
    line: "A shelf of regional books nobody borrows.",
    body: "Make every book on the shelf readable by anyone in the room, whatever script they grew up with.",
  },
];

const READING_TOOLS = [
  { name: "Put your understanding into words", product: "Dictate", body: "Record a short reflection, review the cleaned text and save the note in this browser." },
  { name: "Trace an idea back to the page", product: "Token Factory · Gemma 4", body: "Connect your reflection to exact page quotations. Jump to the paragraph and keep a question for recall." },
  { name: "Share your explanation in another language", product: "Content Studio", body: "Turn your recorded reflection into translated audio and subtitles. Review it before sending it to family." },
  { name: "Explain the page back, out loud", product: "Voice Agents · Private access", body: "Have a short teach-back conversation in Hindi, Marathi or English, with page-based questions and a visible transcript." },
  { name: "Turn selected notes into your next session", product: "Cowork · Private access", body: "Choose the reflection, conversation and recorded recall results to include. Get a brief review, or explicitly request an editable Word document." },
  { name: "Revisit what you actually missed", product: "Prism · Recall", body: "Answer saved questions aloud. Recorded recall outcomes help you decide what to revisit; an old card without a result stays ungraded." },
];

const FAMILY = [
  { step: "01", name: "Snap", body: "Photograph the page your child, parent or student needs." },
  { step: "02", name: "Pick their language", body: "Manan turns the page into speech in the language they think in, slowly if they like." },
  { step: "03", name: "Send it", body: "Use “Send to family” to prepare downloadable page audio, then share it through WhatsApp." },
];

export default function UseCases() {
  return (
    <main className="min-h-screen">
      <Nav />
      <PageHead
        crumb="Use cases"
        dim="Every reader in the house."
        title="One book."
        intro="Manan is for anyone holding a printed page in a language they speak better than they read."
        aside={<aside aria-label="Your reading path" className="relative rounded-2xl border border-ink/15 bg-[#f8f2e7] p-6 shadow-[8px_8px_0_0_rgba(122,31,43,0.06)] sm:p-8">
          <div className="flex items-center justify-between gap-4 border-b border-ink/15 pb-5"><p className="label text-maroon">A page, made yours</p><span aria-hidden="true" className="font-serif text-3xl text-maroon">मनन</span></div>
          <h2 className="display mt-6 text-3xl leading-tight sm:text-4xl">Hear it.<br /><span className="text-ink/45">Make sense of it.</span><br />Come back to it.</h2>
          <ol className="mt-7 divide-y divide-ink/10">
            {[{ title: "Follow the words", text: "Listen in the book’s language, yours, or both." }, { title: "Find your own explanation", text: "Record a thought and check it against page quotes." }, { title: "Keep one question", text: "Return to the idea with spoken recall." }].map((step, i) => <li key={step.title} className="flex gap-4 py-4"><span className="label pt-1 text-maroon">0{i + 1}</span><div><p className="font-serif text-xl">{step.title}</p><p className="mt-1 text-sm leading-relaxed text-ink/65">{step.text}</p></div></li>)}
          </ol>
          <div className="mt-4 rounded-xl bg-maroon px-5 py-4 text-paper"><p className="label text-paper/65">Private study tools</p><p className="mt-2 text-sm leading-relaxed">Talk it through with Voice Agents. Build your next reading session with Cowork. Owner access required.</p></div>
          <a href="#reading-tools" className="mt-6 inline-block border-b border-maroon/40 pb-1 text-sm text-maroon hover:border-maroon">Explore the reading tools ↓</a>
        </aside>}
      />

      <section className="mx-6 grid gap-px overflow-hidden rounded-xl border border-ink/10 bg-ink/10 md:mx-12 md:grid-cols-2 lg:grid-cols-3">
        {PEOPLE.map((p, i) => (
          <article key={p.who} className="flex flex-col gap-3 bg-paper p-7">
            <p className="label text-ink/40">{String(i + 1).padStart(2, "0")}</p>
            <h2 className="display text-3xl">{p.who}</h2>
            <p className="font-serif text-lg italic text-maroon">{p.line}</p>
            <p className="text-[15px] leading-relaxed text-ink/70">{p.body}</p>
          </article>
        ))}
      </section>

      <section id="reading-tools" className="scroll-mt-24 px-6 pt-24 md:px-12" aria-labelledby="reading-tools-heading">
        <p className="label text-maroon">Beyond listening</p>
        <div className="mt-5 flex flex-wrap items-end justify-between gap-6"><h2 id="reading-tools-heading" className="display max-w-2xl text-[clamp(2.2rem,4.5vw,3.8rem)]">A thought worth keeping.<br /><span className="text-ink/40">A way to return to it.</span></h2><Link href="/read?sample=1" className="rounded-full bg-ink px-5 py-3 text-sm text-paper hover:bg-maroon">Start with the sample page →</Link></div>
        <div className="mt-10 grid gap-x-10 sm:grid-cols-2 xl:grid-cols-3">{READING_TOOLS.map((tool) => <article key={tool.name} className="border-t border-ink/15 py-7"><p className="label text-maroon">{tool.product}</p><h3 className="mt-4 font-serif text-2xl leading-snug">{tool.name}</h3><p className="mt-3 text-[15px] leading-relaxed text-ink/70">{tool.body}</p></article>)}</div>
        <p className="mt-4 max-w-3xl text-sm leading-relaxed text-ink/60">Load a page, then scroll to “What did this page mean to you?” for reflections, evidence maps and translated audio. “A conversation, then a plan” contains the private agent tools. Opening this page starts no recording or AI generation.</p>
      </section>

      <section className="grid gap-12 px-6 py-24 md:grid-cols-2 md:px-12">
        <div>
          <p className="label text-ink/50">One page, two scripts</p>
          <p className="mt-6 font-deva text-[clamp(1.8rem,3.5vw,2.8rem)] leading-snug">ग्रंथपाल काका प्रत्येकाला एक नवीन गोष्ट सुचवतात.</p>
          <p className="mt-3 font-deva text-xl text-ink/60">लाइब्रेरियन काका हर किसी को एक नई कहानी सुझाते हैं।</p>
          <p className="mt-2 text-ink/50">“The librarian suggests a new story to everyone.”</p>
        </div>
        <div className="flex flex-col justify-end gap-4 text-[15px] leading-relaxed text-ink/70">
          <p>
            The book is in Marathi. The reader thinks in Hindi. In <b>Both</b> mode Manan reads each sentence from the page, then says it again in Hindi, so the reader follows the original text and still understands every line.
          </p>
          <Link href="/read?sample=1" className="w-fit rounded-full bg-ink px-5 py-3 text-paper hover:bg-maroon">
            Try this page →
          </Link>
        </div>
      </section>

      <section className="bg-[#1d1612] px-6 py-24 text-paper md:px-12">
        <p className="label text-paper/50">For families on WhatsApp</p>
        <h2 className="display mt-6 text-[clamp(2.4rem,5vw,4rem)]">
          <span className="text-paper/45">Read it here.</span>
          <br />
          Hear it there.
        </h2>
        <div className="mt-14 grid gap-10 md:grid-cols-3">
          {FAMILY.map((f) => (
            <div key={f.step} className="border-t border-paper/15 pt-6">
              <p className="label text-saffron">Step {f.step}</p>
              <h3 className="display mt-3 text-2xl">{f.name}</h3>
              <p className="mt-3 text-[15px] leading-relaxed text-paper/65">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-10 px-6 py-24 md:grid-cols-[1fr_1.2fr] md:px-12">
        <div>
          <p className="label text-ink/50">Made for elders</p>
          <h2 className="display mt-6 text-[clamp(2.2rem,4.5vw,3.6rem)]">Nothing to type. Nothing to learn.</h2>
        </div>
        <ul className="grid gap-6 text-[15px] leading-relaxed text-ink/70 sm:grid-cols-2">
          <li>
            <b className="text-ink">One big button.</b> Hold it and speak, let go and Manan answers.
          </li>
          <li>
            <b className="text-ink">Slow voice.</b> Bring the reading speed down to 0.7× and keep it there.
          </li>
          <li>
            <b className="text-ink">No account.</b> Your pages and cards stay on your own phone.
          </li>
          <li>
            <b className="text-ink">Add to home screen.</b> Opens like an app, straight to the camera.
          </li>
        </ul>
      </section>

      <Footer />
    </main>
  );
}
