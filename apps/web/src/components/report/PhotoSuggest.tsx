"use client";

import { Check, RotateCw } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { IconTile } from "@/components/ui/Icon";
import { BARRIER_TYPE_LABELS, MAX_SEVERITY } from "@/lib/barriers";
import { BARRIER_DRAWINGS } from "@/lib/drawings";
import type { PhotoSuggestion } from "@/lib/photo-model";

const PERCENT = 100;
const MESSAGES = {
  working: "Looking at the photo… You can fill in the form meanwhile.",
  failed: "The image model could not run on this device. Choose the type and severity yourself.",
  unsure: "No clear suggestion from this photo. Choose the type and severity yourself.",
} as const;

type Props = {
  readonly photo: Blob;
  readonly suggestion: PhotoSuggestion | null;
  /** The form holds exactly what the model suggested. */
  readonly isConfirmed: boolean;
  readonly onSuggestion: (suggestion: PhotoSuggestion | null) => void;
  readonly onConfirm: (suggestion: PhotoSuggestion) => void;
};

/**
 * Labels the photo on this device as soon as it is added. The form stays empty until the reporter
 * confirms the labels or chooses others, so a wrong guess is never sent unseen.
 */
export function PhotoSuggest({ photo, suggestion, isConfirmed, onSuggestion, onConfirm }: Props) {
  const [status, setStatus] = useState<"working" | "done" | "unsure" | "failed">("working");
  const [attempt, setAttempt] = useState(0);
  const receive = useEffectEvent(onSuggestion);
  useEffect(() => {
    // Removing or replacing the photo ends this; a late answer is then for the wrong photo.
    let isCurrent = true;
    async function label() {
      try {
        const { suggestFromPhoto } = await import("@/lib/photo-model");
        const result = await suggestFromPhoto(photo);
        if (!isCurrent) return;
        receive(result);
        setStatus(result ? "done" : "unsure");
      } catch (error) {
        console.error("Photo suggestion failed", error);
        if (isCurrent) setStatus("failed");
      }
    }
    void label();
    return () => {
      isCurrent = false;
    };
  }, [photo, attempt]);
  const isWorking = status === "working";
  const guess = status === "done" ? suggestion : null;
  const isOff = guess ? isConfirmed : isWorking;
  function act() {
    if (isOff) return;
    if (guess) {
      onConfirm(guess);
      return;
    }
    setStatus("working");
    setAttempt((count) => count + 1);
  }
  const Mark = guess ? Check : RotateCw;
  return (
    <>
      {isWorking ? <span aria-hidden="true" className="af-scan absolute inset-0" /> : null}
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 bg-linear-to-t from-abyss from-35% to-transparent p-6 pt-20 pb-17">
        <div role="status" className="w-full max-w-md">
          {guess ? (
            <Guess guess={guess} isConfirmed={isConfirmed} />
          ) : status === "done" ? null : (
            <p className="af-pop rounded-card bg-surface/95 p-4 text-center text-small text-ink">
              {MESSAGES[status]}
            </p>
          )}
        </div>
        {/* One button throughout, so keyboard focus stays on it while its job changes. */}
        {guess || status === "failed" || attempt > 0 ? (
          <button
            type="button"
            className={isOff ? "af-button-secondary bg-surface/90" : "af-button-primary"}
            aria-describedby="photo-suggest-help"
            aria-disabled={isOff}
            onClick={act}
          >
            <Mark aria-hidden="true" className="size-5" />
            {guess
              ? isConfirmed
                ? "Type and severity confirmed"
                : "Confirm type and severity"
              : "Try again"}
          </button>
        ) : null}
      </div>
    </>
  );
}

/** What the model thinks it sees, revealed over the photo. */
function Guess({
  guess,
  isConfirmed,
}: {
  readonly guess: PhotoSuggestion;
  readonly isConfirmed: boolean;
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
          {MAX_SEVERITY}. {isConfirmed ? "You confirmed this." : "Often wrong, so check the photo."}
        </p>
      </div>
    </div>
  );
}
