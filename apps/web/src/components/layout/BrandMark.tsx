/** A street lamp shining on a curb ramp. Decorative: the name is always beside it. */
export function BrandMark({ className = "size-9" }: { readonly className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 36 36"
      className={`af-night shrink-0 rounded-[31%] ${className}`}
    >
      <rect width="36" height="36" rx="11" className="fill-canvas" />
      <path d="M22.5 13.5L15 28h16l-3.5-14.5z" className="af-strike fill-lamp/45" />
      <path
        d="M9 28V15a7 7 0 0 1 7-7h6"
        fill="none"
        strokeWidth="2.75"
        strokeLinecap="round"
        className="stroke-ink"
      />
      <rect x="20.5" y="7.5" width="9" height="5" rx="2.5" className="af-strike fill-lamp" />
      <path
        d="M5.5 28h9l5-3h11"
        fill="none"
        strokeWidth="2.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-ink"
      />
    </svg>
  );
}
