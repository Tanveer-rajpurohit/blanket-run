"use client";
import Image from "next/image";
import { useEffect, useState, type ChangeEvent } from "react";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 5 * 1024 * 1024;

/** Picks one photo of the place and shows it. Files the API would refuse are stopped here. */
export default function PhotoField({ file, onChange, error, label = "Photo of the place" }: { file: File | null; onChange: (file: File | null) => void; error?: string; label?: string }) {
  const [problem, setProblem] = useState("");
  const [preview, setPreview] = useState("");

  // The preview link lives as long as the file it shows.
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the link is an external resource created with the file
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const next = e.target.files?.[0];
    if (!next) return;
    const refusal = !TYPES.includes(next.type) ? "Use a JPEG, PNG or WebP photo." : next.size > MAX_BYTES ? "Use a photo up to 5 MB." : "";
    setProblem(refusal);
    onChange(refusal ? null : next);
  };
  const message = problem || error;

  return (
    <div className="space-y-2">
      <label htmlFor="place-photo" className="block text-sm font-medium text-ink">{label}</label>
      <p id="place-photo-hint" className="text-sm text-ink-muted">The gate or the board outside works best. JPEG, PNG or WebP, up to 5 MB.</p>
      {/* The native input stays for keyboards and screen readers; the box below is its themed face. */}
      <input id="place-photo" type="file" accept={TYPES.join(",")} onChange={pick} aria-describedby="place-photo-hint" aria-invalid={Boolean(message)} className="peer sr-only" />
      <label htmlFor="place-photo" aria-hidden="true"
        className={`flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl border bg-white p-2 text-sm peer-focus-visible:border-ice peer-focus-visible:ring-4 peer-focus-visible:ring-ice-tint ${message ? "border-rust" : "border-ink-faint"}`}>
        <span className="inline-flex min-h-9 items-center rounded-lg bg-ice-tint px-4 font-medium text-ice transition-colors duration-150 hover:bg-ice hover:text-white">{file ? "Change photo" : "Choose a photo"}</span>
        <span className="min-w-0 truncate text-ink-muted">{file ? file.name : "No photo yet"}</span>
      </label>
      {message && <p className="text-sm font-medium text-rust" role="alert">{message}</p>}
      {file && preview && <Image src={preview} alt="The photo you picked" width={800} height={600} unoptimized className="aspect-[4/3] w-full max-w-sm rounded-xl object-cover" />}
    </div>
  );
}
