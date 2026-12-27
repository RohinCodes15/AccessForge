"use client";

import { useState } from "react";
import type { PhotoSize } from "@/lib/barriers";
import { reportPhotoUrl } from "@/lib/review-api";

/** The photo sent with a report. The API gives it to signed-in reviewers only. */
export function ReportPhoto({
  reportId,
  size,
}: {
  readonly reportId: string;
  readonly size: PhotoSize;
}) {
  const [hasFailed, setHasFailed] = useState(false);
  const url = reportPhotoUrl(reportId);
  return (
    <div className="af-divider mt-6 border-t pt-5">
      <h3 className="af-h3">Photo</h3>
      {hasFailed ? (
        <p role="alert" className="mt-2 text-small font-semibold text-error">
          The photo could not be loaded. Refresh the reports, or sign in again if your session has
          ended.
        </p>
      ) : (
        <>
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="mt-3 block w-fit rounded-control"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- private: the image optimiser would fetch it without the reviewer's session and cache it */}
            <img
              src={url}
              alt="Photo sent with this report"
              width={size.width}
              height={size.height}
              onError={() => setHasFailed(true)}
              className="h-auto max-h-96 w-auto max-w-full rounded-control"
            />
            <span className="sr-only">Open full size in a new tab</span>
          </a>
          <p className="mt-2 text-caption text-muted">
            Only signed-in reviewers can open this photo. Select it to see it full size.
          </p>
        </>
      )}
    </div>
  );
}
