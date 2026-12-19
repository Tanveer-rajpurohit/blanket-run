"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import type { ItemKind, ItemSize } from "@repo/domain";
import { itemWords } from "@/lib/words";

/** Blanket: a folded rectangle. Jacket: a simple coat. One line weight, no fill. */
export function ItemIcon({ kind, size = 20 }: { kind: ItemKind; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {kind === "blanket" ? (
        <path d="M3 7.5h18v9H3ZM3 11h18M7 7.5v9M17 16.5c1.7 0 2.5-.8 2.5-2" />
      ) : (
        <path d="M9 3.5 12 6l3-2.5 4.5 2.5 1.5 6-3 1v8H6v-8l-3-1 1.5-6ZM12 6v14.5" />
      )}
    </svg>
  );
}

/** A quantity row: icon tile, big number, words. Ember for what's short, ice for what's waiting. */
export function ItemLine({ kind, size, qty, tone = "ice", aside }: { kind: ItemKind; size: ItemSize; qty: number; tone?: "ember" | "ice" | "ink"; aside?: ReactNode }) {
  const color = tone === "ember" ? "text-ember" : tone === "ice" ? "text-ice" : "text-ink";
  return (
    <li className="flex items-center gap-3 py-3">
      <span className={`grid size-10 shrink-0 place-items-center rounded-xl bg-mist ${color}`}>
        <ItemIcon kind={kind} />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`text-2xl font-extrabold tabular-nums ${color}`}>{qty}</span>{" "}
        <span className="text-ink">{itemWords(kind, size, qty)}</span>
      </span>
      {aside && <span className="shrink-0 text-sm text-ink-muted">{aside}</span>}
    </li>
  );
}

export function Stepper({ label, value, onChange, min = 0, max = 500 }: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number }) {
  const btn = "grid size-11 place-items-center rounded-xl border border-line text-xl text-ink hover:border-ice hover:bg-ice-tint active:scale-[0.96] disabled:text-ink-faint disabled:hover:border-line disabled:hover:bg-transparent";
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <button type="button" className={btn} onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={`One fewer ${label}`}>−</button>
      <input
        type="number"
        inputMode="numeric"
        aria-label={label}
        value={value}
        min={min}
        max={max}
        onChange={(e) => onChange(Math.min(max, Math.max(min, Number(e.target.value) || 0)))}
        className="h-11 w-16 rounded-xl border border-line text-center text-lg font-bold tabular-nums text-ink outline-none focus:border-ice focus:ring-2 focus:ring-ice-tint [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      <button type="button" className={btn} onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`One more ${label}`}>+</button>
    </div>
  );
}

const tones = {
  ice: "bg-ice-tint text-ice",
  moss: "bg-moss-tint text-moss",
  ember: "bg-ember-tint text-ember",
  rust: "bg-rust-tint text-rust",
  plain: "bg-mist text-ink-muted",
} as const;

export function Status({ tone, children }: { tone: keyof typeof tones; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-sm font-semibold ${tones[tone]}`}>{children}</span>;
}

export function Panel({ title, children, action, id }: { title?: string; children: ReactNode; action?: ReactNode; id?: string }) {
  return (
    <section aria-labelledby={title ? id : undefined} className="rounded-2xl border border-line bg-white p-4 md:p-6">
      {title && (
        <div className="mb-3 flex items-center justify-between gap-4">
          <h2 id={id} className="text-lg font-bold text-ink">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-ice-soft bg-mist px-4 py-8 text-center">
      <p className="font-semibold text-ink">{title}</p>
      {children && <div className="mt-1 text-sm text-ink-muted">{children}</div>}
    </div>
  );
}

export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: string; error?: string; children: ReactNode; htmlFor: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-semibold text-ink">{label}</label>
      {children}
      {hint && !error && <p className="text-sm text-ink-muted">{hint}</p>}
      {error && <p className="text-sm font-medium text-rust" role="alert">{error}</p>}
    </div>
  );
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="font-semibold text-ice underline decoration-ice-soft underline-offset-4 hover:decoration-ice">{children}</Link>;
}

export function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="space-y-3" role="status" aria-label="Loading">
      {Array.from({ length: lines }, (_, i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-mist" />)}
    </div>
  );
}
