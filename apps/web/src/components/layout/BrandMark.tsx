/** The faces of the mark, from back to front. Only the ramp's shaded side has a colour of its own. */
const FACES = [
  { d: "M8.87 28.02L15.57 12.71L18.68 9.91L11.98 25.22z", color: "fill-ink stroke-ink" },
  { d: "M15.57 12.71L17.32 13.08L20.43 10.29L18.68 9.91z", color: "fill-ink stroke-ink" },
  {
    d: "M14.53 19.39L24.58 21.54L21.47 24.33L11.42 22.18z",
    color: "fill-lamp-hot stroke-lamp-hot",
  },
  { d: "M31.39 32.83L21.83 6.87L24.94 4.08L34.5 30.03z", color: "fill-dusk-low stroke-dusk-low" },
  { d: "M11.06 4.57L21.83 6.87L24.94 4.08L14.17 1.78z", color: "fill-dusk-glow stroke-dusk-glow" },
  {
    d: "M1.5 26.44L8.87 28.02L15.57 12.71L17.32 13.08L24.02 31.25L31.39 32.83L21.83 6.87L11.06 4.57z",
    color: "fill-primary stroke-primary",
  },
  { d: "M21.47 24.33L20.71 34.22L24.02 31.25z", color: "fill-[#a87420] stroke-[#a87420]" },
  { d: "M11.42 22.18L21.47 24.33L20.71 34.22L5.57 30.99z", color: "fill-lamp stroke-lamp" },
] as const;

/** Closes the hairlines between faces that share an edge. */
const SEAM = 0.25;

/**
 * A solid letter A in evening light, with a curb ramp for its crossbar. Decorative: the name is
 * always beside it. src/app/favicon.ico is the same drawing.
 */
export function BrandMark({ className = "size-10" }: { readonly className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 36 36" className={`shrink-0 ${className}`}>
      {FACES.map(({ d, color }) => (
        <path key={d} d={d} strokeWidth={SEAM} strokeLinejoin="round" className={color} />
      ))}
    </svg>
  );
}
