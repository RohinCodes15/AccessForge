"use client";

import { useInView } from "motion/react";
import { useRef } from "react";
import { Odometer } from "@/components/ui/Odometer";

const defaultFormat = (value: number) => Math.round(value).toLocaleString("en-US");

/** A number that rolls up from zero when it scrolls into view, then rolls to each new value. */
export function CountUp({
  value,
  format = defaultFormat,
}: {
  readonly value: number;
  readonly format?: (value: number) => string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const isSeen = useInView(ref, { once: true });
  return (
    <span ref={ref}>
      {/* The new key replays the roll the moment the number can be seen. */}
      <Odometer key={isSeen ? "seen" : "waiting"} text={format(value)} isRollingIn />
    </span>
  );
}
