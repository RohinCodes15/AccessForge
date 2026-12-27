import { CircleAlert } from "lucide-react";

export function FieldError({ id, error }: { readonly id: string; readonly error?: string }) {
  return error ? (
    <p id={id} className="af-pop mt-2.5 flex items-start gap-2 font-semibold text-blocked">
      <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      {error}
    </p>
  ) : null;
}
