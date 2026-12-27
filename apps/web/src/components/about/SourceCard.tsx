import type { ReactNode } from "react";
import { IconTile } from "@/components/ui/Icon";
import type { DataSource } from "@/lib/credits";
import { LicensePlate } from "./LicensePlate";

/** One data source: who made it, what the site does with it, and its license. */
export function SourceCard({
  source: { name, href, by, drawing, tone, license, uses, caveat },
  className = "",
  children,
}: {
  readonly source: DataSource;
  readonly className?: string;
  /** A picture behind the words. */
  readonly children?: ReactNode;
}) {
  return (
    <article className={`af-card af-tilt group flex flex-col p-6 lg:p-8 ${className}`}>
      {children}
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-5">
        <IconTile drawing={drawing} tone={tone} className="size-16" />
        <LicensePlate license={license} />
      </div>
      <h2 className="af-h3 mt-6 text-[1.5rem]">
        <a href={href} className="after:absolute after:inset-0 after:rounded-card">
          {name}
        </a>
      </h2>
      <p className="mt-1 text-small text-muted">{by}</p>
      <ul className="mt-5 space-y-2">
        {uses.map((use) => (
          <li key={use} className="flex gap-3 text-ink">
            <span aria-hidden="true" className="mt-2.5 size-2 shrink-0 rounded-full bg-primary" />
            {use}
          </li>
        ))}
      </ul>
      <p className="mt-auto pt-6 text-small text-muted">{caveat}</p>
    </article>
  );
}
