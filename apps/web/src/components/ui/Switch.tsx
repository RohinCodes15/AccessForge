import type { ReactNode } from "react";

/** An on/off setting that takes effect at once. */
export function Switch({
  children,
  isOn,
  onToggle,
  describedBy,
}: {
  readonly children: ReactNode;
  readonly isOn: boolean;
  readonly onToggle: (isOn: boolean) => void;
  readonly describedBy?: string;
}) {
  return (
    <label className="af-switch">
      <input
        type="checkbox"
        role="switch"
        aria-describedby={describedBy}
        checked={isOn}
        onChange={(event) => onToggle(event.target.checked)}
        className="sr-only"
      />
      <span aria-hidden="true" data-track="" />
      {children}
    </label>
  );
}
