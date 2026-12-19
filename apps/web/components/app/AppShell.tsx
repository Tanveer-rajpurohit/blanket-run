"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import BrandMark from "@/components/ui/BrandMark";
import { useDemo, type Role } from "@/lib/demo/store";
import { useHydrated } from "./DemoProvider";
import { Skeleton, TextLink } from "./ui";

const homeFor: Record<Role, { href: string; label: string }[]> = {
  donor: [{ href: "/", label: "Map" }, { href: "/me", label: "My offers" }],
  volunteer: [{ href: "/board", label: "Runs" }, { href: "/me/runs", label: "My runs" }, { href: "/", label: "Map" }],
  org: [{ href: "/org", label: "My place" }, { href: "/", label: "Map" }],
  coordinator: [{ href: "/admin", label: "Review" }, { href: "/board", label: "Runs" }, { href: "/", label: "Map" }],
};

const roleName: Record<Role, string> = { donor: "Donor", volunteer: "Volunteer", org: "Organisation", coordinator: "Coordinator" };

/** Header and frame for every signed-in page. `roles` gates the page; others see a sign-in prompt. */
export default function AppShell({ title, lead, roles, children, wide = false }: { title: string; lead?: ReactNode; roles?: Role[]; children: ReactNode; wide?: boolean }) {
  const hydrated = useHydrated();
  const session = useDemo((s) => s.session);
  const signOut = useDemo((s) => s.signOut);
  const path = usePathname();
  const router = useRouter();
  const allowed = !roles || (session && roles.includes(session.role));
  const nav = session ? homeFor[session.role] : [{ href: "/", label: "Map" }];

  return (
    <div className="min-h-dvh bg-white">
      <a className="skip-link" href="#content">Skip to content</a>
      <header className="sticky top-0 z-30 border-b border-line bg-white">
        <div className={`mx-auto flex h-16 items-center gap-4 px-4 md:px-8 ${wide ? "max-w-6xl" : "max-w-3xl"}`}>
          <Link href="/" className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-ink">
            <BrandMark size={26} />
            <span className="hidden sm:inline">Blanket Run</span>
          </Link>
          <nav aria-label="Main" className="flex flex-1 items-center gap-1 overflow-x-auto">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} aria-current={path === n.href ? "page" : undefined}
                className={`inline-flex min-h-11 shrink-0 items-center rounded-lg px-3 text-sm font-semibold transition-colors duration-150 ${path === n.href ? "bg-ice-tint text-ice" : "text-ink-muted hover:bg-mist hover:text-ink"}`}>
                {n.label}
              </Link>
            ))}
          </nav>
          {hydrated && session ? (
            <div className="flex shrink-0 items-center gap-2">
              <span className="hidden text-right text-sm leading-tight md:block">
                <span className="block font-semibold text-ink">{session.name}</span>
                <span className="block text-ink-muted">{roleName[session.role]}</span>
              </span>
              <button type="button" onClick={() => { signOut(); router.push("/"); }}
                className="min-h-11 rounded-lg px-3 text-sm font-semibold text-ink-muted hover:bg-mist hover:text-ink">
                Sign out
              </button>
            </div>
          ) : (
            <Link href={`/login?next=${encodeURIComponent(path)}`} className="inline-flex min-h-11 shrink-0 items-center rounded-xl border border-ice-soft px-4 text-sm font-semibold text-ice hover:border-ice hover:bg-ice-tint">
              Sign in
            </Link>
          )}
        </div>
      </header>
      <main id="content" className={`mx-auto px-4 pt-8 pb-24 md:px-8 md:pt-12 ${wide ? "max-w-6xl" : "max-w-3xl"}`}>
        <h1 className="text-[32px] font-extrabold leading-[1.1] tracking-[-0.02em] text-ink md:text-[40px]">{title}</h1>
        {lead && <div className="mt-2 max-w-[60ch] text-lg text-ink-muted">{lead}</div>}
        <div className="mt-8">
          {!hydrated ? (
            <Skeleton />
          ) : allowed ? (
            children
          ) : (
            <div className="rounded-2xl border border-line bg-mist p-6">
              <p className="font-semibold text-ink">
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
