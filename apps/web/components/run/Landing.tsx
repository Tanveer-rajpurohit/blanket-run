"use client";
import Link from "next/link";
import { useState, type CSSProperties, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useHydrated } from "@/components/app/DemoProvider";
import BrandMark from "@/components/ui/BrandMark";
import { fetchAtlas } from "@/lib/atlas";
import { useDemo, type Role } from "@/lib/demo/store";
import { openNeeds, shortTotal } from "@/lib/places";
import { itemWords, untilWords } from "@/lib/words";
import RunStage from "./RunStage";
import { CHAPTERS } from "./story";

const HOME: Record<Role, { href: string; label: string }> = {
  donor: { href: "/me", label: "My offers" },
  volunteer: { href: "/board", label: "Deliveries" },
  org: { href: "/org", label: "My place" },
  coordinator: { href: "/admin", label: "Review" },
};

function Chapter({ name, side = "left", children }: { name: keyof typeof CHAPTERS; side?: "left" | "right"; children: ReactNode }) {
  return (
    <section className="run-chapter" style={{ "--screens": CHAPTERS[name] } as CSSProperties}>
      <div className={`run-words ${side === "right" ? "run-words-right" : ""}`}>{children}</div>
    </section>
  );
}

const heading = "font-display text-[2rem] leading-[1.08] font-normal tracking-tight text-white md:text-5xl";
const body = "mt-4 max-w-[42ch] text-base leading-relaxed text-[#c9d8e6] md:text-lg";
const solid = "inline-flex min-h-12 items-center rounded-xl bg-[#ffc27a] px-5 font-medium text-[#2a1805] transition-colors duration-150 hover:bg-[#ffd5a0] active:scale-[0.98]";
const outline = "inline-flex min-h-12 items-center rounded-xl border border-white/45 bg-[#0b1730]/40 px-5 font-medium text-white transition-colors duration-150 hover:border-white hover:bg-[#0b1730]/70 active:scale-[0.98]";

const DOORS = [
  { href: "/places", title: "Give", text: "Find a place near you that's short of what you have." },
  { href: "/board", title: "Drive", text: "Pick a delivery on your way home and carry it tonight." },
  { href: "/orgs/new", title: "Run a shelter", text: "Post what you need and see who's bringing it." },
];

export default function Landing() {
  const { data } = useQuery({ queryKey: ["atlas"], queryFn: fetchAtlas });
  const hydrated = useHydrated();
  const session = useDemo((s) => s.session);
  const [digits, setDigits] = useState(0);
  const [isDawn, setDawn] = useState(false);

  const short = (data?.orgs ?? []).filter((o) => o.housesPeople && shortTotal(o) > 0);
  const items = short.reduce((t, o) => t + shortTotal(o), 0);
  // The shelter that runs out of time first is the one in the story.
  const first = short.map((o) => ({ org: o, need: openNeeds(o)[0]! })).sort((a, b) => Date.parse(a.need.neededBy) - Date.parse(b.need.neededBy))[0];
  const mine = hydrated && session ? HOME[session.role] : null;
  const link = `inline-flex min-h-11 items-center px-2 text-sm transition-colors duration-300 ${isDawn ? "text-ink hover:text-ice" : "text-white/85 hover:text-white"}`;

  return (
    <div className="bg-[#0c1832]">
      <a className="skip-link" href="#start">Skip the story</a>
      <header className="fixed inset-x-0 top-0 z-30 flex items-center gap-1 px-5 py-4 md:gap-4 md:px-[4vw]">
        <Link href="/" aria-label="Blanket Run, home" className={`mr-auto flex items-center gap-2 text-xl tracking-tight transition-colors duration-300 md:text-2xl ${isDawn ? "text-ice" : "text-white"}`}>
          <BrandMark size={24} className={isDawn ? "" : "!text-white"} />
          blanket run
        </Link>
        <nav aria-label="Main" className="flex items-center md:gap-4">
          <Link href="/places" className={link}>Places</Link>
          <Link href="/map" className={`${link} max-md:hidden`}>Map</Link>
          <Link href={mine?.href ?? "/login"} className={link}>{mine?.label ?? "Sign in"}</Link>
        </nav>
      </header>

      <main className="relative">
        <RunStage onDigits={setDigits} onDawn={setDawn} />
        <div className="relative z-10 mt-[-100svh]">
          <Chapter name="hero">
            <h1 className="font-display text-[2.6rem] leading-[1.02] font-normal tracking-tight text-white md:text-6xl xl:text-7xl">
              <span className="block">Every blanket.</span> <span className="block">The right shelter.</span> <span className="block">Tonight.</span>
            </h1>
            <p className={body}>Shelters say what they&apos;re short of. Drivers carry it over from the nearest drop point.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/places" className={solid}>Give blankets</Link>
              <Link href="/board" className={outline}>Drive tonight</Link>
            </div>
            <p className="mt-5 min-h-6 text-sm text-[#ffd9a6] tabular-nums">{items > 0 && `${items} items needed tonight at ${short.length} ${short.length === 1 ? "shelter" : "shelters"}.`}</p>
          </Chapter>

          <Chapter name="give" side="right">
            <h2 className={heading}>It starts with a spare blanket.</h2>
            <p className={body}>Leave it at a drop point near you. If you can&apos;t travel, a driver comes to collect it.</p>
          </Chapter>

          <Chapter name="ask">
            <h2 className={heading}>Across the river, a shelter runs short.</h2>
            <p className={body}>The night manager posts what&apos;s missing. Every driver in the city sees it at once.</p>
            {first && (
              <Link href={`/places/${first.org.id}`} className="mt-6 block w-fit max-w-full rounded-xl border border-[#ffc27a]/50 bg-[#0b1730]/80 px-5 py-4 transition-colors duration-150 hover:border-[#ffc27a]">
                <span className="block text-sm text-[#c9d8e6]">{first.org.name}</span>
                <span className="mt-1 block text-lg text-[#ffd9a6]">{first.need.open} {itemWords(first.need.kind, first.need.size, first.need.open)}, {untilWords(first.need.neededBy)}</span>
              </Link>
            )}
          </Chapter>

          <Chapter name="race" side="right">
            <h2 className={heading}>Two drivers tap the same bundle. One gets it.</h2>
            <p className={body}>The claim goes through once, so nobody rides across town for blankets that are gone. The other driver turns to the next shelter that&apos;s short.</p>
          </Chapter>

          <Chapter name="ride">
            <h2 className={heading}>Then it&apos;s just the road.</h2>
            <p className={body}>The bundle is held while the driver heads over to pick it up. If plans change, they give it back and it goes to someone else.</p>
          </Chapter>

          <Chapter name="door" side="right">
            <h2 className={heading}>Four digits at the door.</h2>
            <p className={body}>The shelter reads out a code. The driver types it in, and the blankets are theirs.</p>
            <div className="mt-6 flex gap-2" aria-hidden="true">
              {["4", "0", "7", "2"].map((d, i) => (
                <span key={d} className={`grid h-14 w-11 place-items-center rounded-lg border font-mono text-2xl transition-colors duration-200 ${i < digits ? "border-[#ffc27a] bg-[#ffc27a] text-[#2a1805]" : "border-white/35 bg-[#0b1730]/70 text-transparent"}`}>{d}</span>
              ))}
            </div>
          </Chapter>

          <section id="start" className="run-chapter run-chapter-dawn" style={{ "--screens": CHAPTERS.dawn } as CSSProperties}>
            <div className="run-dawn">
              <h2 className="font-display text-4xl leading-[1.04] font-normal tracking-tight text-ink md:text-6xl">Morning. Everyone slept warm.</h2>
              <p className="mt-4 max-w-[44ch] text-lg text-ink-muted">There&apos;s another cold night coming. Where do you come in?</p>
              <ul className="mt-7 divide-y divide-line border-y border-line">
                {DOORS.map((d) => (
                  <li key={d.href}>
                    <Link href={d.href} className="group flex min-h-16 items-baseline gap-x-6 py-4 max-sm:flex-col">
                      <span className="w-40 shrink-0 text-xl text-ice group-hover:underline group-hover:underline-offset-4">{d.title}</span>
                      <span className="text-ink-muted group-hover:text-ink">{d.text}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
