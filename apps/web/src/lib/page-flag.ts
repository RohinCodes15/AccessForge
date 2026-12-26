import { useLayoutEffect } from "react";

type PageFlag = "steps" | "sheet" | "dialog" | "map";

const holders = new Map<PageFlag, number>();

function hold(flag: PageFlag, change: 1 | -1): void {
  const count = (holders.get(flag) ?? 0) + change;
  holders.set(flag, count);
  document.documentElement.toggleAttribute(`data-has-${flag}`, count > 0);
}

/**
 * Marks the whole page with `data-has-…` while something is on it. The style sheets must not ask
 * with `html:has(…)`: the browser then works out the style of the entire page again whenever a
 * button comes or goes anywhere, which on a map is in nearly every frame.
 */
export function usePageFlag(flag: PageFlag, isOn = true): void {
  useLayoutEffect(() => {
    if (!isOn) return;
    hold(flag, 1);
    return () => hold(flag, -1);
  }, [flag, isOn]);
}
