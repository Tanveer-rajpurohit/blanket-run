import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import BrandMark from "@/components/ui/BrandMark";

/** CC0 photographs (rawpixel public-domain collection, via Openverse). Credits in docs/09. */
const PHOTOS = [
  { src: "/images/auth/lamps-in-snow.webp", alt: "Two street lamps in falling snow", w: 900, h: 596, width: "w-[78%]" },
  { src: "/images/auth/mug-and-knit-cap.webp", alt: "An enamel mug beside a knitted cap", w: 900, h: 615, width: "w-[64%]" },
  { src: "/images/auth/blanket-on-chair.webp", alt: "A soft blanket over a chair", w: 600, h: 900, width: "w-[52%]" },
  { src: "/images/auth/warming-hands.webp", alt: "Someone warming their hands at a stove", w: 900, h: 600, width: "w-[74%]" },
  { src: "/images/auth/knitted-winter-wear.webp", alt: "A pile of knitted socks and caps", w: 900, h: 600, width: "w-[66%]" },
  { src: "/images/auth/tea-on-blanket.webp", alt: "A cup of tea on a fluffy blanket", w: 675, h: 900, width: "w-[54%]" },
];

function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`flex items-center gap-2 text-2xl tracking-tight ${className}`}>
      <BrandMark size={26} className="text-current!" />
      blanket run
    </span>
  );
}

/** Desktop: form on the left, a slow column of winter scenes on the right. Phone: a scene header with the form on a sheet over it. */
export default function AuthShell({ children }: { children: ReactNode }) {
  const loop = [...PHOTOS, ...PHOTOS];
  return (
    <div className="min-h-dvh bg-white lg:grid lg:h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:overflow-hidden">
      <main className="relative flex min-h-dvh flex-col lg:min-h-0">
        <div className="relative h-40 shrink-0 overflow-hidden lg:hidden">
          <Image src={PHOTOS[0]!.src} alt="" fill priority sizes="(min-width: 1024px) 0px, 100vw" className="object-cover" />
          <div className="absolute inset-x-4 top-4 flex items-center justify-between">
            <Link href="/" aria-label="Back to the home page" className="grid size-11 place-items-center rounded-lg bg-white text-ink active:scale-95">
              <svg width={20} height={20} viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M12.5 4.5 7 10l5.5 5.5" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" /></svg>
            </Link>
            <Wordmark className="text-white" />
            <span className="size-11" aria-hidden="true" />
          </div>
        </div>
        <header className="hidden shrink-0 px-12 pt-10 lg:flex">
          <Link href="/" aria-label="Blanket Run, home" className="text-ice"><Wordmark /></Link>
        </header>
        <div className="relative -mt-6 flex flex-1 flex-col rounded-t-2xl bg-white px-6 pt-6 pb-6 lg:mt-0 lg:min-h-0 lg:items-center lg:justify-center lg:rounded-none lg:px-12">
          <div className="w-full max-w-md">{children}</div>
        </div>
      </main>
      <aside aria-hidden="true" className="relative hidden h-dvh overflow-hidden bg-mist lg:block">
        <div className="animate-art-drift flex flex-col items-center gap-12 py-10">
          {loop.map((photo, i) => (
            <figure key={`${photo.src}-${i}`} className={`${photo.width} overflow-hidden rounded-xl`}>
              <Image src={photo.src} alt="" width={photo.w} height={photo.h} sizes="(min-width: 1024px) 38vw, 0px" className="h-auto w-full object-cover" priority={i === 0} />
            </figure>
          ))}
        </div>
        <p className="absolute bottom-8 left-8 z-10 max-w-64 rounded-lg bg-white px-4 py-3 text-sm font-medium leading-snug text-ink shadow-sheet">
          Every blanket finds a bed.
          <span className="block font-normal text-ink-muted">Shelters, drivers and donors in Delhi NCR.</span>
        </p>
      </aside>
    </div>
  );
}
