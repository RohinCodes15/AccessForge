import { Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

type NoticeTone = "info" | "warning";

// A labelled, compact note for limits and data caveats. The icon is decorative; text carries it.
export function Notice({
  label,
  tone = "info",
  className = "",
  children,
}: {
  readonly label: string;
  readonly tone?: NoticeTone;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  const Mark = tone === "warning" ? TriangleAlert : Info;
  return (
    <aside
      aria-label={label}
      className={`flex gap-3 rounded-card border border-ink/12 bg-ink/5 p-4 text-small text-ink ${className}`}
    >
      <Mark
        aria-hidden="true"
        className={`mt-0.5 size-5 shrink-0 ${tone === "warning" ? "text-warning" : "text-accent"}`}
      />
      <div className="min-w-0">{children}</div>
    </aside>
  );
}
