"use client";

import Link from "next/link";
import { useEffect } from "react";
import { StartAtTop } from "@/components/motion/StartAtTop";
import { StatePanel } from "@/components/ui/StatePanel";

type Props = { readonly error: unknown; readonly retry: () => void };

/** Any page that stops working ends here, with the site's navigation still around it. */
export default function PageError({ error, retry }: Props) {
  useEffect(() => {
    console.error("A page stopped working", error);
  }, [error]);
  return (
    <div className="af-page flex min-h-[80dvh] items-center justify-center pt-28 pb-16">
      <StartAtTop />
      <StatePanel
        kind="error"
        isBare
        headingLevel="h1"
        title="This page stopped working"
        onRetry={retry}
        action={
          <Link href="/" className="af-button-secondary">
            Go to the overview
          </Link>
        }
      >
        Something failed while the page was being put together. Retry loads it again.
      </StatePanel>
    </div>
  );
}
