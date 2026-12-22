import { StatePanel } from "@/components/ui/StatePanel";

export function PlanError({
  message,
  onRetry,
  isBare = false,
}: {
  readonly message: string;
  readonly onRetry: () => void;
  readonly isBare?: boolean;
}) {
  return (
    <StatePanel
      kind="error"
      title="This plan did not load"
      headingLevel="h3"
      onRetry={onRetry}
      retryLabel="Try again"
      isBare={isBare}
    >
      {message}
    </StatePanel>
  );
}
