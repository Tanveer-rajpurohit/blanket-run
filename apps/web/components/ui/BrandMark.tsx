import type { BrandMarkProps } from "@/types/ui/type";
export default function BrandMark({
  size = 24,
  className = "",
}: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <rect x="3" y="9" width="26" height="16" rx="4" fill="currentColor" />
      <path
        d="M3 15h26M9 9v16"
        stroke="var(--night, #0e1b2b)"
        strokeWidth="1.6"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}
