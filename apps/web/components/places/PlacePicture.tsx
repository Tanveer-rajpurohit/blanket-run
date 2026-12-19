"use client";
import Image from "next/image";
import { useState } from "react";
import type { AtlasOrg } from "@repo/domain";
import { PlaceArt, type PlaceArtState } from "@/components/art/Art";
import { typeOf, typeWords } from "@/lib/places";

/** The place's own photo, or its drawn illustration when it has none or the link has run out. */
export default function PlacePicture({ org, state }: { org: AtlasOrg; state: PlaceArtState }) {
  const [broken, setBroken] = useState<string>();
  const label = `${typeWords(org)}: ${org.name}`;
  if (!org.photoUrl || broken === org.photoUrl)
    return <PlaceArt id={org.id} kind={typeOf(org) === "shelter" ? "shelter" : "point"} state={state} label={label} />;
  return (
    // Signed links change every hour, so there is nothing for the image optimiser to cache.
    <Image src={org.photoUrl} alt={label} width={800} height={600} unoptimized onError={() => setBroken(org.photoUrl)} className="aspect-[4/3] w-full object-cover" />
  );
}
