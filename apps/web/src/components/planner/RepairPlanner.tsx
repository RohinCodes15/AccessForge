"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  DATASETS,
  DATASET_LABELS,
  DATASET_NOTES,
  PILOT_DATASET,
  budgetProblem,
  dataUri,
  defaultBudget,
  exportNotice,
  fetchPlan,
  formatNumber,
  isCityDataset,
  parseBudget,
  planCsv,
  type Dataset,
  type Plan,
} from "@/lib/planning-api";
import { ActionButton } from "@/components/ui/ActionButton";
import { Switch } from "@/components/ui/Switch";
import { useActionStatus } from "@/components/motion/use-action-status";
import { BudgetComparison } from "./BudgetComparison";
import { DatasetNotice } from "./DatasetNotice";
import { PlanResults } from "./PlanResults";
import { SavedScenarios } from "./SavedScenarios";

const DEFAULT_DATASET: Dataset = PILOT_DATASET;
const MAX_SAVED = 6;
const BUDGET_ERROR_ID = "budget-error";

type Run = {
  readonly dataset: Dataset;
  readonly budget: number;
  readonly attempt: number;
  readonly equityWeighting: boolean;
};

export function RepairPlanner({
  defaultDataset = DEFAULT_DATASET,
}: {
  readonly defaultDataset?: Dataset;
}) {
  const [dataset, setDataset] = useState<Dataset>(defaultDataset);
  const [budgetText, setBudgetText] = useState(String(defaultBudget(defaultDataset)));
  const [equityWeighting, setEquityWeighting] = useState(true);
  const [budgetError, setBudgetError] = useState("");
  const [run, setRun] = useState<Run>({
    dataset: defaultDataset,
    budget: defaultBudget(defaultDataset),
    attempt: 0,
    equityWeighting: true,
  });
  const [plan, setPlan] = useState<Plan | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<readonly Plan[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    fetchPlan(run.dataset, run.budget, controller.signal, run.equityWeighting)
      .then((result) => {
        if (controller.signal.aborted) return;
        setPlan(result);
        setIsLoading(false);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : "The planning run failed.");
        setIsLoading(false);
      });
    return () => controller.abort();
  }, [run]);

  const runStatus = useActionStatus(isLoading, error ? "error" : "success");

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    // The particle button stays enabled (and shows its spinner) while a run is in flight.
    if (isLoading) return;
    const budget = parseBudget(budgetText);
    const problem = budgetProblem(dataset, budget);
    if (problem || budget === null) {
      setBudgetError(problem);
      // After the error renders, so screen readers announce it as the field's description.
      requestAnimationFrame(() => document.getElementById("budget")?.focus());
      return;
    }
    setBudgetError("");
    setError("");
    setIsLoading(true);
    setRun((previous) => ({ dataset, budget, equityWeighting, attempt: previous.attempt + 1 }));
  }

  const isSaved =
    plan !== null &&
    saved.some(
      (item) =>
        item.dataset === plan.dataset &&
        item.budget === plan.budget &&
        item.equity_weighting === plan.equity_weighting &&
        item.snapshot_id === plan.snapshot_id,
    );

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="af-card grid gap-x-5 gap-y-4 p-5 sm:grid-cols-2 sm:p-7 lg:grid-cols-[1fr_14rem_auto] lg:items-end print:hidden"
      >
        <div className="af-label sm:col-span-2 lg:col-span-1">
          <label htmlFor="network">Network</label>
          <select
            id="network"
            className="af-select"
            value={dataset}
            aria-describedby="dataset-note"
            onChange={(event) => {
              const next = event.target.value as Dataset;
              setDataset(next);
              setBudgetText(String(defaultBudget(next)));
              setBudgetError("");
            }}
          >
            {DATASETS.map((key) => (
              <option key={key} value={key}>
                {DATASET_LABELS[key]}
              </option>
            ))}
          </select>
        </div>
        <label className="af-label">
          {isCityDataset(dataset) ? "Budget (USD)" : "Budget (cost units)"}
          <input
            id="budget"
            inputMode="decimal"
            className="af-input"
            value={budgetText}
            aria-invalid={budgetError ? true : undefined}
            aria-describedby={budgetError ? BUDGET_ERROR_ID : undefined}
            onChange={(event) => setBudgetText(event.target.value)}
          />
        </label>
        <ActionButton
          type="submit"
          status={runStatus}
          pendingLabel="Running…"
          successLabel="Plan ready"
          errorLabel="Run failed"
          className="self-end"
        >
          Run plan
        </ActionButton>
        {budgetError ? (
          <p id={BUDGET_ERROR_ID} className="font-semibold text-blocked sm:col-span-full">
            {budgetError}
          </p>
        ) : null}
        <p id="dataset-note" className="max-w-[78ch] text-ink sm:col-span-full">
          {DATASET_NOTES[dataset]}
        </p>
        {isCityDataset(dataset) ? (
          <div className="sm:col-span-full">
            <Switch isOn={equityWeighting} onToggle={setEquityWeighting}>
              Prioritize repairs near clinics, transit stops, and schools
            </Switch>
          </div>
        ) : null}
        <div className="af-divider border-t pt-4 sm:col-span-full">
          <DatasetNotice dataset={dataset} plan={plan} />
        </div>
      </form>

      <div role="status" aria-live="polite">
        {isLoading ? (
          <>
            <p className="sr-only">Running the optimization engine…</p>
            <div aria-hidden="true" className="af-skeleton h-56 rounded-card" />
          </>
        ) : error ? null : plan ? (
          <p className="sr-only">
            Plan ready for {DATASET_LABELS[plan.dataset]} at budget {formatNumber(plan.budget)}.
          </p>
        ) : null}
      </div>
      {error && !isLoading ? (
        <p role="alert" className="af-shake rounded-card bg-blocked-soft p-5 text-ink">
          {error}
          {plan ? " The results below are from the previous run." : ""}
        </p>
      ) : null}

      {plan ? (
        <>
          <PlanResults plan={plan} />
          <section aria-labelledby="save-heading" className="af-card p-5 sm:p-7">
            <h3 id="save-heading" className="af-h3">
              Compare and export
            </h3>
            <div className="mt-4 flex flex-wrap gap-3 print:hidden">
              <button
                type="button"
                disabled={isSaved || saved.length >= MAX_SAVED}
                onClick={() => setSaved((items) => [...items, plan])}
                className="af-button-secondary"
              >
                {isSaved ? "Scenario saved" : "Save scenario to compare"}
              </button>
              <a
                className="af-button-secondary"
                download={`accessforge-plan-${plan.dataset}-${plan.budget}.csv`}
                href={dataUri("text/csv", planCsv(plan))}
              >
                Download summary (CSV)
              </a>
              <a
                className="af-button-secondary"
                download={`accessforge-plan-${plan.dataset}-${plan.budget}.json`}
                href={dataUri(
                  "application/json",
                  JSON.stringify({ notice: exportNotice(plan), ...plan }, null, 2),
                )}
              >
                Download full result (JSON)
              </a>
              <button type="button" className="af-button-secondary" onClick={() => window.print()}>
                Print report
              </button>
            </div>
            <SavedScenarios
              saved={saved}
              onRemove={(item) => setSaved((items) => items.filter((other) => other !== item))}
            />
            <BudgetComparison current={plan} saved={saved} />
          </section>

          <section aria-labelledby="limits-heading" className="pt-2">
            <h3 id="limits-heading" className="af-h3">
              What this model does not know
            </h3>
            <ul className="mt-3 max-w-[74ch] list-disc space-y-1.5 pl-5 text-small text-muted marker:text-control">
              <li>
                {plan.synthetic || plan.saved
                  ? "Every barrier here is treated as certainly present. Uncertain reports are not sampled."
                  : "A barrier nobody has verified is there in some modeled runs and missing in others, so a repair counts for less than one whose barrier is confirmed."}
              </li>
              <li>
                Each repair has one fixed cost. The only cost check is whether a repair is still
                chosen when all costs move by {Math.round(plan.cost_perturbation_fraction * 100)}%
                in either direction.
              </li>
              <li>
                “Best” means best for this simplified model. Exhaustive search only works for small
                networks. Larger plans use a time-limited greedy method.
              </li>
              <li>
                Access counts weighted destinations within a fixed travel distance for{" "}
                {plan.network.profiles.length} modeled mobility profiles. It does not measure real
                trips. Engine version {plan.engine_version}.
              </li>
            </ul>
          </section>
        </>
      ) : null}
    </div>
  );
}
