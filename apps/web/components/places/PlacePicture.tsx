"use client";
import Image from "next/image";
import { useState } from "react";
import type { AtlasOrg } from "@repo/domain";
import { stockPhoto } from "@/lib/place-photos";
import { typeWords } from "@/lib/places";

/**
 * The place's own photo, or a stock photo when it has none or the link has run out. Fills its box.
 * `ownOnly` is for the place and the team: a stock photo there could pass for proof.
 */
export default function PlacePicture({ org, sizes, className = "", eager = false, ownOnly = false }: { org: AtlasOrg; sizes: string; className?: string; eager?: boolean; ownOnly?: boolean }) {
  const [broken, setBroken] = useState<string>();
  const own = org.photoUrl && broken !== org.photoUrl ? org.photoUrl : undefined;
  const look = `object-cover ${className}`;
  // Signed links change every hour, so there is nothing for the image optimiser to cache.
  if (own) return <Image src={own} alt={`${typeWords(org)}: ${org.name}`} fill unoptimized onError={() => setBroken(own)} className={look} />;
  if (ownOnly) return <p className="absolute inset-0 grid place-items-center px-4 text-center text-sm text-ink-muted">The photo didn&apos;t load. Reload the page to try again.</p>;
  const { src, alt } = stockPhoto(org);
  return <Image src={src} alt={alt} fill sizes={sizes} loading={eager ? "eager" : "lazy"} className={look} />;
}
