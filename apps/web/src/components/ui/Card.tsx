import type { ReactNode } from "react";

/** A titled block of reading. */
export function Card({
  title,
  headingLevel: Heading = "h2",
  icon,
  className = "",
  children,
}: {
  readonly title: ReactNode;
  readonly headingLevel?: "h2" | "h3";
  readonly icon?: ReactNode;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <section className={`af-card p-6 sm:p-7 ${className}`}>
      {icon ? <div className="mb-4">{icon}</div> : null}
      <Heading className="af-h3">{title}</Heading>
      <div className="mt-3 text-muted">{children}</div>
    </section>
  );
}
