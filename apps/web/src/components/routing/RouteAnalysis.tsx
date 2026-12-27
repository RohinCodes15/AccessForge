"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { prefersReducedMotion } from "@/components/barriers/use-map-instance";
import { useActionStatus } from "@/components/motion/use-action-status";
import type { StopKey } from "@/components/planner/CityRoute";
import { PlanMapKey } from "@/components/planner/PlanMap";
import { useLoaded } from "@/components/planner/use-loaded";
import { Notice } from "@/components/ui/Notice";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatePanel } from "@/components/ui/StatePanel";
import {
  DATASET_LABELS,
  PILOT_DATASET,
  budgetProblem,
  citySlug,
  defaultBudget,
  fetchPlan,
  isCityDataset,
  parseBudget,
  type Dataset,
  type Plan,
} from "@/lib/planning-api";
import {
  STATUS_WORDS,
  StaleSnapshotError,
  fetchRouteAnalysis,
  type RouteAnalysis as RouteAnalysisData,
  type RouteQuery,
} from "@/lib/routing-api";
import { suggestedTrip, tripEnds } from "@/lib/trips";
import { RouteResults } from "./RouteResults";
import { TripForm, type TripChoice } from "./TripForm";
import { TripStage } from "./TripStage";

const DAY = new Intl.DateTimeFormat("en-US", { dateStyle: "long" });
const NOTHING: TripChoice = { origin: "", destination: "", profile: "" };

/** Opens on the trip that shows best what a repair changes; the first of each list without one. */
function openingChoice(plan: Plan): TripChoice {
  const { origins, destinations } = tripEnds(plan);
  const trip = suggestedTrip(plan);
  const listed = (items: readonly { readonly id: string }[], id: string | undefined) =>
    (items.find((item) => item.id === id) ?? items[0])?.id ?? "";
  return {
    origin: listed(origins, trip?.origin),
    destination: listed(destinations, trip?.destination),
    profile: listed(plan.network.profiles, undefined),
  };
}

export function RouteAnalysis({
  defaultDataset = PILOT_DATASET,
}: {
  readonly defaultDataset?: Dataset;
}) {
  const [dataset, setDataset] = useState<Dataset>(defaultDataset);
  const [attempt, setAttempt] = useState(0);
  const { data: plan, error: loadError } = useLoaded(`${dataset} ${attempt}`, (signal) =>
    fetchPlan(dataset, defaultBudget(dataset), signal),
  );
  const [picked, setPicked] = useState<Partial<TripChoice>>({});
  const [active, setActive] = useState<StopKey>("start");
  const [budgetText, setBudgetText] = useState(String(defaultBudget(defaultDataset)));
  const [budgetError, setBudgetError] = useState("");
  // Each check is a new object, so asking the same question twice asks the service twice.
  const [query, setQuery] = useState<RouteQuery | null>(null);
  const [analysis, setAnalysis] = useState<RouteAnalysisData | null>(null);
  const [error, setError] = useState("");
  // Snapshot the user last saw for this network; sent so a changed network is refused, not mixed.
  const snapshotRef = useRef<string | null>(null);
  const budgetRef = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const isChecking = query !== null && !analysis && !error;
  const choice = plan ? { ...openingChoice(plan), ...picked } : NOTHING;
  const canCheck = Boolean(choice.origin && choice.destination && choice.profile);

  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    fetchRouteAnalysis(query, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        snapshotRef.current = result.snapshot_id;
        setAnalysis(result);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        if (reason instanceof StaleSnapshotError) snapshotRef.current = null;
        setError(reason instanceof Error ? reason.message : "The route check failed.");
      });
    return () => controller.abort();
  }, [query]);

  // Focus moves to the new alert or result so screen-reader and keyboard users land on it. The
  // page scrolls to the map above the result, which draws the route at the same moment.
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);
  useEffect(() => {
    if (!analysis) return;
    resultsRef.current?.focus({ preventScroll: true });
    stageRef.current?.scrollIntoView?.({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, [analysis]);

  /** Any change to the inputs makes the shown result and any pending request stale. */
  function clearResults() {
    setQuery(null);
    setAnalysis(null);
    setError("");
  }

  function changeDataset(next: Dataset) {
    setDataset(next);
    setBudgetText(String(defaultBudget(next)));
    setBudgetError("");
    setPicked({});
    snapshotRef.current = null;
    clearResults();
  }

  function choose(patch: Partial<TripChoice>) {
    setPicked((previous) => ({ ...previous, ...patch }));
    clearResults();
  }

  function check() {
    const budget = parseBudget(budgetText);
    const problem = budgetProblem(dataset, budget);
    setBudgetError(problem);
    if (problem || budget === null) {
      budgetRef.current?.focus();
      return;
    }
    clearResults();
    setQuery({ dataset, ...choice, budget, snapshotId: snapshotRef.current ?? undefined });
  }

  const status = useActionStatus(isChecking, error ? "error" : analysis ? "success" : null);
  return (
    <div className="space-y-6">
      <div className="af-card grid overflow-hidden rounded-panel lg:grid-cols-[26rem_minmax(0,1fr)]">
        <TripForm
          dataset={dataset}
          onDatasetChange={changeDataset}
          plan={plan}
          choice={choice}
          onChoose={choose}
          active={active}
          onActiveChange={setActive}
          budget={budgetText}
          onBudgetChange={(text) => {
            setBudgetText(text);
            clearResults();
          }}
          budgetError={budgetError}
          budgetRef={budgetRef}
          status={status}
          canCheck={canCheck}
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            // The button stays focusable (and shows its spinner) while a check is in flight.
            if (!isChecking) check();
          }}
        />
        <div ref={stageRef} className="grid min-w-0">
          {plan ? (
            <TripStage
              key={dataset}
              plan={plan}
              trip={choice}
              analysis={analysis}
              active={active}
              onPick={(key, id) => {
                choose(key === "start" ? { origin: id } : { destination: id });
                setActive(key === "start" ? "end" : "start");
              }}
            />
          ) : loadError ? (
            <StatePanel
              kind="error"
              title="The network did not load"
              isBare
              className="self-center"
              onRetry={() => setAttempt((count) => count + 1)}
            >
              {loadError}
            </StatePanel>
          ) : (
            <Skeleton
              label="Loading the network…"
              className="af-night h-[46svh] min-h-80 lg:h-full"
            />
          )}
        </div>
      </div>
      {citySlug(dataset) ? <PlanMapKey /> : null}

      <div role="status" aria-live="polite">
        {isChecking ? (
          <>
            <p className="sr-only">Checking the modeled route…</p>
            <div aria-hidden="true" className="af-skeleton h-72 rounded-card" />
          </>
        ) : null}
        {analysis ? (
          <p className="text-lead font-semibold text-ink">
            Route check complete. Current network: {STATUS_WORDS[analysis.current.status]}.
            Simulation with recommended repairs: {STATUS_WORDS[analysis.after_repairs.status]}.
          </p>
        ) : null}
        {plan && !canCheck ? (
          <p className="font-semibold text-info">
            This demonstration network has no starts, ends or profiles to choose from.
          </p>
        ) : null}
      </div>

      {error ? (
        <StatePanel ref={errorRef} kind="error" title="No route result" onRetry={check}>
          {error}
        </StatePanel>
      ) : null}

      {analysis && plan ? (
        <div ref={resultsRef} tabIndex={-1}>
          <RouteResults analysis={analysis} network={plan.network} />
        </div>
      ) : null}
      <DataNotice dataset={dataset} savedAt={plan?.saved?.computed_at} />
    </div>
  );
}

/** Where the network comes from and what a route on it is not. */
function DataNotice({
  dataset,
  savedAt,
}: {
  readonly dataset: Dataset;
  readonly savedAt: string | undefined;
}) {
  return (
    <Notice label="About this network">
      <h2 className="font-semibold">
        {dataset === PILOT_DATASET
          ? "Real Fremont streets, unverified barriers"
          : isCityDataset(dataset)
            ? DATASET_LABELS[dataset]
            : "Synthetic demonstration, not Fremont data"}
      </h2>
      <p className="mt-1">Modeled path. Not checked on site and not a safe route.</p>
      {savedAt ? (
        <p className="mt-1">
          These routes were worked out in advance on {DAY.format(new Date(savedAt))} between some of
          the homes and places.
        </p>
      ) : null}
      {/* Full provenance stays one click away; the visible line keeps the key caveats. */}
      <details className="mt-1">
        <summary className="af-link inline-flex min-h-11 cursor-pointer items-center">
          Data details
        </summary>
        <p className="max-w-[78ch] text-muted">
          {isCityDataset(dataset)
            ? "Streets, stairs, raised curbs and destinations come from OpenStreetMap. Where Project Sidewalk covers the city, its barriers rated 3 or higher count too. Homes come from the 2020 Census or are sample points. AccessForge has not checked the barriers on site."
            : "Streets, barriers and destinations here are generated."}{" "}
          A route is a modeled path over this network. It is not checked on site and is not a
          safe-route determination.
        </p>
      </details>
    </Notice>
  );
}
