"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import BrandMark from "@/components/ui/BrandMark";
import Icon from "@/components/ui/Icon";
import { isMockMode } from "@/lib/api";
import { useDemo, type Role } from "@/lib/demo/store";
import { useHydrated } from "./DemoProvider";
import Notifications from "./Notifications";
import { Skeleton, TextLink } from "./ui";

const PUBLIC = [{ href: "/places", label: "Places" }, { href: "/map", label: "Map" }];
const homeFor: Record<Role, { href: string; label: string }[]> = {
  donor: [...PUBLIC, { href: "/me", label: "My offers" }],
  volunteer: [{ href: "/board", label: "Deliveries" }, { href: "/me/runs", label: "My deliveries" }, ...PUBLIC],
  org: [{ href: "/org", label: "My place" }, ...PUBLIC],
  coordinator: [{ href: "/admin", label: "Review" }, { href: "/board", label: "Deliveries" }, ...PUBLIC],
};

const GIVE = { href: "/give", label: "Give blankets" };
/** One header button per role, only where it adds a step the nav doesn't already offer. */
const ctaFor: Partial<Record<Role, { href: string; label: string }>> = {
  donor: GIVE,
  org: { href: "/org#needs", label: "Post a need" },
};

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";

/** One-click role switching for judges and testers: each view lands on that role's home. */
const DEMO_VIEWS: { role: Role; label: string; home: string; session: { id: string; name: string; orgId?: string } }[] = [
  { role: "donor", label: "Donor (Meera)", home: "/me", session: { id: "donor-meera", name: "Meera Shah" } },
  { role: "volunteer", label: "Driver (Ravi)", home: "/board", session: { id: "vol-ravi", name: "Ravi Singh" } },
  { role: "org", label: "Shelter (Seva)", home: "/org", session: { id: "org-seva", name: "Seva Night Shelter", orgId: "seva" } },
  { role: "coordinator", label: "Blanket Run team", home: "/admin", session: { id: "coordinator", name: "Blanket Run team" } },
];

const roleName: Record<Role, string> = { donor: "Donor", volunteer: "Driver", org: "Shelter or drop point", coordinator: "Blanket Run team" };

/**
 * Header and frame for every page in the app. `roles` gates the page; others see a sign-in prompt.
 * `night` carries the landing's dark sky into the header; `bleed` lets the page draw its own full-width bands.
 */
export default function AppShell({ title, lead, roles, children, wide = false, action, hideTitle = false, night = false, bleed = false }: { title: string; lead?: ReactNode; roles?: Role[]; children: ReactNode; wide?: boolean; action?: ReactNode; hideTitle?: boolean; night?: boolean; bleed?: boolean }) {
  const hydrated = useHydrated();
  const session = useDemo((s) => s.session);
  const signOut = useDemo((s) => s.signOut);
  const signIn = useDemo((s) => s.signIn);
  const loadError = useDemo((s) => s.loadError);
  const path = usePathname();
  const router = useRouter();
  const allowed = !roles || (session && roles.includes(session.role));
  // A signed-in page waits for the saved session rather than flashing the signed-out header.
  const pending = !hydrated && Boolean(roles);
  const nav = pending ? [] : hydrated && session ? homeFor[session.role] : PUBLIC;
  const cta = hydrated && session ? ctaFor[session.role] : GIVE;

  return (
    <div className={`min-h-dvh ${night ? "bg-night" : "bg-white"}`}>
      <a className="skip-link" href="#content">Skip to content</a>
      <header className={`${night ? "border-transparent bg-night" : "border-line bg-white"} sticky top-0 z-30 flex min-h-20 flex-wrap items-center gap-x-3 gap-y-1 border-b px-5 pt-3 pb-1 lg:flex-nowrap lg:gap-10 lg:px-[4vw] lg:py-5`}>
        <Link href="/" className={`flex items-center gap-2 text-xl font-medium tracking-tight whitespace-nowrap sm:text-2xl ${night ? "text-white" : "text-ice"}`} aria-label="Blanket Run, home">
          <BrandMark size={24} className={night ? "text-lamp!" : ""} />
          blanket run
        </Link>
        <nav aria-label="Main" className="order-3 flex w-full gap-6 overflow-x-auto text-sm lg:order-none lg:mr-auto lg:w-auto lg:gap-8">
          {nav.map((n) => {
            const current = path.startsWith(n.href);
            return (
              <Link key={n.href} href={n.href} aria-current={current ? "page" : undefined}
                className={`shrink-0 py-2 transition-colors duration-150 ${night ? (current ? "text-white" : "text-snow-on-ink hover:text-white") : current ? "text-ink" : "text-ink-muted hover:text-ink"}`}>
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-1 sm:gap-3 lg:ml-0 lg:gap-5">
          {/* On the page it leads to, the button would do nothing. */}
          {!pending && cta && path !== cta.href.split("#")[0] && (
            <Link href={cta.href} className={`inline-flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors duration-200 sm:px-4 motion-reduce:transition-none ${night ? "bg-lamp text-lamp-ink hover:bg-white" : "bg-ice text-white hover:bg-ice-press"}`}>
              <span>{cta.label}</span>
              <Icon name="arrow" size={16} className="max-sm:hidden" />
            </Link>
          )}
          {hydrated && session && <Notifications session={session} night={night} />}
          {hydrated && session ? (
            <details className="group relative">
              <summary aria-label={`${session.name}, account`} className="grid size-10 cursor-pointer list-none place-items-center rounded-full bg-ice-tint text-sm text-ice hover:bg-ice hover:text-white [&::-webkit-details-marker]:hidden">
                {initials(session.name)}
              </summary>
              <div className="absolute right-0 z-40 mt-2 w-56 rounded-xl border border-line bg-white p-2 shadow-sheet">
                <p className="px-3 pt-2 text-sm text-ink">{session.name}</p>
                <p className="px-3 pb-2 text-xs text-ink-muted">{roleName[session.role]}</p>
                {isMockMode() && <p className="mt-1 border-t border-line px-3 pt-3 pb-1 text-xs font-medium text-ink-muted">View the demo as</p>}
                {isMockMode() && DEMO_VIEWS.filter((v) => v.role !== session.role).map((v) => (
                  <button key={v.role} type="button" onClick={() => { signIn({ ...v.session, role: v.role }); router.push(v.home); }} className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm text-ink hover:bg-mist">
                    {v.label}
                  </button>
                ))}
                <div className="my-1 border-t border-line" />
                <button type="button" onClick={() => { signOut(); router.push("/"); }} className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm text-ink hover:bg-mist">
                  Sign out
                </button>
              </div>
            </details>
          ) : !hydrated ? (
            <span className="size-10" aria-hidden="true" />
          ) : (
            <Link href={`/login?next=${encodeURIComponent(path)}`} className={`inline-flex min-h-11 items-center px-2 text-sm hover:underline ${night ? "text-white" : "text-ice"}`}>
              Sign in
            </Link>
          )}
        </div>
      </header>
      <main id="content" className={`relative z-10 ${bleed ? "" : `pt-12 pb-24 lg:pt-16 ${wide ? "px-5 lg:px-[4vw]" : "mx-auto max-w-3xl px-5"}`}`}>
        {loadError && <p role="alert" className="mb-6 rounded-xl bg-mist px-4 py-3 text-sm font-medium text-rust">{loadError}</p>}
        {!hideTitle && (
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-balance text-4xl leading-[1.08] font-normal tracking-tight text-ink lg:text-5xl">{title}</h1>
              {lead && <div className="mt-3 max-w-[60ch] text-lg text-ink-muted">{lead}</div>}
            </div>
            {action}
          </div>
        )}
        <div className={hideTitle ? "" : "mt-8"}>
          {!hydrated ? (
            <div className={bleed ? "px-5 pt-12 lg:px-[4vw]" : ""}><Skeleton night={night} /></div>
          ) : allowed ? (
            children
          ) : (
            <div className="rounded-2xl border border-line bg-mist p-6">
              <p className="font-medium text-ink">
                {session ? `This page is for ${roles!.map((r) => roleName[r].toLowerCase()).join(" or ")} accounts.` : "Sign in to continue."}
              </p>
              <p className="mt-2 text-ink-muted">
                <TextLink href={`/login?next=${encodeURIComponent(path)}`}>{session ? "Switch account" : "Sign in"}</TextLink>
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
