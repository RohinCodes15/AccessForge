"use client";

import { m, useInView, useScroll, useSpring, useTransform } from "motion/react";
import { Fragment, useRef } from "react";
import { MOTION_SPRING } from "@/components/motion/motion-tokens";
import { usePrefersReducedMotion } from "@/components/motion/use-prefers-reduced-motion";
import { MotionRoot } from "@/components/motion/MotionRoot";
import { parseInlineTokens, splitLead, type PatchNotesSection } from "@/lib/patch-notes-text";

/** Sections about what is missing. Their lamps stay dark. */
const MISSING = /doesn.t work|not in this/i;
const CROSSING_BARS = 5;

/**
 * The notes as a street seen from above. Its middle line lights up as far as the reader has
 * come, and a lamp comes on beside every note they reach.
 */
export function PatchStreet({ sections }: { readonly sections: readonly PatchNotesSection[] }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <MotionRoot>
      <div ref={ref} className="relative">
        <Road streetRef={ref} />
        {sections.map((section) => (
          <section
            key={section.heading}
            className="relative grid gap-x-28 pb-20 pl-16 last:pb-6 sm:pl-24 lg:grid-cols-[17rem_minmax(0,1fr)] lg:pl-0"
          >
            <Crossing />
            <h2 className="af-h2 mb-8 lg:sticky lg:top-32 lg:mb-0 lg:self-start lg:text-right">
              <RichText text={section.heading} />
            </h2>
            <div className="space-y-10">
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph} className="max-w-[68ch] text-lead text-muted">
                  <RichText text={paragraph} />
                </p>
              ))}
              {section.items.length ? (
                <ul className="space-y-12">
                  {section.items.map((item) => (
                    <Note key={item} text={item} isDark={MISSING.test(section.heading)} />
                  ))}
                </ul>
              ) : null}
            </div>
          </section>
        ))}
      </div>
    </MotionRoot>
  );
}

const ROAD =
  "absolute inset-y-0 left-0 w-10 overflow-hidden rounded-full af-night sm:w-14 lg:left-[18.75rem]";
const DASHES = "absolute inset-y-0 left-1/2 w-1 -translate-x-1/2 rounded-full";

function Road({ streetRef }: { readonly streetRef: React.RefObject<HTMLDivElement | null> }) {
  const isStill = usePrefersReducedMotion();
  const { scrollYProgress } = useScroll({ target: streetRef, offset: ["start 65%", "end 75%"] });
  const progress = useSpring(scrollYProgress, MOTION_SPRING);
  // A window slides down over lit dashes that hold still, so nothing stretches.
  const windowY = useTransform(progress, [0, 1], ["-100%", "0%"]);
  const dashesY = useTransform(progress, [0, 1], ["100%", "0%"]);
  return (
    <div aria-hidden="true" className={ROAD}>
      <div
        className={`${DASHES} bg-[repeating-linear-gradient(180deg,var(--color-line)_0_26px,transparent_26px_48px)]`}
      />
      <m.div
        className="absolute inset-0 overflow-hidden"
        style={isStill ? undefined : { y: windowY }}
      >
        <m.div className="absolute inset-0" style={isStill ? undefined : { y: dashesY }}>
          <div
            className={`${DASHES} bg-[repeating-linear-gradient(180deg,var(--color-lamp)_0_26px,transparent_26px_48px)]`}
          />
        </m.div>
      </m.div>
    </div>
  );
}

/** A crosswalk where each section begins. */
function Crossing() {
  return (
    <span
      aria-hidden="true"
      className="absolute top-1 left-0 z-1 flex h-9 w-10 af-night justify-evenly sm:w-14 lg:left-[18.75rem]"
    >
      {Array.from({ length: CROSSING_BARS }, (_, index) => (
        <span key={index} className="w-1 bg-ink/75 sm:w-1.5" />
      ))}
    </span>
  );
}

function Note({ text, isDark }: { readonly text: string; readonly isDark: boolean }) {
  const ref = useRef<HTMLLIElement>(null);
  const isReached = useInView(ref, { once: true, margin: "0px 0px -30% 0px" });
  const { lead, body } = splitLead(text);
  const isLit = isReached && !isDark;
  return (
    <li ref={ref} className="relative">
      <Lamp isLit={isLit} />
      {lead ? (
        <h3 className="af-h3 text-[1.375rem]">
          <RichText text={lead} />
        </h3>
      ) : null}
      <p className="mt-2 max-w-[68ch] text-muted">
        <RichText text={body} />
      </p>
    </li>
  );
}

/** A lamp seen from above, on the curb, with the light it throws on the road. */
function Lamp({ isLit }: { readonly isLit: boolean }) {
  return (
    <span aria-hidden="true" className="absolute top-3 -left-6 sm:-left-10 lg:-left-7">
      <span className="absolute top-0 right-0 h-1 w-5 -translate-y-1/2 rounded-full bg-control sm:w-7" />
      <span className="absolute top-0 right-3 size-3.5 -translate-y-1/2 rounded-full bg-control sm:right-5.25" />
      {isLit ? (
        <>
          <span className="af-strike absolute top-0 -right-11 size-32 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--color-lamp)_42%,transparent),transparent)] sm:-right-9" />
          <span className="af-strike absolute top-0 right-3 size-3.5 -translate-y-1/2 rounded-full border-2 border-on-lamp bg-lamp sm:right-5.25" />
        </>
      ) : null}
    </span>
  );
}

export function RichText({ text }: { readonly text: string }) {
  return parseInlineTokens(text).map((token, index) => {
    if (token.kind === "strong")
      return (
        <strong key={index} className="font-bold text-ink">
          {/* Bold text can hold code of its own. */}
          <RichText text={token.value} />
        </strong>
      );
    if (token.kind === "code")
      return (
        <code
          key={index}
          className="rounded-sm bg-ink/10 px-1.5 py-0.5 font-mono text-[0.85em] [overflow-wrap:anywhere] text-ink"
        >
          {token.value}
        </code>
      );
    return <Fragment key={index}>{token.value}</Fragment>;
  });
}
