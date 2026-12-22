import { ViewTransition, type ReactNode } from "react";
import { FLY_TRANSITION } from "@/components/home/fly-transition";

// Templates remount on every navigation. Route changes are transitions, so the old page lifts away
// as the new one comes up, and named elements (the page title) morph between pages.
// Choosing a city on the home page (type "fly") rushes into the city page instead.
// Browsers without the View Transitions API simply swap pages. Reduced motion: styles/motion.css.
export default function Template({ children }: { readonly children: ReactNode }) {
  return (
    <ViewTransition
      enter={{ [FLY_TRANSITION]: "af-fly", default: "af-page" }}
      exit={{ [FLY_TRANSITION]: "af-fly", default: "af-page" }}
      // Without this, every part of a page that loads late fades the whole page over, and takes the
      // pointer off whatever it is on.
      default="none"
    >
      {children}
    </ViewTransition>
  );
}
