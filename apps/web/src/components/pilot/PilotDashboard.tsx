"use client";

import { Info } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatePanel } from "@/components/ui/StatePanel";
import { fetchSummary, type ReportSummary } from "@/lib/reports-api";
import { FeedbackForm } from "./FeedbackForm";
import { ReportCounts } from "./ReportCounts";

function day(value: string | null): string {
  return value ? value.slice(0, 10) : "No reports yet";
}

const LIMITS = [
  "A report is one person’s observation. “Verified” means a signed-in reviewer accepted it and recorded a reason; it is not a city inspection or an ADA determination.",
  "Counts reflect who chose to report, not how many barriers exist.",
  "Several reports can describe the same barrier; duplicates are not merged yet.",
  "A repair status does not mean the repair happened because of this site.",
  "Nothing here says a route is safe or usable.",
] as const;

function useSummary() {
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
  return {
    summary,
    error,
    retry: () => {
      setError("");
      setAttempt((value) => value + 1);
    },
  };
}

export function PilotDashboard({ feedbackEmail }: { readonly feedbackEmail: string | null }) {
  const { summary, error, retry } = useSummary();
  return (
    <div className="space-y-20 sm:space-y-28">
      <section aria-labelledby="counts-heading">
        <h2 id="counts-heading" className="af-h2">
          Reports received
        </h2>
        {error ? (
          <StatePanel
            kind="error"
            title="The report counts did not load"
            headingLevel="h3"
            onRetry={retry}
            retryLabel="Retry summary"
            className="mt-6"
          >
            {error}
          </StatePanel>
        ) : summary ? (
          <ReportCounts summary={summary} />
        ) : (
          <Skeleton label="Loading report counts…" className="mt-8 h-128 rounded-card" />
        )}
      </section>

      <div className="grid gap-x-16 gap-y-20 lg:grid-cols-2">
        <Provenance summary={summary} />
        <section aria-labelledby="limits-heading">
          <h2 id="limits-heading" className="af-h2">
            Method and limits
          </h2>
          <ul className="mt-6">
            {LIMITS.map((limit) => (
              <li key={limit} className="flex gap-3.5 border-t border-line/60 py-4">
                <Info aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
                {limit}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section
        aria-labelledby="modeled-heading"
        className="af-card grid items-center gap-x-12 gap-y-6 p-6 sm:p-10 lg:grid-cols-[1fr_auto]"
      >
        <div>
          <h2 id="modeled-heading" className="af-h2">
            Modeled repair planning
          </h2>
          <p className="mt-4 max-w-[72ch] text-muted">
            The repair planner runs on real Fremont streets from OpenStreetMap around Fremont BART.
            Its barriers are raised curbs mapped in OpenStreetMap, which nobody has checked on site,
            and community reports of severity 3 or higher. Budgets use typical modeled repair costs
            in US dollars, not quotes. Every result is a modeled estimate.
          </p>
        </div>
        <Link href="/planner" className="af-button-primary">
          Open the repair planner
        </Link>
      </section>

      <section
        aria-labelledby="feedback-heading"
        className="grid gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]"
      >
        <div>
          <h2 id="feedback-heading" className="af-h2">
            Feedback from advocates, residents, and city staff
          </h2>
          {feedbackEmail ? (
            <p className="mt-4 text-muted">
              Prefer email? Write to{" "}
              <a
                className="af-link break-words"
                href={`mailto:${feedbackEmail}?subject=${encodeURIComponent("AccessForge pilot feedback")}`}
              >
                {feedbackEmail}
              </a>
              .
            </p>
          ) : null}
        </div>
        <FeedbackForm />
      </section>
    </div>
  );
}

function Provenance({ summary }: { readonly summary: ReportSummary | null }) {
  const facts: readonly (readonly [string, ReactNode])[] = [
    [
      "Run by",
      "AccessForge, an independent community project piloting in Fremont, California. Not affiliated with or endorsed by the City of Fremont.",
    ],
    [
      "Source",
      "Community reports submitted through this site. Repair statuses are recorded by AccessForge reviewers. No City records are loaded.",
    ],
    ["First report", summary ? day(summary.first_report_at) : "Unavailable"],
    ["Latest report", summary ? day(summary.last_report_at) : "Unavailable"],
    [
      "Locations",
      <>
        Shown on the{" "}
        <Link href="/barriers" className="af-link">
          barrier map and list
        </Link>
        . Reports are anonymous; no names or contact details are stored.
      </>,
    ],
  ];
  return (
    <section aria-labelledby="provenance-heading">
      <h2 id="provenance-heading" className="af-h2">
        Where the data comes from
      </h2>
      <dl className="mt-6">
        {facts.map(([term, fact]) => (
          <div
            key={term}
            className="grid gap-x-6 gap-y-1 border-t border-line/60 py-4 sm:grid-cols-[8rem_1fr]"
          >
            <dt className="font-bold">{term}</dt>
            <dd className="text-muted">{fact}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
