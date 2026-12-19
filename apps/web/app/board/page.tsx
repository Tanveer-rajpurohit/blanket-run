import type { Metadata } from "next";
import Link from "next/link";
import { urgency } from "@repo/domain";
import { mockNeeds, mockPoints } from "@/lib/mock";

export const metadata: Metadata = { title: "Live board" };

export default function Board() {
  const needs = [...mockNeeds].sort((a, b) => urgency(b) - urgency(a));
  return (
    <main className="mx-auto max-w-5xl px-5 py-8">
      <Link href="/" className="text-sm font-semibold text-ink underline decoration-line underline-offset-4 hover:decoration-ink">
        Back
      </Link>
      <h1 className="mt-3 font-display text-3xl font-semibold">Live board</h1>
      <p className="mt-1 text-ink-muted">
        Mock data. The API and live updates arrive in Stage 1.
      </p>
      <div className="mt-8 grid gap-8 md:grid-cols-[1.4fr_1fr]">
        <section aria-labelledby="needs">
          <h2 id="needs" className="font-display text-xl font-semibold">
            Needs tonight
          </h2>
          <ul className="mt-3 grid gap-3">
            {needs.map((n) => (
              <li
                key={n.id}
                className="rounded-xl border border-line bg-frost-raised p-4"
              >
                <p className="font-medium">{n.shelter.name}</p>
                <p className="text-sm text-ink-muted">{n.shelter.area}</p>
                <p className="mt-2 text-sm">
                  {n.open} of {n.total} {n.size} {n.kind}s still needed
                </p>
                <div className="mt-2 h-1.5 rounded-full bg-ember-tint">
                  <div
                    className="h-full rounded-full bg-ember"
                    style={{ width: `${(n.open / n.total) * 100}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="stock">
          <h2 id="stock" className="font-display text-xl font-semibold">
            Stock
          </h2>
          <ul className="mt-3 grid gap-3">
            {mockPoints.map((p) => (
              <li
                key={p.id}
                className="rounded-xl border border-line bg-frost-raised p-4"
              >
                <p className="font-medium">{p.name}</p>
                <p className="text-sm text-ink-muted">{p.area}</p>
                <p className="mt-2 text-sm">
                  {p.stock
                    .map((s) => `${s.qty} ${s.size} ${s.kind}s`)
                    .join(" · ")}
                </p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
