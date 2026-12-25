import { Printer, X } from "lucide-react";
import { BarrierIcon } from "@/components/ui/Icon";
import { BARRIER_TYPE_LABELS, type Barrier } from "@/lib/barriers";

export type FieldVisit = Pick<Barrier, "id" | "type" | "location">;

/** The reports a reviewer is about to visit, as a list to print and take along. */
export function FieldChecklist({
  visits,
  remove,
}: {
  visits: readonly FieldVisit[];
  remove: (id: string) => void;
}) {
  return (
    <section aria-labelledby="field-checklist" className="af-card p-6 sm:p-8 print:p-0">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 id="field-checklist" className="af-h2">
          Field visit checklist
        </h2>
        {visits.length ? (
          <button
            type="button"
            className="af-button-secondary print:hidden"
            onClick={() => window.print()}
          >
            <Printer aria-hidden="true" className="size-5" />
            Print field checklist
          </button>
        ) : null}
      </div>
      {visits.length ? (
        <>
          <p className="mt-2 text-muted">
            Visit these locations and record your observations in the verification queue.
          </p>
          <ol className="mt-5 grid gap-3 md:grid-cols-2">
            {visits.map(({ id, type, location }) => (
              <li
                key={id}
                className="af-spring-in flex break-inside-avoid gap-3 rounded-control bg-ink/5 p-4"
              >
                <BarrierIcon type={type} className="size-6 text-blocked" />
                <div className="min-w-0 flex-1 text-small">
                  <p>
                    <span className="font-bold">{BARRIER_TYPE_LABELS[type]}</span> at {location.lat}
                    , {location.lng}
                  </p>
                  <p className="break-all text-muted">Report {id}</p>
                </div>
                <button
                  className="af-icon-button size-11 shrink-0 print:hidden"
                  type="button"
                  aria-label={`Remove report ${id} from checklist`}
                  onClick={() => remove(id)}
                >
                  <X aria-hidden="true" className="size-5" />
                </button>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p className="mt-2 text-muted">Select an unverified report and add it to your checklist.</p>
      )}
    </section>
  );
}
