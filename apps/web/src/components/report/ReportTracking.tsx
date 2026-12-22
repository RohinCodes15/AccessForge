"use client";

import { RotateCw } from "lucide-react";
import { useEffect, useState } from "react";
import { Lifecycle } from "@/components/ui/Lifecycle";
import { StatePanel } from "@/components/ui/StatePanel";
import { verificationDisplay, verificationState, type VerificationState } from "@/lib/barriers";
import { fetchReport, reportStatusLabel } from "@/lib/reports-api";

type Result =
  | {
      readonly state: VerificationState | "unknown";
      readonly status: string;
      readonly explanation: string;
    }
  | { readonly error: string };

/** Where one report stands: its status in words, and how far along the street of steps it is. */
export function ReportTracking({ id }: { readonly id: string }) {
  const [result, setResult] = useState<Result | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetchReport(id, controller.signal);
        if (controller.signal.aborted) return;
        if (response?.data?.id !== id) throw new Error("Could not confirm this report’s status.");
        const { state } = response.data;
        setResult({
          state: verificationState(state),
          status: reportStatusLabel(state),
          explanation: verificationDisplay(state).explanation,
        });
      } catch (error) {
        if (!controller.signal.aborted)
          setResult({
            error: error instanceof Error ? error.message : "Could not load this report.",
          });
      }
    }
    void load();
    return () => controller.abort();
  }, [id, attempt]);

  function reload() {
    setResult(null);
    setAttempt((value) => value + 1);
  }
  return (
    <section aria-label="Report tracking" className="space-y-6">
      <p className="text-small text-muted">
        Report ID: <span className="break-all text-ink">{id}</span>
      </p>
      <div role="status">
        {result === null ? (
          <>
            <p className="sr-only">Loading report status…</p>
            <div aria-hidden="true" className="af-skeleton h-72 rounded-card" />
          </>
        ) : "status" in result ? (
          <div className="af-card p-6 sm:p-9">
            <h2 className="af-h2 af-spring-in origin-left">{result.status}</h2>
            <p className="mt-3 max-w-[60ch] text-lead text-muted">{result.explanation}</p>
            {result.state === "unknown" ? null : (
              <div className="af-divider mt-9 border-t pt-10">
                <Lifecycle current={result.state} />
              </div>
            )}
          </div>
        ) : null}
      </div>
      {result && "error" in result ? (
        <StatePanel kind="error" title="This report did not load" onRetry={reload}>
          {result.error}
        </StatePanel>
      ) : (
        <button type="button" disabled={!result} className="af-button-secondary" onClick={reload}>
          <RotateCw aria-hidden="true" className="size-5" />
          Refresh status
        </button>
      )}
    </section>
  );
}
