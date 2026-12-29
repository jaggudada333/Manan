import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { Nav } from "@/components/Nav";
import { PageHead } from "@/components/PageHead";

export const metadata: Metadata = { title: "Help — Manan" };

const TOPICS: { title: string; items: [string, string][] }[] = [
  {
    title: "Getting started",
    items: [
      ["How do I take a good photo of a page?", "Lay the book flat in daylight, hold the phone straight above it and fill the screen with one page. Shadows across the text and pages photographed at a steep angle are the most common reasons for missed lines."],
      ["Can I continue a book later?", "Yes. Give the book a title, scan a page and check its text. Your books lets you resume a saved page or add the next one. The language pair is fixed for that book. Everything stays on this browser; there is no cross-device sync."],
      ["Does the sample scan a page or save a book?", "No. The sample uses prewritten example text locally, with no OCR or provider request. It stays out of Your books and reading statistics unless you choose Save sample to Your books."],
      ["Can I search my saved reading?", "Yes. Your books searches page text, saved vocabulary and reflections on this device. Open result returns to its saved page; notes from an older source revision are labelled historical."],
      ["Can I fix a scanning mistake?", "Yes. Check page text appears after scanning. Edit each paragraph locally, then Confirm text and read. Correct page text lets you return later. Changes clear old AI results and exclude recall cards tied to the old version; your saved reflection is preserved for rechecking."],
      ["Do I need an account?", "No. Open the site, snap a page and listen. Nothing asks for your name, email or phone number."],
      ["Can I use it like an app?", "Yes. In Chrome on Android tap ⋮ then “Add to Home screen”. On iPhone, in Safari tap Share then “Add to Home Screen”."],
    ],
  },
  {
    title: "Listening and reading along",
    items: [
      ["What do the three reading buttons do?", "The first reads the page in the book's own language. The second reads it in the language you chose for yourself. Both reads each sentence from the page and then says it again in your language."],
      ["Can I change how the page looks?", "Reading comfort lets you choose text size, line spacing and light or dark page presentation. These choices are saved in this browser and are not part of your backup."],
      ["How does the read-along coach score me?", "Tap “I'll read it myself”, hold the button and read the paragraph aloud. Manan compares what it heard with the printed words, marks the ones that need practice and shows how many words a minute you read correctly. Tap a marked word to hear it slowly."],
      ["I hear nothing on my iPhone.", "Check the silent switch on the side of the phone, then tap the play button once more. iPhones only allow sound after you touch the page."],
    ],
  },
  {
    title: "Words, questions and recall",
    items: [
      ["What happens when I tap a word?", "You see it in Latin letters, its meaning in your language as used in that sentence, and its root word. You can hear it spoken. The word is saved to your word bank."],
      ["Can I ask anything?", "Hold the button and ask about the page. Manan answers only from what is printed on it and says so when the page does not have the answer."],
      ["How does recall decide when to ask me again?", "After you keep a page, Manan picks its key ideas. You answer each one out loud; Sarvam Prism scores how much you remembered. Good answers push the next question further away: 1, 3, 7, 16 and then 35 days."],
      ["What is the reading streak?", "Every day you read at least one page counts towards your streak. The goal of ten pages a day is shown on the Recall screen, with your words-per-minute over the last week."],
    ],
  },
  {
    title: "Reflections and study tools",
    items: [
      ["Where are the new reading tools?", "Create or resume a book on Read, check the extracted text, then choose Explain. You can record or type a reflection, connect ideas to exact page quotes and keep a question for recall. Dictate cleans recorded notes; Token Factory / Gemma 4 builds the evidence map."],
      ["Can I share my own explanation in another language?", "Record a reflection, choose your family’s language and select “Create translated audio + subtitles”. Content Studio uses the original recording, not later edits to the note. Check status to retrieve the existing result instead of generating again. Review the translation before sharing."],
      ["Where are Voice Agents and Cowork?", "In Explain, expand “Optional: family audio and private study tools”, then find “A conversation, then a plan”. These are private tools and require the owner’s access code. Voice Agents provides a short page-based teach-back conversation in Hindi, Marathi or English. Cowork creates a review from the page and only the additional notes, conversation turns and recall items you select."],
      ["Does Cowork always create a Word document?", "No. A brief text review is the default. Select the Word checkbox only when you need a document. After a reload or an interrupted wait, use “Check existing review” before generating another review. Stopping the browser wait may not stop provider processing or charges."],
    ],
  },
  {
    title: "Privacy",
    items: [
      ["How do browser backups work?", "Open Your books, then Export backup to download a version 1 JSON file. It contains your local books, page photos, text, reading progress, reflections, cards and reading history, but not API keys or owner codes. Restore validates file size and relationships before writing. Merge keeps existing data unless IDs conflict; Replace requires confirmation. Backups can contain sensitive reading material."],
      ["Where do my photos go?", "The photo is saved locally in this browser with its book and page so you can resume without scanning again. It is also sent to Sarvam AI for text extraction. Manan does not keep a separate application-server copy. Recorded speech is sent to Sarvam for the action you choose: transcription, a reflection, translated audio or a voice conversation. Explicit Cowork reviews send the page and selected context to the private provider account, where conversation history and artifacts can remain."],
      ["Where are my pages, cards and streak kept?", "Books, page photos, corrected text, reading position, reflections, recorded reflection clips, evidence maps, cards, word-bank items and streak data stay in this browser. Clearing site data removes them. If you explicitly include material in an agent review, a copy is sent to Sarvam and can remain in that private conversation."],
      ["When is the microphone on?", "Hold-to-talk records while pressed. Reflection recording runs until you stop or reaches its 25-second limit. Private teach-back starts only after you press Start and grant permission; it stops after 90 seconds or when you press Stop, leave the page or hide the tab."],
    ],
  },
];

export default function Help() {
  return (
    <main className="min-h-screen">
      <Nav />
      <PageHead crumb="Help" dim="Questions," title="answered." intro="Find the reading, reflection and private study tools—and understand what happens to your data." />
      <div className="grid gap-16 px-6 pb-24 md:grid-cols-[220px_1fr] md:px-12">
        <nav className="label hidden flex-col gap-4 text-ink/55 md:flex">
          {TOPICS.map((t, i) => (
            <a key={t.title} href={`#t${i}`} className="hover:text-maroon">
              {t.title}
            </a>
          ))}
        </nav>
        <div className="flex flex-col gap-16">
          {TOPICS.map((t, i) => (
            <section key={t.title} id={t.title === "Privacy" ? "privacy" : `t${i}`} className="scroll-mt-24">
              <h2 className="display text-3xl">{t.title}</h2>
              <div className="mt-6 border-t border-ink/10">
                {t.items.map(([q, a]) => (
                  <details key={q} className="group border-b border-ink/10 py-5">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-[17px]">
                      {q}
                      <span className="text-xl text-maroon transition group-open:rotate-45">+</span>
                    </summary>
                    <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-ink/70">{a}</p>
                  </details>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
      <Footer />
    </main>
  );
}
