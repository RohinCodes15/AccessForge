import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { StatePanel } from "@/components/ui/StatePanel";
import { isReportId } from "@/lib/reports-api";
import { TripBoard } from "./TripBoard";
import { TripDetail } from "./TripDetail";

export function CommunityTrips({
  initialTripId = null,
}: {
  readonly initialTripId?: string | null;
}) {
  if (initialTripId === null) return <TripBoard />;
  return (
    <>
      <Link href="/trips" className="af-link mb-6 inline-flex min-h-11 items-center gap-2">
        <ArrowLeft aria-hidden="true" className="size-5" />
        All community trips
      </Link>
      {isReportId(initialTripId) ? (
        <TripDetail key={initialTripId} id={initialTripId} />
      ) : (
        <StatePanel kind="missing" title="This link does not lead to a trip">
          Open the whole link, or choose the trip from the list of community trips.
        </StatePanel>
      )}
    </>
  );
}
