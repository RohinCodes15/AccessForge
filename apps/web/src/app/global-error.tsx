"use client";

import { useEffect } from "react";
import { StatePanel } from "@/components/ui/StatePanel";
import "./globals.css";

type Props = { readonly error: unknown; readonly retry: () => void };

/** Only for a failure in the frame around every page. It replaces that frame, so it stands alone. */
export default function GlobalError({ error, retry }: Props) {
  useEffect(() => {
    console.error("The site frame stopped working", error);
  }, [error]);
  return (
    <html lang="en">
      <body>
        <title>AccessForge stopped working</title>
        <main className="flex min-h-dvh items-center justify-center px-5">
          <StatePanel
            kind="error"
            isBare
            headingLevel="h1"
            title="AccessForge stopped working"
            onRetry={retry}
          >
            Something failed before the page could open. Retry loads it again.
          </StatePanel>
        </main>
      </body>
    </html>
  );
}
