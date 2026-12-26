// Small night streets for empty, error and missing pages, rendered from the site's 3D street by
// scripts/render-pictures.mjs. Decorative: the text beside them says what happened.

export type StreetSceneKind = "empty" | "error" | "missing";

const FRAME = { width: 320, height: 160 } as const;

export function StreetScene({
  kind,
  className = "w-96",
}: {
  readonly kind: StreetSceneKind;
  readonly className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${FRAME.width} ${FRAME.height}`}
      className={`max-w-full ${className}`}
    >
      <image href={`/pictures/state-${kind}.webp`} {...FRAME} />
      {kind === "error" ? (
        // The same street with its middle lamp on, over the one where it is out.
        <image href="/pictures/state-error-lit.webp" {...FRAME} className="af-lamp-retry" />
      ) : null}
    </svg>
  );
}
