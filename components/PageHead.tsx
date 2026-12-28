import type { ReactNode } from "react";

// The top of an inside page: breadcrumb, large title, one line of intro.
export function PageHead({ crumb, title, dim, intro, aside }: { crumb: string; title: string; dim?: string; intro: string; aside?: ReactNode }) {
  return (
    <header className={`px-6 pb-14 pt-16 md:px-12 md:pt-24 ${aside ? "grid items-center gap-12 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16" : ""}`}><div>
      <p className="label text-ink/50">Manan&nbsp;&nbsp;/&nbsp;&nbsp;{crumb}</p>
      <h1 className="display mt-6 max-w-4xl text-[clamp(2.8rem,6.5vw,5.4rem)]">
        {dim && (
          <>
            <span className="text-ink/35">{dim}</span>
            <br />
          </>
        )}
        {title}
      </h1>
      <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-ink/70">{intro}</p>
    </div>{aside}
    </header>
  );
}
