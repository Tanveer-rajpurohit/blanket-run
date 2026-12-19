"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useHydrated } from "@/components/app/DemoProvider";
import { useDemo, type Role } from "@/lib/demo/store";
import { CRYSTAL, LANTERN } from "./marks";

/** The real map glyphs, drawn small. LANTERN and CRYSTAL are static artwork, never user text. */
export function Glyph({ kind, state }: { kind: "lantern" | "crystal" | "group"; state: string }) {
  if (kind === "group")
    return (
      <span aria-hidden="true" className={`ice-mark is-cluster ${state} pointer-events-none`}>
        <span className="ice-mark-glyph" style={{ ["--disk" as string]: "32px" }}>3</span>
      </span>
    );
  return (
    <span aria-hidden="true" className={`ice-mark is-${kind} ${state} pointer-events-none origin-center scale-75`}>
      <span className="ice-mark-glyph" dangerouslySetInnerHTML={{ __html: kind === "lantern" ? LANTERN : CRYSTAL }} />
    </span>
  );
}

const rows: { glyph: ReactNode; title: string; body: string }[] = [
  { glyph: <Glyph kind="lantern" state="is-lit" />, title: "Night shelter", body: "People sleep here." },
  { glyph: <Glyph kind="crystal" state="is-verified" />, title: "Drop point", body: "Bring blankets and jackets here." },
  { glyph: <Glyph kind="lantern" state="is-warm" />, title: "Glowing orange", body: "Short of items tonight." },
  { glyph: <Glyph kind="crystal" state="is-frost" />, title: "Pale outline", body: "Not verified yet. Walk in only." },
  { glyph: <Glyph kind="group" state="is-cool" />, title: "Number in a circle", body: "Several places. Tap to zoom in." },
];

export default function MapKey() {
  // null: open on large screens, closed on phones, until the person chooses.
  const [open, setOpen] = useState<boolean | null>(null);
  const panel = open === null ? "hidden lg:block" : open ? "block" : "hidden";
  const button = open === null ? "lg:hidden" : open ? "hidden" : "";

  return (
    <div className="absolute bottom-12 left-4 z-10 md:left-8">
      <button type="button" onClick={() => setOpen(true)} aria-expanded={false} aria-controls="map-key"
        className={`${button} inline-flex min-h-11 items-center rounded-xl border border-line bg-frost-raised px-4 text-sm font-medium text-ink shadow-sheet hover:border-ice-soft hover:bg-mist active:scale-[0.98]`}>
        What do the icons mean?
      </button>
      <section id="map-key" aria-labelledby="map-key-title" className={`${panel} w-72 rounded-2xl border border-line bg-frost-raised p-4 shadow-sheet`}>
        <div className="flex items-center justify-between">
          <h2 id="map-key-title" className="text-sm font-medium text-ink">Map key</h2>
          <button type="button" onClick={() => setOpen(false)} aria-expanded={true} aria-controls="map-key" className="-mr-2 min-h-11 rounded-lg px-2 text-sm font-medium text-ink-muted hover:bg-mist hover:text-ink">
            Hide
          </button>
        </div>
        <ul className="mt-1 space-y-2">
          {rows.map((r) => (
            <li key={r.title} className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center">{r.glyph}</span>
              <span className="text-sm leading-tight">
                <span className="block font-medium text-ink">{r.title}</span>
                <span className="block text-ink-muted">{r.body}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

const homeFor: Record<Role, string> = { donor: "/me", volunteer: "/board", org: "/org", coordinator: "/admin" };

/** "Sign in", or the signed-in person's name linking to their page. */
export function AccountLink() {
  const hydrated = useHydrated();
  const session = useDemo((s) => s.session);
  const cls = "pointer-events-auto inline-flex min-h-11 items-center whitespace-nowrap rounded-xl border border-line bg-frost-raised px-4 text-sm font-medium shadow-sheet transition-colors duration-150 hover:border-ice hover:bg-ice-tint active:scale-[0.98]";
  if (hydrated && session)
    return <Link href={homeFor[session.role]} className={`${cls} max-w-48 truncate text-ice`}>{session.name}</Link>;
  return <Link href="/login" className={`${cls} text-ice`}>Sign in</Link>;
}
