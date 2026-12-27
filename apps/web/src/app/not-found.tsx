import type { Metadata } from "next";
import Link from "next/link";
import { StartAtTop } from "@/components/motion/StartAtTop";
import { StatePanel } from "@/components/ui/StatePanel";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="af-page flex min-h-[80dvh] items-center justify-center pt-28 pb-16">
      <StartAtTop />
      <StatePanel
        kind="missing"
        isBare
        headingLevel="h1"
        title="This street is not on our map"
        action={
          <>
            <Link href="/" className="af-button-primary">
              Go to the overview
            </Link>
            <Link href="/city/fremont" className="af-button-secondary">
              Open a city map
            </Link>
          </>
        }
      >
        The address may have a typing mistake, or the page may have moved.
      </StatePanel>
    </div>
  );
}
