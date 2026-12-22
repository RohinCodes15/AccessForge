import { ViewTransition, type ReactNode } from "react";
import { FLY_TRANSITION } from "@/components/home/fly-transition";

// Templates remount on every navigation. Route changes are transitions, so this crossfades the
// old page into the new one, and named elements (the page title) morph between pages.
// Choosing a city on the home page (type "fly") rushes into the city page instead.
// Browsers without the View Transitions API simply swap pages. Reduced motion: see globals.css.
export default function Template({ children }: { readonly children: ReactNode }) {
  return (
    <ViewTransition
      enter={{ [FLY_TRANSITION]: "af-fly", default: "auto" }}
      exit={{ [FLY_TRANSITION]: "af-fly", default: "auto" }}
    >
      {children}
    </ViewTransition>
  );
}
