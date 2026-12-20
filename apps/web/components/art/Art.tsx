import Image from "next/image";
import type { ItemKind, ItemSize } from "@repo/domain";

/*
 * Real photos for items and roles, the same family as the place photos.
 * Credits in docs/09. Decorative: the words next to each photo carry the meaning.
 */

const zoom = "object-cover transition-transform duration-300 motion-safe:group-hover:scale-[1.04] motion-reduce:transition-none";

/** The size is in the card's words; the photo hints at it. */
const ITEM_PHOTO: Record<`${ItemKind}:${ItemSize}`, string> = {
  "blanket:adult": "/images/places/knit-stack.webp",
  "blanket:kids": "/images/places/crochet-blankets.webp",
  "jacket:adult": "/images/items/jacket-adult.webp",
  "jacket:kids": "/images/items/jacket-kids.webp",
};

export function ItemArt({ kind, size, className = "" }: { kind: ItemKind; size: ItemSize; className?: string }) {
  return (
    <div className={`relative overflow-hidden bg-mist ${className}`}>
      <Image src={ITEM_PHOTO[`${kind}:${size}`]} alt="" fill sizes="(min-width: 768px) 320px, 50vw" className={zoom} />
    </div>
  );
}

export type RoleArtKind = "donor" | "driver" | "org" | "team";

const ROLE_PHOTO: Record<RoleArtKind, string> = {
  donor: "/images/places/donation-box.webp",
  driver: "/images/places/street-at-dusk.webp",
  org: "/images/places/lit-windows.webp",
  team: "/images/auth/knitted-winter-wear.webp",
};

export function RoleArt({ role, className = "" }: { role: RoleArtKind; className?: string }) {
  return (
    <div className={`relative overflow-hidden bg-mist ${className}`}>
      <Image src={ROLE_PHOTO[role]} alt="" fill sizes="(min-width: 768px) 280px, 50vw" className={zoom} />
    </div>
  );
}
