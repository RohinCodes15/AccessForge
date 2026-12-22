"use client";

import { ScanSearch } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { IconTile } from "@/components/ui/Icon";
import { BARRIER_TYPE_LABELS, MAX_SEVERITY } from "@/lib/barriers";
import { BARRIER_DRAWINGS } from "@/lib/drawings";
import type { PhotoSuggestion } from "@/lib/photo-model";

const PERCENT = 100;
const NO_GUESS = {
  failed: "The suggestion could not run on this device. Choose the type and severity yourself.",
  unsure: "No clear suggestion from this photo. Choose the type and severity yourself.",
} as const;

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
  const isWorking = status === "working";
  const guess = status === "idle" ? suggestion : null;
  return (
    <>
      {isWorking ? <span aria-hidden="true" className="af-scan absolute inset-0" /> : null}
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 bg-linear-to-t from-abyss from-35% to-transparent p-6 pt-20 pb-12">
        <div role="status" className="w-full max-w-md empty:hidden">
          {guess ? (
            <Guess guess={guess} isDifferent={isDifferent} />
          ) : status in NO_GUESS ? (
            <p className="af-pop rounded-card bg-surface/95 p-4 text-center text-small text-ink">
              {NO_GUESS[status as keyof typeof NO_GUESS]}
            </p>
          ) : null}
        </div>
        {guess ? null : (
          <>
            <button
              type="button"
              className="af-button-secondary bg-surface/90"
              aria-describedby="photo-suggest-help"
              aria-disabled={isWorking}
              onClick={() => {
                if (!isWorking) void suggest();
              }}
            >
              <ScanSearch aria-hidden="true" className="size-5" />
              {isWorking ? "Looking at the photo…" : "Suggest type and severity"}
            </button>
          </>
        )}
        {guess && isDifferent ? (
          <button
            type="button"
            className="af-button-secondary bg-surface/90"
            onClick={() => onUse(guess)}
          >
            Use this guess instead
          </button>
        ) : null}
      </div>
    </>
  );
}

/** What the model thinks it sees, revealed over the photo. */
function Guess({
  guess,
  isDifferent,
}: {
  readonly guess: PhotoSuggestion;
  readonly isDifferent: boolean;
}) {
  return (
    <div className="af-spring-in flex items-start gap-4 rounded-card border border-dashed border-modeled bg-surface/95 p-4 text-left">
      <IconTile
        drawing={BARRIER_DRAWINGS[guess.type]}
        tone="text-modeled"
        className="af-spring-in size-14 [--i:4]"
      />
      <div className="min-w-0 flex-1">
        <Badge label="Modeled guess" tone="modeled" />
        <p className="af-h3 mt-1.5">{BARRIER_TYPE_LABELS[guess.type]}</p>
        <span
          aria-hidden="true"
          className="mt-2 block h-1.5 overflow-hidden rounded-full bg-ink/12"
        >
          <span
            className="af-fill block h-full rounded-full bg-modeled"
            style={{ width: `${guess.confidence * PERCENT}%`, animationDelay: "0.35s" }}
          />
        </span>
        <p className="mt-2 text-small text-muted">
          {Math.round(guess.confidence * PERCENT)}% match, severity {guess.severity} of{" "}
          {MAX_SEVERITY}.{" "}
          {isDifferent
            ? "Your own choices were kept."
            : "Filled in for you. Change anything that is wrong."}
        </p>
      </div>
    </div>
  );
}
