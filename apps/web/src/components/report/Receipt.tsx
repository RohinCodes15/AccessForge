"use client";

import Link from "next/link";
import type { Ref } from "react";
import { ConfettiBurst } from "@/components/ui/ConfettiBurst";
import { Lifecycle } from "@/components/ui/Lifecycle";

export type SentReport = {
  readonly id: string;
  readonly status: string;
  readonly hasPhoto: boolean;
};

/** The report has arrived: a stamped ticket with where it stands and how to follow it. */
export function Receipt({
  receipt,
  headingRef,
  onAgain,
}: {
  readonly receipt: SentReport;
  readonly headingRef: Ref<HTMLHeadingElement>;
  readonly onAgain: () => void;
}) {
  return (
    <section aria-label="Your report" className="af-card af-pop scroll-mt-48 p-6 sm:p-9">
      <div className="flex flex-wrap items-center gap-x-8 gap-y-5">
        <span className="relative shrink-0">
          <ConfettiBurst className="size-[26rem]" />
          <Stamp />
        </span>
        <div role="status" aria-label="Report submitted" className="min-w-0 flex-1 basis-72">
          <h2 ref={headingRef} tabIndex={-1} className="af-h2">
            Report submitted
          </h2>
          <p className="mt-2 max-w-[56ch] text-lead text-ink">
            {receipt.status === "Status unavailable"
              ? "Your report was saved. Status unavailable."
              : `Your report was saved with status ${receipt.status}.`}{" "}
            {receipt.hasPhoto ? "Only reviewers can open your photo." : ""}
          </p>
          <p className="mt-2 text-small break-all text-muted">Report ID: {receipt.id}</p>
        </div>
      </div>
      <div className="af-divider mt-8 border-t pt-8">
        <h3 className="af-h3 mb-10">What happens next</h3>
        <Lifecycle current="unverified" />
      </div>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link className="af-button-primary" href={`/barriers?report=${receipt.id}`}>
          See it on the map
        </Link>
        <Link className="af-button-secondary" href={`/report/track?id=${receipt.id}`}>
          Track this report
        </Link>
        <button type="button" className="af-button-secondary" onClick={onAgain}>
          Report another barrier
        </button>
      </div>
    </section>
  );
}

/** A rubber stamp with a pin in it. */
function Stamp() {
  return (
    <svg aria-hidden="true" viewBox="0 0 120 120" className="size-28 overflow-visible">
      <circle
        cx={60}
        cy={60}
        r={56}
        className="af-ring fill-none stroke-lamp [transform-box:fill-box] origin-center"
        strokeWidth={4}
      />
      <g className="af-stamp origin-center [transform-box:fill-box]">
        <g transform="rotate(-9 60 60)">
          <circle cx={60} cy={60} r={52} className="fill-lamp-soft stroke-lamp" strokeWidth={6} />
          <circle
            cx={60}
            cy={60}
            r={41}
            className="fill-none stroke-lamp"
            strokeWidth={2.5}
            strokeDasharray="5 6"
            strokeLinecap="round"
          />
          <path d="M60 88S39 69 39 53a21 21 0 0 1 42 0c0 16-21 35-21 35z" className="fill-lamp" />
          <path
            d="M51 53l6.5 6.5L70 47"
            className="fill-none stroke-on-lamp"
            strokeWidth={6}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </g>
    </svg>
  );
}
