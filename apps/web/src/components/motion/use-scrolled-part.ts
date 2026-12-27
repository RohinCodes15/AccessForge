import { useMotionValueEvent, useScroll } from "motion/react";
import { useState, type RefObject } from "react";

/**
 * Tells which of the equal parts of a pinned story the page has been scrolled to. Choosing a part
 * scrolls there too, so that the two always agree.
 */
export function useScrolledPart(trackRef: RefObject<HTMLElement | null>, count: number) {
  const [part, setPart] = useState(0);
  const { scrollYProgress: progress } = useScroll({
    target: trackRef,
    offset: ["start start", "end end"],
  });
  useMotionValueEvent(progress, "change", (value) =>
    setPart(Math.min(Math.floor(value * count), count - 1)),
  );
  /** `share` is how far into the part to go, from 0 to 1. */
  const goTo = (index: number, share = 0.5) => {
    setPart(index);
    const track = trackRef.current;
    if (!track) return;
    const { top, height } = track.getBoundingClientRect();
    const down = ((height - window.innerHeight) * (index + share)) / count;
    window.scrollBy({ top: top + down, behavior: "instant" });
  };
  return { part, goTo, progress };
}
