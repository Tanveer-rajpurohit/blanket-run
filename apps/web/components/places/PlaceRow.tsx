import Link from "next/link";
import type { AtlasOrg } from "@repo/domain";
import { areaOf, needLine } from "@/lib/places";
import { kmWords } from "@/lib/where";
import { placeLine, Verified } from "./PlaceCard";
import PlacePicture from "./PlacePicture";

/** One place as an open row: no box, just its photo, name and one line, ruled off from the next. */
export default function PlaceRow({ org, km, night = false, eager = false }: { org: AtlasOrg; km?: number; night?: boolean; eager?: boolean }) {
  const need = needLine(org);
  return (
    <Link href={`/places/${org.id}`} className={`group flex w-full items-center gap-4 border-t py-5 sm:gap-6 ${night ? "border-white/12 text-white focus-visible:outline-lamp" : "border-wool-line text-ink"}`}>
      <div className="relative aspect-square w-24 shrink-0 overflow-hidden rounded-xl sm:aspect-[4/3] sm:w-44">
        <PlacePicture org={org} eager={eager} sizes="(min-width: 640px) 11rem, 6rem" className="transition-transform duration-700 ease-out motion-safe:group-hover:scale-[1.05]" />
      </div>
      <div className="min-w-0 flex-1">
        <p className={`text-sm ${night ? "text-snow-on-ink" : "text-ink-muted"}`}>
          {areaOf(org)}{km !== undefined && <span className="tabular-nums"> · {kmWords(km)}</span>}
        </p>
        <h3 className="mt-1 text-xl leading-snug font-medium underline-offset-4 group-hover:underline sm:text-2xl">
          {org.name}{org.status === "VERIFIED" && <>{"\u00a0"}<Verified night={night} /></>}
        </h3>
        <p className={`mt-1 ${need ? (night ? "text-lamp sm:text-lg" : "text-ember") : night ? "text-snow-on-ink" : "text-ink-muted"}`}>{placeLine(org)}</p>
      </div>
    </Link>
  );
}
