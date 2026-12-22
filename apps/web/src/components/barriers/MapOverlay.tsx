import { Skeleton } from "@/components/ui/Skeleton";
import { StatePanel } from "@/components/ui/StatePanel";

/** What covers a map until it is ready, or when it never will be. */
export function MapOverlay({
  status,
  canEnterCoordinates,
  onRetry,
}: {
  readonly status: "loading" | "error";
  readonly canEnterCoordinates: boolean;
  readonly onRetry: () => void;
}) {
  if (status === "loading") {
    return (
      <Skeleton label="Loading map…" className="absolute inset-0">
        {/* Dark streets, so the wait already looks like a map. */}
        <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" className="size-full">
          <path
            d="M-10 90L410 40M-10 210L410 170M90-10L130 310M270-10L300 310M-10 150L410 260"
            className="stroke-canvas"
            strokeWidth="12"
          />
        </svg>
      </Skeleton>
    );
  }
  return (
    <div className="absolute inset-0 left-(--map-inset,0px) flex items-center justify-center p-4">
      <StatePanel kind="error" title="The map could not be loaded." onRetry={onRetry}>
        {canEnterCoordinates
          ? "Enter coordinates using the fields instead."
          : "Every barrier is still available in the list."}
      </StatePanel>
    </div>
  );
}
