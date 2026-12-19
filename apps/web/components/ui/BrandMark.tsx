import type { BrandMarkProps } from "@/types/ui/type";

/** Six folded petals make an ice crystal; each tip is notched like a folded blanket heading out on a run. */
export const CRYSTAL_PATH =
  "M16 12.6L11.9 7.8L13.8 1.6L16 4.1L18.2 1.6L20.1 7.8ZM18.94 14.3L21.05 8.35L27.37 6.89L26.31 10.05L29.57 10.71L25.15 15.45ZM18.94 17.7L25.15 16.55L29.57 21.29L26.31 21.95L27.37 25.11L21.05 23.65ZM16 19.4L20.1 24.2L18.2 30.4L16 27.9L13.8 30.4L11.9 24.2ZM13.06 17.7L10.95 23.65L4.63 25.11L5.69 21.95L2.43 21.29L6.85 16.55ZM13.06 14.3L6.85 15.45L2.43 10.71L5.69 10.05L4.63 6.89L10.95 8.35Z";

export default function BrandMark({ size = 24, className = "" }: BrandMarkProps) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" className={`shrink-0 text-ice ${className}`}>
      <path d={CRYSTAL_PATH} fill="currentColor" />
    </svg>
  );
}
