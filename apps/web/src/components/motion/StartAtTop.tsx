"use client";

import { useLayoutEffect } from "react";

/**
 * Scrolls to the top before the screen it stands on first shows. For the screens that take a page's
 * place when it is missing or fails: Next's own scrolling goes away together with that page.
 */
export function StartAtTop() {
  useLayoutEffect(() => {
    document.documentElement.scrollTop = 0;
  }, []);
  return null;
}
