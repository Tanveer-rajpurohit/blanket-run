"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, Textarea } from "@/components/ui/Controls";
import { timeWords } from "@/lib/demo/labels";
import { errorMessage, useDemo } from "@/lib/demo/store";

/** Verification chat between one organisation and the coordinators. */
export default function Thread({ orgId, me }: { orgId: string; me: "coordinator" | "org" }) {
  const all = useDemo((s) => s.messages);
  const send = useDemo((s) => s.sendMessage);
  const messages = all.filter((m) => m.orgId === orgId);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const end = useRef<HTMLLIElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [messages.length]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    try {
      send(orgId, text);
      setText("");
      setError("");
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div>
      <ul className="max-h-80 space-y-3 overflow-y-auto" aria-live="polite">
        {messages.length === 0 && <li className="text-sm text-ink-muted">No messages yet.</li>}
        {messages.map((m) => {
          const mine = m.from === me;
          return (
            <li key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] rounded-2xl px-4 py-3 ${mine ? "bg-ice text-white" : "bg-mist text-ink"}`}>
                <p className={`text-xs font-semibold ${mine ? "text-ice-tint" : "text-ink-muted"}`}>{m.author} · {timeWords(m.at)}</p>
                <p className="mt-1 whitespace-pre-wrap break-words">{m.text}</p>
              </div>
            </li>
          );
        })}
        <li ref={end} aria-hidden="true" />
      </ul>
      <form onSubmit={submit} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor={`msg-${orgId}`} className="sr-only">Message</label>
          <Textarea id={`msg-${orgId}`} rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder={me === "org" ? "Share documents, timings, anything the reviewer asked for." : "Ask for what you need to verify them."} />
        </div>
        <Button type="submit" variant="primary" disabled={!text.trim()}>Send</Button>
      </form>
      {error && <p className="mt-2 text-sm font-medium text-rust" role="alert">{error}</p>}
    </div>
  );
}
