"use client";
import Link from "next/link";
import { useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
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
    <section id={name} className="run-chapter" style={{ "--screens": CHAPTERS[name] } as CSSProperties}>
      <div className={`run-words ${side === "right" ? "run-words-right" : ""}`}>{children}</div>
    </section>
  );
}

const heading = "font-story text-[2.5rem] leading-[1.02] font-light tracking-[-0.015em] text-balance text-white md:text-6xl";
const body = "mt-4 max-w-[40ch] text-base leading-relaxed text-[#d3dde8] md:text-lg";
/** Scrolls on to the next chapter, so the ride can be started with a click or a key too. */
function setOff(e: MouseEvent) {
  e.preventDefault();
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById("give")?.scrollIntoView({ behavior: calm ? "auto" : "smooth" });
}

const DOORS = [
  { href: "/places", title: "Give", text: "Find a place near you that's short of what you have." },
  { href: "/board", title: "Drive", text: "Carry a bundle across the city tonight." },
  { href: "/orgs/new", title: "Run a shelter", text: "Post what you need and see who's bringing it." },
];

export default function Landing() {
  const { data } = useQuery({ queryKey: ["atlas"], queryFn: fetchAtlas });
  const hydrated = useHydrated();
  const session = useDemo((s) => s.session);
  const [digits, setDigits] = useState(0);
  const [isDawn, setDawn] = useState(false);

  const short = (data?.orgs ?? []).filter((o) => o.housesPeople && shortTotal(o) > 0);
  // The shelter that runs out of time first is the one in the story.
  const first = short.map((o) => ({ org: o, need: openNeeds(o)[0]! })).sort((a, b) => Date.parse(a.need.neededBy) - Date.parse(b.need.neededBy))[0];
  const deadline = first ? untilWords(first.need.neededBy) : "";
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
            <h1 className="font-story text-[3.1rem] leading-[0.98] font-light tracking-[-0.02em] text-white md:text-7xl xl:text-[5.1rem]">
              <span className="block">Someone sleeps</span> <span className="block">warm tonight,</span> <span className="block">because of you.</span>
            </h1>
            <p className={body}>One blanket you don&apos;t need. One ride across a cold city.</p>
            <a href="#give" onClick={setOff} className="run-cue">
              <span className="run-cue-road" aria-hidden="true" />
              Scroll to ride along
            </a>
          </Chapter>

          <Chapter name="give" side="right">
            <h2 className={heading}>It starts in your cupboard.</h2>
            <p className={body}>The blanket nobody uses any more. Leave it at a hall near you, or ask a driver to come for it.</p>
          </Chapter>

          <Chapter name="ask">
            <h2 className={heading}>Across the river, the blankets have run out.</h2>
            <p className={body}>So the night shelter asks the whole city for help.</p>
            {first && (
              <Link href={`/places/${first.org.id}`} className="run-note">
                <span className="run-note-text">
                  Please, we need {first.need.open} {itemWords(first.need.kind, first.need.size, first.need.open)} {deadline === "now" ? "tonight" : deadline}.
                </span>
                <span className="run-note-from">{first.org.name}</span>
              </Link>
            )}
          </Chapter>

          <Chapter name="race" side="right">
            <h2 className={heading}>Two drivers say yes.</h2>
            <p className={body}>One gets the bundle. The other heads for the next shelter that needs help, so nobody rides for nothing.</p>
          </Chapter>

          <Chapter name="ride">
            <h2 className={heading}>Then it&apos;s just the road.</h2>
            <p className={body}>Five blankets, one scooter, and people waiting at the other end.</p>
          </Chapter>

          <Chapter name="door" side="right">
            <h2 className={heading}>They made it.</h2>
            <p className={body}>The shelter reads out four digits, the driver types them in, and every blanket finds its person.</p>
            <div className="mt-6 flex gap-2" aria-hidden="true">
              {["4", "0", "7", "2"].map((d, i) => (
                <span key={d} className={`grid h-14 w-11 place-items-center rounded-lg border font-mono text-2xl transition-colors duration-200 ${i < digits ? "border-[#ffc27a] bg-[#ffc27a] text-[#2a1805]" : "border-white/35 bg-[#0b1730]/70 text-transparent"}`}>{d}</span>
              ))}
            </div>
          </Chapter>

          <section id="start" className="run-chapter run-chapter-dawn" style={{ "--screens": CHAPTERS.dawn } as CSSProperties}>
            <div className="run-dawn">
              <h2 className="font-story text-5xl leading-none font-light tracking-[-0.02em] text-ink md:text-7xl">Morning. Everyone slept warm.</h2>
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
