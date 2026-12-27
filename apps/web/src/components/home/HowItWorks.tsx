"use client";

import Link from "next/link";
import { useInView } from "motion/react";
import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { PhotoScene, PlanScene, StampScene, type After } from "./step-scenes";

const STEPS = [
  {
    title: "Report",
    href: "/report",
    action: "Report a barrier",
    text: "Photograph a missing curb ramp, a broken surface or a blocked sidewalk and drop it on the map. No account, no name.",
    scene: PhotoScene,
  },
  {
    title: "Verify",
    href: "/verify",
    action: "See the verification queue",
    text: "Signed-in reviewers confirm or reject each report and say why. Every decision is kept in an audit log.",
    scene: StampScene,
  },
  {
    title: "Plan",
    href: "/planner",
    action: "Open the repair planner",
    text: "Set a budget. The engine looks for the group of repairs that opens the most accessible routes together, and explains each choice.",
    scene: PlanScene,
  },
] as const;

/** Between one lamp striking and the next, the first time the street comes into view. */
const STEP_GAP_S = 0.9;

/** Three lamps on one street come on in turn, each over one step. Pointing at a step replays it. */
export function HowItWorks() {
  return (
    <ol className="grid gap-y-14 md:grid-cols-3">
      {STEPS.map((step, index) => (
        <Step key={step.href} index={index} {...step} />
      ))}
    </ol>
  );
}

function Step({
  index,
  title,
  href,
  action,
  text,
  scene: Scene,
}: (typeof STEPS)[number] & { readonly index: number }) {
  const ref = useRef<HTMLLIElement>(null);
  const isShown = useInView(ref, { once: true, amount: 0.6 });
  const [replays, setReplays] = useState(0);
  const after: After = (seconds) => ({ animationDelay: `calc(var(--turn) + ${seconds}s)` });
  return (
    <li
      ref={ref}
      style={{ "--in-line": `${index * STEP_GAP_S}s` } as CSSProperties}
      // Side by side the lamps come on in turn; one above another, each when it is reached.
      className={`[--turn:0s] ${replays ? "" : "md:[--turn:var(--in-line)]"} ${isShown ? "" : "af-wait"}`}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setReplays((count) => count + 1);
      }}
    >
      <Lamp key={replays} number={index + 1} strike={after(0)}>
        <Scene after={after} />
      </Lamp>
      <div className="pt-7 md:pr-10">
        <h3 className="af-h2">{title}</h3>
        <p className="mt-3 max-w-sm text-muted">{text}</p>
        <Link href={href} className="af-link mt-4 inline-flex min-h-11 items-center">
          {action}
        </Link>
      </div>
    </li>
  );
}

/** A street lamp and what stands in its light. The ground runs on into the next step. */
function Lamp({
  number,
  strike,
  children,
}: {
  readonly number: number;
  readonly strike: CSSProperties;
  readonly children: ReactNode;
}) {
  const cone = `step-cone-${number}`;
  return (
    <svg aria-hidden="true" viewBox="0 0 400 330" className="block w-full overflow-visible">
      <defs>
        <linearGradient id={cone} x1={0} x2={0} y1={0} y2={1}>
          <stop offset="0" stopColor="var(--color-lamp-hot)" stopOpacity={0.6} />
          <stop offset="1" stopColor="var(--color-lamp)" stopOpacity={0.08} />
        </linearGradient>
      </defs>
      <g className="af-strike" style={strike}>
        <path d="M112 44L22 300H372L150 44z" fill={`url(#${cone})`} />
        <ellipse cx={197} cy={300} rx={175} ry={11} className="fill-lamp/35" />
      </g>
      <path
        d="M42 300V62a34 34 0 0 1 34 -34h34"
        className="fill-none stroke-control"
        strokeWidth={8}
        strokeLinecap="round"
      />
      <rect x={104} y={24} width={54} height={17} rx={8.5} className="fill-control" />
      <rect
        x={104}
        y={24}
        width={54}
        height={17}
        rx={8.5}
        className="af-strike fill-lamp-hot"
        style={strike}
      />
      <rect x={24} y={148} width={36} height={40} rx={8} className="fill-ink" />
      <text
        x={42}
        y={177}
        textAnchor="middle"
        className="fill-canvas font-display text-[1.625rem] font-bold"
      >
        {number}
      </text>
      {children}
      <path d="M0 302H400" className="stroke-line" strokeWidth={4} />
    </svg>
  );
}
