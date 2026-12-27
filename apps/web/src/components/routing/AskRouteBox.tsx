"use client";

import { AlertTriangle, Search } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import {
  buildAskRouteAnswer,
  EXAMPLE_QUESTIONS,
  askServiceMessage,
  resolveRouteQuestion,
  type AskRouteAnswer,
  type ResolvedQuestion,
} from "@/lib/ask-route";
import { BARRIER_TYPE_LABELS, type BarrierType } from "@/lib/barriers";
import { fetchStreetRoute, profileLabel, type RouteStatus } from "@/lib/routing-api";

const STATUS_TONE: Readonly<Record<RouteStatus, BadgeTone>> = {
  accessible: "modeled",
  uncertain: "warning",
  no_route: "warning",
};

const STATUS_SYMBOL: Readonly<Record<RouteStatus, string>> = {
  accessible: "✓",
  uncertain: "?",
  no_route: "×",
};

type AskState =
  | { readonly kind: "idle" }
  | {
      readonly kind: "loading";
      readonly resolved: Extract<ResolvedQuestion, { readonly ok: true }>;
    }
  | { readonly kind: "answer"; readonly answer: AskRouteAnswer }
  | { readonly kind: "parse_error"; readonly message: string }
  | {
      readonly kind: "service_error";
      readonly resolved: Extract<ResolvedQuestion, { readonly ok: true }>;
      readonly message: string;
    };

/**
 * Natural-language route question search box. Parses questions like
 * "Can I get from Damen & Jackson to the CORE Center in a wheelchair?",
 * queries the street routing API, and displays modeled status, barriers, and caveats.
 */
export function AskRouteBox() {
  const [question, setQuestion] = useState("");
  const [state, setState] = useState<AskState>({ kind: "idle" });
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  async function runQuestion(raw: string) {
    controllerRef.current?.abort();
    const resolved = resolveRouteQuestion(raw);
    if (!resolved.ok) {
      setState({ kind: "parse_error", message: resolved.message });
      return;
    }

    const controller = new AbortController();
    controllerRef.current = controller;
    setState({ kind: "loading", resolved });

    try {
      const analysis = await fetchStreetRoute(
        {
          dataset: resolved.dataset,
          start: resolved.origin.location,
          end: resolved.destination.location,
          profile: resolved.parsed.profile,
          budget: resolved.budget,
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setState({ kind: "answer", answer: buildAskRouteAnswer(resolved, analysis) });
    } catch (error: unknown) {
      if (controller.signal.aborted) return;
      const message = askServiceMessage(
        resolved.citySlug,
        resolved.cityName,
        error instanceof Error
          ? error.message
          : "Could not check that route right now. Try again or pick places in the form below.",
      );
      setState({ kind: "service_error", resolved, message });
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runQuestion(question);
  }

  function pickExample(example: string) {
    setQuestion(example);
    void runQuestion(example);
  }

  return (
    <section aria-labelledby="ask-route-heading" className="af-card mb-8 rounded-panel p-5 sm:p-7">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="ask-route-heading" className="af-h2">
          Ask about a route
        </h2>
        <Badge label="Modeled estimate" tone="modeled" />
      </div>
      <p className="mt-2 max-w-[66ch] text-small text-muted">
        Type a plain-English trip question to check modeled accessibility, recorded barriers, and
        coverage caveats.
      </p>

      <form
        role="search"
        aria-label="Ask an accessibility route question"
        onSubmit={handleSubmit}
        className="mt-4 flex flex-col gap-2.5 sm:flex-row"
      >
        <label htmlFor="ask-route-input" className="sr-only">
          Ask a route question
        </label>
        <div className="relative flex-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted"
          />
          <input
            id="ask-route-input"
            type="search"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder='e.g. "Can I get from Damen & Jackson to the CORE Center in a wheelchair?"'
            className="w-full rounded-card border border-line bg-canvas py-3 pr-4 pl-10 text-small text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lamp"
          />
        </div>
        <button
          type="submit"
          aria-busy={state.kind === "loading"}
          className="af-button-primary shrink-0 px-6"
        >
          {state.kind === "loading" ? "Checking…" : "Ask"}
        </button>
      </form>

      <div className="mt-3 flex flex-wrap items-center gap-1.5" aria-label="Example questions">
        <span className="text-caption text-muted">Try:</span>
        {EXAMPLE_QUESTIONS.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => pickExample(example)}
            className="af-chip min-h-9 px-3 text-left text-caption"
          >
            {example}
          </button>
        ))}
      </div>

      <div role="region" aria-live="polite" aria-label="Route answer" className="mt-5">
        {state.kind === "loading" ? (
          <p role="status" className="text-small text-muted">
            Checking modeled {profileLabel(state.resolved.parsed.profile).toLowerCase()} route from{" "}
            <strong className="text-ink">{state.resolved.origin.name}</strong> to{" "}
            <strong className="text-ink">{state.resolved.destination.name}</strong> in{" "}
            {state.resolved.cityName}…
          </p>
        ) : null}

        {state.kind === "parse_error" ? (
          <div
            role="alert"
            className="rounded-card border border-warning/40 bg-canvas/80 p-4 text-small text-ink"
          >
            {state.message}
          </div>
        ) : null}

        {state.kind === "service_error" ? (
          <div
            role="alert"
            className="space-y-3 rounded-card border border-warning/50 bg-canvas/80 p-4 text-small"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-warning" />
              <div>
                <p className="font-bold text-ink">
                  Could not model a route from {state.resolved.origin.name} to{" "}
                  {state.resolved.destination.name} ({state.resolved.cityName})
                </p>
                <p className="mt-1 text-muted">{state.message}</p>
              </div>
            </div>
            <div className="border-t border-line pt-3">
              <h3 className="text-caption font-bold tracking-wide text-muted uppercase">Caveats</h3>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-caption text-muted">
                <li>
                  AccessForge currently models a focused street box (~2 km) per city, not the entire
                  metro area.
                </li>
                <li>
                  No route result should be treated as an official inspection or a safe-route
                  guarantee.
                </li>
              </ul>
            </div>
          </div>
        ) : null}

        {state.kind === "answer" ? <AnswerCard answer={state.answer} /> : null}
      </div>
    </section>
  );
}

function AnswerCard({ answer }: { readonly answer: AskRouteAnswer }) {
  const { resolved } = answer;
  return (
    <div
      data-testid="ask-route-answer"
      className="space-y-4 rounded-card border border-line bg-canvas/85 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge
          label={answer.statusLabel}
          symbol={STATUS_SYMBOL[answer.status]}
          tone={STATUS_TONE[answer.status]}
        />
        <Badge label={profileLabel(resolved.parsed.profile)} tone="neutral" />
        <Badge label={resolved.cityName} tone="neutral" />
      </div>

      <div>
        <h3 className="af-h3 text-ink">{answer.headline}</h3>
        <p className="mt-1 text-small text-ink">{answer.summary}</p>
        <p className="mt-1.5 text-small text-muted">{answer.afterRepairsSummary}</p>
      </div>

      <div>
        <h4 className="text-caption font-bold tracking-wide text-muted uppercase">
          Recorded barriers ({answer.barriers.length})
        </h4>
        {answer.barriers.length === 0 ? (
          <p className="mt-1.5 text-small text-muted">
            No recorded barriers were reported along or avoided by this modeled route.
          </p>
        ) : (
          <ul className="mt-2 space-y-2" data-testid="ask-route-barriers">
            {answer.barriers.map((barrier) => (
              <li
                key={barrier.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line/80 bg-raised/60 px-3 py-2 text-small"
              >
                <span className="font-semibold text-ink">
                  {BARRIER_TYPE_LABELS[barrier.type as BarrierType] ?? barrier.type}
                  <span className="ml-2 font-normal text-muted">Severity {barrier.severity}/5</span>
                </span>
                <span className="flex flex-wrap items-center gap-1.5">
                  <Badge
                    label={barrier.verified ? "Verified" : "Unverified"}
                    symbol={barrier.verified ? "V" : "?"}
                    tone={barrier.verified ? "success" : "warning"}
                  />
                  <span className="text-caption text-muted">
                    {barrier.role === "avoided"
                      ? "Avoided by detour"
                      : barrier.blocks_profile
                        ? "Blocks this traveler"
                        : "Does not block"}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="border-t border-line pt-3">
        <h4 className="text-caption font-bold tracking-wide text-muted uppercase">Caveats</h4>
        <ul
          className="mt-1.5 list-disc space-y-1 pl-5 text-caption text-muted"
          data-testid="ask-route-caveats"
        >
          {answer.caveats.map((caveat) => (
            <li key={caveat}>{caveat}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
