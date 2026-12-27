"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent } from "react";
import { isReportId } from "@/lib/reports-api";

/**
 * Opens the report named in the page's address (`?report=`), as the receipt links to it.
 * shortcut: finds it on the first page only, where the newest reports are; fetch it by itself if
 * older reports need links too.
 */
export function LinkedReport({ onOpen }: { readonly onOpen: (id: string) => void }) {
  const id = useSearchParams().get("report")?.toLowerCase();
  const open = useEffectEvent(onOpen);
  useEffect(() => {
    if (isReportId(id)) open(id);
  }, [id]);
  return null;
}
