"use client";

import type { ReactNode } from "react";
import { usePrefersReducedMotion } from "@/components/motion/use-prefers-reduced-motion";
import { Reveal } from "@/components/motion/Reveal";
import { FieldError } from "@/components/report/ReportField";
import { Badge } from "@/components/ui/Badge";
import { Traveler } from "@/components/ui/Traveler";

/** What the site does for access, each with a small working example of it. */
export function AccessPromises() {
  const isStill = usePrefersReducedMotion();
  const promises: readonly { readonly text: string; readonly example: ReactNode }[] = [
    {
      text: "Every map, diagram, and chart has an equivalent list or table.",
      example: <MapAndList />,
    },
    {
      text: "The site works with a keyboard, with a visible focus indicator.",
      example: <FocusRing />,
    },
    { text: "Color is never the only way we show meaning.", example: <WithoutColor /> },
    {
      text: "We respect your reduced-motion setting.",
      example: (
        <div className="flex items-center gap-5">
          <Traveler profileId="wheelchair" className="h-24 w-auto shrink-0" />
          <p className="text-small font-semibold">
            {isStill
              ? "Your device asks for less motion, so nothing here moves."
              : "Your device does not ask for less motion, so things here move."}
          </p>
        </div>
      ),
    },
    {
      text: "Form errors are written out and announced to screen readers.",
      example: (
        <div aria-hidden="true" className="w-full max-w-64">
          <div className="h-12 rounded-control border border-error bg-surface" />
          <FieldError id="example-error" error="Describe the barrier." />
        </div>
      ),
    },
  ];
  return (
    <ul className="mt-8 space-y-6">
      {promises.map(({ text, example }) => (
        <li key={text}>
          <Reveal className="group grid items-center gap-x-12 gap-y-5 md:grid-cols-[22rem_1fr]">
            <div className="grid min-h-40 place-items-center rounded-card border border-line bg-surface p-6">
              {example}
            </div>
            <p className="af-h3 max-w-[28ch] text-[1.5rem] leading-snug">{text}</p>
          </Reveal>
        </li>
      ))}
    </ul>
  );
}

const PINS = [
  { x: 24, y: 30 },
  { x: 66, y: 62 },
  { x: 92, y: 24 },
] as const;

function MapAndList() {
  return (
    <svg aria-hidden="true" viewBox="0 0 260 100" className="w-full">
      <rect width={118} height={100} rx={12} className="fill-raised" />
      <path d="M0 46h118M46 0v100M84 0v100M0 82h118" className="stroke-canvas" strokeWidth={6} />
      {PINS.map(({ x, y }, index) => (
        <g key={x} className="font-display text-[11px] font-extrabold">
          <circle cx={x} cy={y} r={10} className="fill-primary" />
          <text x={x} y={y + 4} textAnchor="middle" className="fill-on-primary">
            {index + 1}
          </text>
          <circle cx={152} cy={18 + index * 32} r={10} className="fill-primary" />
          <text x={152} y={22 + index * 32} textAnchor="middle" className="fill-on-primary">
            {index + 1}
          </text>
          <rect
            x={172}
            y={13 + index * 32}
            width={84 - index * 16}
            height={10}
            rx={5}
            className="fill-ink"
          />
        </g>
      ))}
    </svg>
  );
}

/** The focus ring goes from one button to the next, as the Tab key would move it. */
function FocusRing() {
  return (
    <div aria-hidden="true" className="relative flex gap-4">
      {[0, 1, 2].map((key) => (
        <span key={key} className="h-12 w-20 rounded-full border border-control bg-raised" />
      ))}
      <span className="absolute -inset-y-1.5 -left-1.5 w-23 rounded-full ring-3 ring-focus group-data-shown:[animation:af-tab_2.4s_steps(1)_0.5s_2]" />
    </div>
  );
}

/** The same three labels with their colors and without. */
function WithoutColor() {
  const labels = (
    <>
      <Badge label="Verified" tone="success" />
      <Badge label="Unverified" tone="warning" />
      <Badge label="Modeled" tone="modeled" />
    </>
  );
  return (
    <div aria-hidden="true" className="space-y-4">
      <div className="flex gap-2">{labels}</div>
      <div className="flex gap-2 grayscale">{labels}</div>
    </div>
  );
}
