"use client";
import { useId, useRef, useState } from "react";
import { searchAreas, type Area } from "@/lib/areas";

/** Type any Delhi NCR locality and pick it. A combobox: arrows move, Enter picks, Escape closes. */
export default function AreaSearch({ onPick, autoFocus = false }: { onPick: (a: Area) => void; autoFocus?: boolean }) {
  const id = useId();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const results = searchAreas(q);

  const pick = (a: Area) => {
    onPick(a);
    setQ("");
    setOpen(false);
  };

  return (
    <div className="relative w-full sm:w-72">
      <label htmlFor={`${id}-in`} className="sr-only">Search your area</label>
      <input
        ref={input}
        id={`${id}-in`}
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && results[active] ? `${id}-${active}` : undefined}
        autoComplete="off"
        autoFocus={autoFocus}
        value={q}
        placeholder="Or type your area, like Saket"
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onChange={(e) => { setQ(e.target.value); setActive(0); setOpen(true); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((i) => Math.min(results.length - 1, i + 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
          else if (e.key === "Enter" && open && results[active]) { e.preventDefault(); pick(results[active]); }
          else if (e.key === "Escape") setOpen(false);
        }}
        className="min-h-11 w-full rounded-xl border border-ink-faint bg-white px-4 text-base text-ink outline-none placeholder:text-ink-faint focus:border-ice focus:ring-4 focus:ring-ice-tint"
      />
      {open && (
        <ul id={`${id}-list`} role="listbox" className="absolute top-full right-0 left-0 z-30 mt-2 max-h-72 overflow-y-auto rounded-xl border border-line bg-white p-1 shadow-sheet">
          {results.length === 0 ? (
            <li className="px-3 py-3 text-sm text-ink-muted">No area by that name in Delhi NCR yet.</li>
          ) : (
            results.map((a, i) => (
              <li key={`${a.city}-${a.name}`} id={`${id}-${i}`} role="option" aria-selected={i === active}
                onMouseDown={(e) => { e.preventDefault(); pick(a); }}
                onMouseEnter={() => setActive(i)}
                className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 text-sm ${i === active ? "bg-ice-tint text-ice" : "text-ink"}`}>
                <span className="font-medium">{a.name}</span>
                <span className="text-ink-muted">{a.city}</span>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
