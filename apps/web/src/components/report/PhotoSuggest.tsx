"use client";

import { useEffect, useRef, useState } from "react";
import { BARRIER_TYPE_LABELS, MAX_SEVERITY } from "@/lib/barriers";
import type { PhotoSuggestion } from "@/lib/photo-model";

const PERCENT = 100;

type Props = {
  readonly photo: Blob;
  readonly suggestion: PhotoSuggestion | null;
  /** The form already holds other choices, which a suggestion never replaces by itself. */
  readonly isDifferent: boolean;
  readonly onSuggestion: (suggestion: PhotoSuggestion | null) => void;
  readonly onUse: (suggestion: PhotoSuggestion) => void;
};

/** Runs the image model on request only: it is a large download, and the photo stays here. */
export function PhotoSuggest({ photo, suggestion, isDifferent, onSuggestion, onUse }: Props) {
  const [status, setStatus] = useState<"idle" | "working" | "unsure" | "failed">("idle");
  // Removing or replacing the photo unmounts this; a late answer is then for the wrong photo.
  const isCurrent = useRef(false);
  useEffect(() => {
    isCurrent.current = true;
    return () => {
      isCurrent.current = false;
    };
  }, []);
  async function suggest() {
    setStatus("working");
    try {
      const { suggestFromPhoto } = await import("@/lib/photo-model");
      const result = await suggestFromPhoto(photo);
      if (!isCurrent.current) return;
      onSuggestion(result);
      setStatus(result ? "idle" : "unsure");
    } catch (error) {
      console.error("Photo suggestion failed", error);
      setStatus("failed");
    }
  }
  return (
    <div className="mt-3 space-y-2">
      <button
        type="button"
        className="af-button-secondary"
        aria-describedby="photo-suggest-help"
        aria-disabled={status === "working"}
        onClick={() => {
          if (status !== "working") void suggest();
        }}
      >
        {status === "working" ? "Looking at the photo…" : "Suggest type and severity"}
      </button>
      <p id="photo-suggest-help" className="text-sm text-muted">
        Optional. Runs on this device after a one-time download of about 13 MB. It knows only
        missing curb ramps, broken surfaces and obstructions, and is often wrong, most of all on
        severity.
      </p>
      <p role="status" className="text-ink">
        {status === "failed"
          ? "The suggestion could not run on this device. Choose the type and severity yourself."
          : status === "unsure"
            ? "No clear suggestion from this photo. Choose the type and severity yourself."
            : suggestion && status === "idle"
              ? `Modeled guess: ${BARRIER_TYPE_LABELS[suggestion.type]} (${Math.round(suggestion.confidence * PERCENT)}% match), severity ${suggestion.severity} of ${MAX_SEVERITY}. ${isDifferent ? "Your own choices were kept." : "Filled in below. Change anything that is wrong."}`
              : ""}
      </p>
      {suggestion && status === "idle" && isDifferent ? (
        <button type="button" className="af-button-secondary" onClick={() => onUse(suggestion)}>
          Use this guess instead
        </button>
      ) : null}
    </div>
  );
}
