"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Button, Select } from "@/components/ui/Controls";
import Icon from "@/components/ui/Icon";
import type { ItemKind, ItemSize } from "@repo/domain";
import { itemWords } from "@/lib/words";
import { emptyFilter, type PlaceFilter, type PlaceShow, type PlaceSort, type PlaceType } from "@/lib/places";

const types: [PlaceType | "all", string][] = [["all", "All places"], ["shelter", "Night shelters"], ["point", "Drop points"]];
const shows: [PlaceShow, string][] = [["all", "Everything"], ["short", "Short of items tonight"], ["ready", "Has items to deliver"], ["walk-in", "Walk in only"]];
const sorts: [PlaceSort, string][] = [["need", "Most needed first"], ["ready", "Most items first"], ["name", "Name, A to Z"]];

const items: [ItemKind, ItemSize][] = [["blanket", "adult"], ["blanket", "kids"], ["jacket", "adult"], ["jacket", "kids"]];

/** Counts the filters set inside the drawer (search and distance live on the page). */
const drawerCount = (f: PlaceFilter) =>
  f.items.length + Number(f.city !== "all") + Number(f.type !== "all") + Number(f.show !== "all") + Number(f.sort !== "need" && f.sort !== "near");

const choice = (on: boolean) =>
  `min-h-11 rounded-xl border px-4 py-2 text-sm font-medium transition-colors duration-150 ${on ? "border-ice bg-ice-tint text-ice" : "border-line text-ink hover:border-ice-soft hover:bg-mist"}`;

export default function FilterPanel({ value, cities, hasLocation, onApply }: { value: PlaceFilter; cities: string[]; hasLocation: boolean; onApply: (f: PlaceFilter) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [draft, setDraft] = useState(value);
  const [open, setOpen] = useState(false);
  const count = drawerCount(value);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  const close = () => {
    dialog.current?.close();
    setOpen(false);
  };
  const show = () => {
    setDraft(value);
    setOpen(true);
    dialog.current?.showModal();
  };

  return (
    <>
      <Button
        variant="secondary"
        aria-label={count ? `Filters, ${count} on` : "Filters"}
        aria-haspopup="dialog"
        aria-controls={id}
        aria-expanded={open}
        onClick={show}
        className="shrink-0 px-4"
      >
        <Icon name="filters" />
        <span className="sr-only sm:not-sr-only">Filters</span>
        {count > 0 && <span className="grid size-6 place-items-center rounded-md bg-ice text-xs text-white">{count}</span>}
      </Button>
      <dialog
        ref={dialog}
        id={id}
        aria-labelledby={`${id}-title`}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
        className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-md border-0 bg-white p-0 text-ink backdrop:bg-ink/25 open:flex open:flex-col"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-line px-6 py-4">
          <div>
            <h2 id={`${id}-title`} className="text-xl font-medium">Filter places</h2>
            <p className="mt-1 text-sm text-ink-muted">Narrow the list to what you can help with.</p>
          </div>
          <button type="button" onClick={close} aria-label="Close filters" className="grid size-11 place-items-center rounded-xl text-ink-muted hover:bg-mist hover:text-ink">
            <Icon name="close" size={20} />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-8 overflow-y-auto px-6 py-6">
          <label className="grid gap-2 text-sm font-medium">
            City
            <Select value={draft.city} onChange={(e) => setDraft({ ...draft, city: e.target.value })}>
              <option value="all">All cities</option>
              {cities.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          </label>
          <fieldset className="border-t border-line pt-6">
            <legend className="mb-3 text-sm font-medium">What you have</legend>
            <div className="flex flex-wrap gap-2">
              {items.map(([kind, size]) => {
                const key = `${kind}:${size}`;
                const on = draft.items.includes(key);
                return <button key={key} type="button" aria-pressed={on} onClick={() => setDraft({ ...draft, items: on ? draft.items.filter((k) => k !== key) : [...draft.items, key] })} className={`${choice(on)} first-letter:uppercase`}>{itemWords(kind, size)}</button>;
              })}
            </div>
          </fieldset>
          <fieldset className="border-t border-line pt-6">
            <legend className="mb-3 text-sm font-medium">Kind of place</legend>
            <div className="flex flex-wrap gap-2">
              {types.map(([v, label]) => (
                <button key={v} type="button" aria-pressed={draft.type === v} onClick={() => setDraft({ ...draft, type: v })} className={choice(draft.type === v)}>{label}</button>
              ))}
            </div>
          </fieldset>
          <fieldset className="border-t border-line pt-6">
            <legend className="mb-3 text-sm font-medium">Show</legend>
            <div className="flex flex-wrap gap-2">
              {shows.map(([v, label]) => (
                <button key={v} type="button" aria-pressed={draft.show === v} onClick={() => setDraft({ ...draft, show: v })} className={choice(draft.show === v)}>{label}</button>
              ))}
            </div>
          </fieldset>
          <fieldset className="border-t border-line pt-6">
            <legend className="mb-3 text-sm font-medium">Order</legend>
            <div className="grid gap-1">
              {sorts.map(([v, label]) => (v === "need" && hasLocation ? ([v, "Nearest first"] as const) : ([v, label] as const))).map(([v, label]) => (
                <label key={v} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                  <input type="radio" name={`${id}-sort`} checked={draft.sort === v || (v === "need" && draft.sort === "near")} onChange={() => setDraft({ ...draft, sort: v })} className="size-4 accent-[var(--ice)]" />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        <div className="flex shrink-0 items-center gap-4 border-t border-line px-6 py-4">
          <Button className="min-h-12 px-2 text-sm font-medium text-ink-muted hover:text-ice" onClick={() => setDraft({ ...emptyFilter, q: draft.q, radiusKm: draft.radiusKm })}>Reset</Button>
          <Button variant="primary" className="flex-1" onClick={() => { onApply(draft); close(); }}>Show places</Button>
        </div>
      </dialog>
    </>
  );
}
