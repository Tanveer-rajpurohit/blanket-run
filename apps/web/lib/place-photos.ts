import type { AtlasOrg } from "@repo/domain";

/** Stock photos for places that haven't added their own. The alt text says what is in the photo and never claims it is the place. */
const PHOTOS = {
  "lit-windows": "Two lit windows on a dark night",
  "street-at-dusk": "A narrow Indian street at dusk, shops still lit",
  "bedside-lamp": "A lamp glowing beside a pillow",
  "lamp-in-fog": "A street lamp in winter fog",
  "folded-blankets": "Folded cotton blankets stacked on a wooden chest",
  "woven-shawls": "Woven shawls folded in piles at a market",
  "donation-box": "Warm clothes folded into a box marked donation",
  "crochet-blankets": "A pile of bright crocheted blankets",
  "knit-stack": "Cream and brown knitted blankets, folded",
} as const;
type Name = keyof typeof PHOTOS;

const SHELTERS: Name[] = ["lit-windows", "street-at-dusk", "bedside-lamp", "lamp-in-fog"];
const POINTS: Name[] = ["folded-blankets", "woven-shawls", "donation-box", "crochet-blankets", "knit-stack"];
/** The demo places each get a different photo; any other place gets one picked from its id. */
const CHOSEN: Record<string, Name> = {
  "noida-62": "lit-windows", seva: "street-at-dusk", "rain-basera": "bedside-lamp", "asha-kiran": "lamp-in-fog",
  "hauz-khas": "folded-blankets", "lajpat-nagar": "woven-shawls", "noida-18": "donation-box", "karol-bagh": "crochet-blankets",
};

export function stockPhoto(o: AtlasOrg): { src: string; alt: string } {
  const set = o.housesPeople ? SHELTERS : POINTS;
  const hash = [...o.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const name = CHOSEN[o.id] ?? set[hash % set.length]!;
  return { src: `/images/places/${name}.webp`, alt: PHOTOS[name] };
}
