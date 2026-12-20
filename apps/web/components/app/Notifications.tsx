"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { isMockMode } from "@/lib/api";
import { useDemo, type Session } from "@/lib/demo/store";
import { myThreads, notices, type Notice } from "@/lib/notifications";
import { useWhere } from "@/lib/where";

const POLL_MS = 20_000;
const groups: Notice["group"][] = ["Messages", "Updates", "Needed near you"];

const readSeen = (key: string): string[] => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "[]") as string[];
  } catch {
    return [];
  }
};

/** The header bell: new messages, changes to your offers and runs, and needs nearby. */
export default function Notifications({ session, night = false }: { session: Session; night?: boolean }) {
  const orgs = useDemo((s) => s.orgs);
  const offers = useDemo((s) => s.offers);
  const runs = useDemo((s) => s.runs);
  const messages = useDemo((s) => s.messages);
  const where = useWhere((s) => s.where);
  const data = { orgs, offers, runs, messages };

  // The rest is kept fresh by the page; chats are only fetched when open, so ask for them here.
  const threads = myThreads(session, data).map((t) => t.thread);
  useQuery({
    queryKey: ["notice-threads", session.id, ...threads],
    queryFn: async () => {
      await Promise.allSettled(threads.map((t) => useDemo.getState().loadThread(t)));
      return threads.length;
    },
    enabled: !isMockMode() && threads.length > 0,
    refetchInterval: POLL_MS,
  });

  const key = `blanket-run-seen:${session.role}:${session.id}:${session.orgId ?? ""}`;
  const [seen, setSeen] = useState(() => ({ key, ids: readSeen(key) }));
  if (seen.key !== key) setSeen({ key, ids: readSeen(key) });
  const [isOpen, setOpen] = useState(false);
  // What was unread when the list opened stays marked until it closes.
  const [fresh, setFresh] = useState<string[]>([]);
  const root = useRef<HTMLDivElement>(null);

  const list = notices(session, data, where);
  const unread = list.filter((n) => !seen.ids.includes(n.id)).map((n) => n.id);

  const toggle = () => {
    if (!isOpen) {
      setFresh(unread);
      const ids = [...new Set([...seen.ids, ...list.map((n) => n.id)])].slice(-200);
      localStorage.setItem(key, JSON.stringify(ids));
      setSeen({ key, ids });
    }
    setOpen(!isOpen);
  };

  useEffect(() => {
    if (!isOpen) return;
    const outside = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [isOpen]);

  return (
    <div ref={root} className="sm:relative">
      <button type="button" onClick={toggle} aria-expanded={isOpen}
        aria-label={unread.length ? `Notifications, ${unread.length} new` : "Notifications"}
        className={`relative grid size-10 cursor-pointer place-items-center rounded-full ${night ? "text-white hover:bg-white/10" : "text-ice hover:bg-ice-tint"}`}>
        <svg viewBox="0 0 24 24" width={22} height={22} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 2h-15ZM10 21h4" />
        </svg>
        {unread.length > 0 && (
          <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-ember px-1 text-xs font-medium tabular-nums text-white">
            {unread.length > 9 ? "9+" : unread.length}
          </span>
        )}
      </button>
      {isOpen && (
        <div role="region" aria-label="Notifications" className="absolute inset-x-3 top-full z-40 max-h-[70dvh] overflow-y-auto rounded-xl border border-line bg-white p-2 text-left shadow-sheet sm:inset-x-auto sm:right-0 sm:mt-2 sm:w-96">
          {list.length === 0 && <p className="px-3 py-6 text-center text-sm text-ink-muted">Nothing new right now.</p>}
          {groups.map((group) => {
            const rows = list.filter((n) => n.group === group);
            if (!rows.length) return null;
            return (
              <section key={group}>
                <h2 className="px-3 pt-3 pb-1 text-xs font-medium text-ink-muted">{group}</h2>
                <ul>
                  {rows.map((n) => (
                    <li key={n.id}>
                      <Link href={n.href} onClick={() => setOpen(false)} className={`block rounded-lg px-3 py-2.5 hover:bg-mist ${fresh.includes(n.id) ? "bg-ice-tint" : ""}`}>
                        <span className="block text-sm font-medium text-ink">{fresh.includes(n.id) && <span className="sr-only">New: </span>}{n.title}</span>
                        {n.detail && <span className="block truncate text-sm text-ink-muted">{n.detail}</span>}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          {!where && (session.role === "donor" || session.role === "volunteer") && (
            <p className="mt-2 border-t border-line px-3 pt-3 pb-1 text-xs text-ink-muted">
              <Link href="/places" onClick={() => setOpen(false)} className="text-ice underline underline-offset-4">Set your location</Link> to see only what&apos;s within 10 km.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
