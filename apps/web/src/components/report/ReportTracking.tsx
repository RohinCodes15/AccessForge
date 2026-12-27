"use client";

import { RotateCw } from "lucide-react";
import { useEffect, useState } from "react";
import { Lifecycle } from "@/components/ui/Lifecycle";
import { StatePanel } from "@/components/ui/StatePanel";
import {
  BARRIER_TYPES,
  verificationDisplay,
  verificationState,
  type BarrierType,
  type VerificationState,
} from "@/lib/barriers";
import { repairStage, type RepairStage } from "@/lib/repair-stage";
import { fetchReport, reportStatusLabel } from "@/lib/reports-api";
import { ReportBlock } from "./ReportBlock";

type Loaded = {
  readonly state: VerificationState | "unknown";
  readonly status: string;
  readonly explanation: string;
  /** Null where the status or the kind of barrier leaves nothing to draw. */
  readonly drawn: { readonly type: BarrierType; readonly stage: RepairStage } | null;
};
type Result = (Loaded | { readonly error: string }) & { readonly attempt: number };

/** What there is to draw. The service's answer is not taken on trust. */
function drawnAs(kind: unknown, state: Loaded["state"]): Loaded["drawn"] {
  const type = BARRIER_TYPES.find((known) => known === kind);
  const stage = type ? repairStage({ type, state }) : null;
  return type && stage ? { type, stage } : null;
}

/**
 * Where one report stands: its status in words, the place as a block of street at that stage, and
 * how far along the street of steps it is.
 */
export function ReportTracking({ id }: { readonly id: string }) {
  const [result, setResult] = useState<Result | null>(null);
  const [attempt, setAttempt] = useState(0);
  const isLoading = result?.attempt !== attempt;

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetchReport(id, controller.signal);
        if (controller.signal.aborted) return;
        if (response?.data?.id !== id) throw new Error("Could not confirm this report’s status.");
        const state = verificationState(response.data.state);
        setResult({
          attempt,
          state,
          status: reportStatusLabel(state),
          explanation: verificationDisplay(state).explanation,
          drawn: drawnAs(response.data.type, state),
        });
      } catch (error) {
        if (!controller.signal.aborted)
          setResult({
            attempt,
            error: error instanceof Error ? error.message : "Could not load this report.",
          });
      }
    }
    void load();
    return () => controller.abort();
  }, [id, attempt]);

  function reload() {
    // What is known stays while it is checked again, so the block can play on from there.
    if (result && "error" in result) setResult(null);
    setAttempt((value) => value + 1);
  }
  const loaded = result && "status" in result ? result : null;
  return (
    <section aria-label="Report tracking" className="space-y-6">
      <p className="text-small text-muted">
        Report ID: <span className="break-all text-ink">{id}</span>
      </p>
      <div className={loaded ? "af-card p-6 sm:p-9" : undefined}>
        <div
          className={
            loaded?.drawn
              ? "grid gap-x-9 gap-y-7 md:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] md:items-center"
              : undefined
          }
        >
          <div role="status" aria-atomic="false">
            {isLoading ? <p className="sr-only">Loading report status…</p> : null}
            {loaded ? (
              // New with every answer, so that one which has not changed is told as well.
              <div key={loaded.attempt}>
                <h2 className="af-h2 af-spring-in origin-left">{loaded.status}</h2>
                <p className="mt-3 max-w-[60ch] text-lead text-muted">{loaded.explanation}</p>
              </div>
            ) : null}
          </div>
          {loaded?.drawn ? <ReportBlock key={loaded.drawn.type} {...loaded.drawn} /> : null}
        </div>
        {!loaded || loaded.state === "unknown" ? null : (
          <div className="af-divider mt-9 border-t pt-10">
            <Lifecycle current={loaded.state} />
          </div>
        )}
      </div>
      {result === null ? (
        // As tall as what comes, so that the page does not jump.
        <div aria-hidden="true" className="af-skeleton h-[59rem] rounded-card md:h-[39rem]" />
      ) : null}
      {result && "error" in result ? (
        <StatePanel kind="error" title="This report did not load" onRetry={reload}>
          {result.error}
        </StatePanel>
      ) : (
        <button type="button" disabled={isLoading} className="af-button-secondary" onClick={reload}>
          <RotateCw aria-hidden="true" className="size-5" />
          Refresh status
        </button>
      )}
    </section>
  );
}
