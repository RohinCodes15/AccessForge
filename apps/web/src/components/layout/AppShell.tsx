import type { ReactNode } from "react";
import { MotionRoot } from "@/components/motion/MotionRoot";
import { PointerEffects } from "@/components/motion/PointerEffects";
import { SiteBar } from "./SiteBar";
import { SiteFooter } from "./SiteFooter";

export const MAIN_CONTENT_ID = "main-content";

// A floating bar over the page, then the page edge to edge, then the footer. Pages choose their
// own width: reading pages use `af-page`, map pages the whole window (components/layout/MapStage).
export function AppShell({ children }: { readonly children: ReactNode }) {
  return (
    // One motion provider for the whole app; it honours the visitor's reduced-motion setting.
    <MotionRoot>
      <PointerEffects />
      <div className="flex min-h-dvh flex-col">
        <a
          href={`#${MAIN_CONTENT_ID}`}
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-primary focus:px-6 focus:py-3 focus:font-bold focus:text-on-primary"
        >
          Skip to main content
        </a>
        <SiteBar />
        {/* Clips the 3D lean of cards at the window's edge without making a scroll container. */}
        <main id={MAIN_CONTENT_ID} tabIndex={-1} className="flex-1 overflow-x-clip outline-none">
          {children}
        </main>
        <SiteFooter />
      </div>
    </MotionRoot>
  );
}
