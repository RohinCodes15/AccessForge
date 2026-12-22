import { ViewTransition, type ReactNode } from "react";
import { KineticTitle } from "./KineticTitle";

// Editorial page opening. The page entrance comes from app/template.tsx.
export function PageHeader({
  title,
  eyebrow = "Fremont pilot",
  transitionName = "page-title",
  children,
}: {
  readonly title: string;
  readonly eyebrow?: string;
  /** Names the title for page transitions, so it morphs from the element with the same name. */
  readonly transitionName?: string;
  readonly children?: ReactNode;
}) {
  return (
    <header className="relative mb-10 border-b border-line pt-2 pb-8 sm:pt-6">
      <p className="af-eyebrow">{eyebrow}</p>
      {/* Shared element: each page's title morphs into the next one's on navigation. */}
      <ViewTransition name={transitionName} share="af-morph" default="none">
        <h1 className="af-display mt-4 text-5xl leading-[0.95] sm:text-7xl">
          <KineticTitle text={title} />
        </h1>
      </ViewTransition>
      {children ? (
        <div className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">{children}</div>
      ) : null}
      <span
        aria-hidden="true"
        className="af-underline-draw absolute -bottom-px left-0 h-1.5 w-20 bg-marker"
      />
    </header>
  );
}
