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
      <input id="place-photo" type="file" accept={TYPES.join(",")} onChange={pick} aria-describedby="place-photo-hint" aria-invalid={Boolean(message)}
        className="block min-h-12 w-full rounded-xl border border-ink-faint bg-white p-2 text-sm text-ink file:mr-3 file:min-h-9 file:rounded-lg file:border-0 file:bg-ice-tint file:px-4 file:font-medium file:text-ice" />
      {message && <p className="text-sm font-medium text-rust" role="alert">{message}</p>}
      {file && preview && <Image src={preview} alt="The photo you picked" width={800} height={600} unoptimized className="aspect-[4/3] w-full max-w-sm rounded-xl object-cover" />}
    </div>
  );
}
