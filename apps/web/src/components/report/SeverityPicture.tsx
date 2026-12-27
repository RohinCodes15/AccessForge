/** The chosen kind of barrier, as bad as the chosen number. Nothing until both are chosen. */
export function SeverityPicture({
  type,
  severity,
}: {
  readonly type: string;
  readonly severity: string;
}) {
  if (!type || !severity) return null;
  const name = `severity-${type}-${severity}`;
  return (
    <figure className="mt-6 flex flex-col items-center gap-x-6 rounded-card bg-surface p-4 sm:flex-row">
      {/* eslint-disable-next-line @next/next/no-img-element -- already a small WebP */}
      <img
        key={name}
        src={`/pictures/${name}.webp`}
        alt=""
        width={640}
        height={480}
        className="af-fade h-auto w-full max-w-80 sm:w-1/2"
      />
      <figcaption className="text-small text-muted">
        <span className="block font-semibold text-ink">One way a {severity} could look</span>
        This is only a drawing, not an official definition. Go by how hard it is to get past.
      </figcaption>
    </figure>
  );
}
