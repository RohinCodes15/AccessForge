"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { fetchSummary, type ReportSummary } from "@/lib/reports-api";

type Summary = {
  readonly summary: ReportSummary | null;
  readonly error: string;
  readonly retry: () => void;
};
const SummaryContext = createContext<Summary | null>(null);

/** Asks for the report counts once, for the house in the heading and for the lists below it. */
export function PilotSummary({ children }: { readonly children: ReactNode }) {
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetchSummary(controller.signal)
      .then((response) => {
        if (!controller.signal.aborted) setSummary(response.data);
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted)
          setError(failure instanceof Error ? failure.message : "Could not load the summary.");
      });
    return () => controller.abort();
  }, [attempt]);
  const value = useMemo(
    () => ({
      summary,
      error,
      retry: () => {
        setError("");
        setAttempt((count) => count + 1);
      },
    }),
    [summary, error],
  );
  return <SummaryContext value={value}>{children}</SummaryContext>;
}

export function useSummary(): Summary {
  const value = useContext(SummaryContext);
  if (!value) throw new Error("useSummary needs a PilotSummary around it");
  return value;
}
