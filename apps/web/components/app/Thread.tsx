"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, Textarea } from "@/components/ui/Controls";
import { timeWords } from "@/lib/demo/labels";
import { errorMessage, useDemo, type Speaker } from "@/lib/demo/store";

const speakerWords: Record<Speaker, string> = { coordinator: "Team", org: "Place", donor: "Donor", driver: "Driver" };
const speakerTone: Record<Speaker, string> = {
  coordinator: "bg-ice-tint text-ice",
  org: "bg-moss-tint text-moss",
  donor: "bg-ember-tint text-ember",
  driver: "bg-mist text-ink",
};

/**
 * One conversation. `people` names who is in it, so a three-way chat
 * (donor, place, driver) says so at the top.
 */
export default function Thread({ thread, people, placeholder }: { thread: string; people?: { name: string; as: Speaker }[]; placeholder?: string }) {
  const all = useDemo((s) => s.messages);
  const session = useDemo((s) => s.session);
  const send = useDemo((s) => s.sendMessage);
  const messages = all.filter((m) => m.thread === thread);
  const me: Speaker | null = !session ? null : session.role === "coordinator" ? "coordinator" : session.role === "volunteer" ? "driver" : session.role;
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messages.length]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    try {
      send(thread, text);
      setText("");
      setError("");
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div>
      {people && people.length > 0 && (
        <p className="mb-3 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
          <span>In this chat:</span>
          {people.map((p) => (
            <span key={`${p.as}-${p.name}`} className={`rounded-md px-2 py-0.5 font-medium ${speakerTone[p.as]}`}>{p.name} · {speakerWords[p.as]}</span>
          ))}
        </p>
      )}
      <ul ref={list} className="max-h-72 space-y-3 overflow-y-auto" aria-live="polite">
        {messages.length === 0 && <li className="text-sm text-ink-muted">No messages yet. Say hello and agree a time.</li>}
        {messages.map((m) => {
          const mine = m.from === me;
          return (
            <li key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] rounded-2xl px-4 py-3 ${mine ? "bg-ice text-white" : "bg-mist text-ink"}`}>
                <p className={`text-xs font-medium ${mine ? "text-ice-tint" : "text-ink-muted"}`}>{m.author} · {speakerWords[m.from]} · {timeWords(m.at)}</p>
                <p className="mt-1 whitespace-pre-wrap break-words">{m.text}</p>
              </div>
            </li>
          );
        })}
      </ul>
      <form onSubmit={submit} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor={`msg-${thread}`} className="sr-only">Message</label>
          <Textarea id={`msg-${thread}`} name="message" rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder ?? "Write a message"} />
        </div>
        <Button type="submit" variant="primary" disabled={!text.trim()}>Send</Button>
      </form>
      {error && <p className="mt-2 text-sm font-medium text-rust" role="alert">{error}</p>}
    </div>
  );
}
