import Link from "next/link";
import { Wordmark } from "./Wordmark";

export function Footer() {
  return (
    <footer className="bg-[#f3ede4] px-6 pt-10 md:px-12">
      <div className="flex flex-col justify-between gap-6 md:flex-row">
        <p className="text-sm text-ink/70">
          <span className="font-deva">श्रवण · मनन · निदिध्यासन</span> — hear it, reflect on it, keep it
        </p>
        <nav className="label flex flex-wrap gap-6 text-ink/60">
          <Link href="/read" className="hover:text-maroon">Read</Link>
          <Link href="/books" className="hover:text-maroon">Your books</Link>
          <Link href="/recall" className="hover:text-maroon">Recall</Link>
          <Link href="/#how" className="hover:text-maroon">How it works</Link>
          <Link href="/help" className="hover:text-maroon">Help</Link>
          <Link href="/languages" className="hover:text-maroon">Languages</Link>
          <Link href="/help#privacy" className="hover:text-maroon">Privacy</Link>
          <a href="https://github.com/jaggudada333/Manan" target="_blank" rel="noreferrer" className="hover:text-maroon">GitHub</a>
        </nav>
      </div>
      <div className="mt-8">
        <Wordmark />
      </div>
    </footer>
  );
}
