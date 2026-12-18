import Link from "next/link";
import BrandMark from "@/components/ui/BrandMark";
import { mockSummary } from "@/lib/mock";

export default function Home() {
  return (
    <>
      <a className="skip-link" href="#run">
        Skip to content
      </a>
      <header className="fixed inset-x-0 top-0 z-40 flex items-center justify-between px-5 py-4 text-snow sm:px-10">
        <span className="flex items-center gap-2 font-display text-lg font-semibold">
          <BrandMark className="text-amber" /> Blanket Run
        </span>
        <Link
          href="/board"
          className="rounded-lg border border-night-line px-4 py-2 text-sm hover:bg-night-soft"
        >
          Open the board
        </Link>
      </header>
      <main
        id="run"
        className="relative grid min-h-dvh place-items-center overflow-hidden bg-night px-5 text-snow"
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_100%,#26405c_0%,transparent_60%)]"
        />
        <div className="relative max-w-3xl text-center">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-amber">
            Winter Hacks 2026
          </p>
          <h1 className="mt-4 font-display text-5xl font-semibold leading-[1.05] sm:text-7xl">
            Every blanket.
            <br />
            The right shelter.
            <br />
            <span className="text-amber">Tonight.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-base text-snow/70 sm:text-lg">
            A live board that gets donated blankets and jackets to the shelters
            that need them, with no double claims.
          </p>
          <p className="mt-6 font-mono text-sm text-snow/60">
            {mockSummary.blanketsWaiting} blankets waiting ·{" "}
            {mockSummary.sheltersShort} shelters short tonight
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              href="/board"
              className="inline-flex min-h-11 items-center rounded-lg bg-amber px-5 py-3 text-sm font-medium text-night hover:bg-[var(--amber-hover)]"
            >
              Open the board
            </Link>
          </div>
        </div>
      </main>
    </>
  );
}
