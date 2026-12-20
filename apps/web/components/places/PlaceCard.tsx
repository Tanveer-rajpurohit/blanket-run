import Link from "next/link";
import { donateMode, type AtlasOrg } from "@repo/domain";
import { areaOf, needLine, stockLine, typeOf } from "@/lib/places";
import { kmWords } from "@/lib/where";
import { Pin } from "./NearYou";
import PlacePicture from "./PlacePicture";

export function Verified({ night }: { night: boolean }) {
  return (
    <span title="Verified by our team" className={`inline-flex align-[-0.15em] ${night ? "text-[#8fd0ae]" : "text-moss"}`}>
      <svg viewBox="0 0 20 20" width={18} height={18} fill="none" aria-hidden="true"><circle cx={10} cy={10} r={8} fill="currentColor" opacity={0.18} /><path d="m6.6 10.3 2.3 2.3 4.6-5" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" /></svg>
      <span className="sr-only">Verified</span>
    </span>
  );
}

/** What a place needs or holds, in one line. */
export function placeLine(org: AtlasOrg) {
  const need = needLine(org);
  if (need) return `Needs ${need}`;
  if (typeOf(org) === "shelter") return "Has enough for tonight";
  if (donateMode(org) === "walk-in") return "Walk in to give. Not checked by our team yet.";
  return stockLine(org) ? `Holding ${stockLine(org)}` : "Ready for the first blankets";
}

/** One place: where it is on the photo, its name, and one line on what it needs or holds. */
export default function PlaceCard({ org, km, night = false, href = `/places/${org.id}`, eager = false }: { org: AtlasOrg; km?: number; night?: boolean; href?: string; eager?: boolean }) {
  const need = needLine(org);
  const line = placeLine(org);
  return (
    <Link href={href} className={`group flex w-full flex-col overflow-hidden rounded-2xl transition-[transform,box-shadow] duration-300 ease-out motion-safe:hover:-translate-y-1 ${night ? "bg-night-raised text-white focus-visible:outline-lamp" : "bg-white text-ink shadow-sheet"}`}>
      <div className={`relative overflow-hidden ${night ? "aspect-[16/9]" : "aspect-[4/3]"}`}>
        <PlacePicture org={org} eager={eager} sizes={night ? "(min-width: 1024px) 31vw, (min-width: 768px) 46vw, 100vw" : "(min-width: 1024px) 24vw, (min-width: 640px) 46vw, 100vw"} className="transition-transform duration-700 ease-out motion-safe:group-hover:scale-[1.03]" />
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-linear-to-t from-night/90 via-night/55 to-transparent px-4 pt-14 pb-3 text-white">
          <span className="flex items-center gap-1.5 text-base font-medium"><Pin />{areaOf(org)}</span>
          {km !== undefined && <span className="shrink-0 text-sm tabular-nums">{kmWords(km)}</span>}
        </div>
      </div>
      <div className={`flex flex-1 flex-col gap-1.5 ${night ? "p-5" : "p-4"}`}>
        <h3 className={`leading-snug font-medium ${night ? "text-2xl" : "text-lg"}`}><span>{org.name}{org.status === "VERIFIED" && <>{"\u00a0"}<Verified night={night} /></>}</span></h3>
        <p className={need ? (night ? "text-lg text-lamp" : "text-ember") : night ? "text-snow-on-ink" : "text-sm text-ink-muted"}>{line}</p>
      </div>
    </Link>
  );
}
