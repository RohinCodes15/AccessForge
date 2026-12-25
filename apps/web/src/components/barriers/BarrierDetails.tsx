"use client";

import { X } from "lucide-react";
import { AnimatePresence, m, useIsPresent } from "motion/react";
import { useState, type ReactNode } from "react";
import {
  MOTION_DURATION_S,
  MOTION_EASE_ENTER,
  MOTION_EXIT_TRANSITION,
} from "@/components/motion/motion-tokens";
import { Badge } from "@/components/ui/Badge";
import { BellButton } from "@/components/ui/BellButton";
import { IconTile } from "@/components/ui/Icon";
import { Lifecycle } from "@/components/ui/Lifecycle";
import { SeverityMeter } from "@/components/ui/SeverityMeter";
import { SheetHandle } from "@/components/ui/SheetHandle";
import { BARRIER_TYPE_LABELS, verificationDisplay, type Barrier } from "@/lib/barriers";
import { BARRIER_DRAWINGS } from "@/lib/drawings";
import { isWatched, setWatched } from "@/lib/watched-barriers";
import { CurbCutaway } from "./CurbCutaway";
import { EvidenceProvenanceList } from "./EvidenceProvenanceList";
import { SourceBadge } from "./SourceBadge";

const KIND_LABELS = {
  report: "Submitted report, not an official inspection",
  imported: "Imported label, not an official inspection",
  sample: "Fictional sample",
} as const;
const HEADING_ID = "barrier-details-heading";
/** What takes the focus when a control elsewhere opens the details. */
export const BARRIER_FACTS_ID = "barrier-facts";
const SLIDE_PX = 24;

/**
 * Everything known about the selected barrier: beside the map on wide screens, a sheet that can
 * be pulled down on small ones (`.af-details` in styles/stage.css).
 */
export function BarrierDetails({
  barrier,
  onClose,
  children,
}: {
  readonly barrier: Barrier | null;
  readonly onClose: () => void;
  /** Extra controls for the selected barrier, such as reviewer decisions. */
  readonly children?: ReactNode;
}) {
  return (
    <section
      aria-labelledby={HEADING_ID}
      aria-live="polite"
      // Stays in the page while empty, so screen readers announce the first selection too.
      className={barrier ? "af-details af-sheet af-panel-in" : "sr-only"}
    >
      {barrier ? (
        <SheetHandle sheetSelector=".af-details" onDismiss={onClose} className="xl:hidden" />
      ) : null}
      <div className="flex items-start gap-3.5 px-5 pb-4">
        {barrier ? <IconTile drawing={BARRIER_DRAWINGS[barrier.type]} tone="text-blocked" /> : null}
        <div className="min-w-0 flex-1">
          <p className="af-h3">
            <span className="sr-only">{barrier ? "Selected barrier: " : "Details"}</span>
            {barrier ? BARRIER_TYPE_LABELS[barrier.type] : ""}
          </p>
          <h2 id={HEADING_ID} className="text-small break-words text-muted">
            {barrier ? barrier.name : "Barrier details"}
          </h2>
        </div>
        {barrier ? (
          <button type="button" onClick={onClose} className="af-icon-button size-11 shrink-0">
            <X aria-hidden="true" className="size-5" />
            <span className="sr-only">Close barrier details</span>
          </button>
        ) : null}
      </div>
      {/* Takes focus so keyboard users can scroll it. */}
      <div
        id={BARRIER_FACTS_ID}
        role="group"
        aria-label="Barrier facts"
        tabIndex={barrier ? 0 : undefined}
        className="af-more relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-5 pb-6 -outline-offset-4"
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <PresenceBody key={barrier?.id ?? "none"}>
            {barrier ? (
              <>
                <BarrierFacts barrier={barrier} />
                {children}
              </>
            ) : (
              <p>Select a barrier on the map or in the list to see its details.</p>
            )}
          </PresenceBody>
        </AnimatePresence>
      </div>
    </section>
  );
}

// The outgoing barrier fades out briefly; hide it from assistive tech and input meanwhile.
function PresenceBody({ children }: { readonly children: ReactNode }) {
  const isPresent = useIsPresent();
  return (
    <m.div
      aria-hidden={!isPresent || undefined}
      inert={!isPresent}
      initial={{ opacity: 0, x: SLIDE_PX }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, transition: MOTION_EXIT_TRANSITION }}
      transition={{ duration: MOTION_DURATION_S.interactive, ease: MOTION_EASE_ENTER }}
    >
      {children}
    </m.div>
  );
}

const WATCH_NOTE_ID = "watch-barrier-note";

// Remounts per barrier (PresenceBody is keyed by id), so the saved state is read fresh. Details
// only render after a client-side selection, so reading storage here never runs on the server.
function WatchToggle({ barrierId }: { readonly barrierId: string }) {
  const [watching, setWatching] = useState(() => isWatched(barrierId));
  const [saveFailed, setSaveFailed] = useState(false);
  function change(next: boolean) {
    const saved = setWatched(barrierId, next);
    setSaveFailed(!saved);
    if (saved) setWatching(next);
  }
  return (
    <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
      <BellButton
        pressed={watching}
        onPressedChange={change}
        label="Watch this barrier"
        offText="Watch"
        onText="Watching"
        describedBy={WATCH_NOTE_ID}
      />
      <p id={WATCH_NOTE_ID} className="min-w-40 flex-1 text-caption text-muted">
        Saved in this browser only. No alerts are sent.
      </p>
      <p role="status" className="basis-full text-small text-warning">
        {saveFailed ? "This browser blocked saving. Allow site storage to watch barriers." : ""}
      </p>
    </div>
  );
}

function Fact({
  term,
  isWide = false,
  children,
}: {
  readonly term: string;
  readonly isWide?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <div className={isWide ? "col-span-2" : undefined}>
      <dt className="text-caption text-muted">{term}</dt>
      <dd className="mt-0.5 font-semibold break-words text-ink">{children}</dd>
    </div>
  );
}

function BarrierFacts({ barrier }: { readonly barrier: Barrier }) {
  const state = verificationDisplay(barrier.state);
  return (
    <>
      <CurbCutaway barrier={barrier} />
      <p className="flex flex-wrap gap-2">
        <Badge label={state.label} symbol={state.symbol} tone={state.tone} />
        <Badge label={KIND_LABELS[barrier.dataKind ?? "sample"]} />
      </p>
      <p className="mt-3 text-small text-muted">{state.explanation}</p>
      <div className="mt-4">
        <Lifecycle current={barrier.state} />
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4 rounded-card bg-canvas/70 p-4">
        <Fact term="Severity">
          <SeverityMeter severity={barrier.severity} />
        </Fact>
        <Fact term="Reported">{barrier.reportedOn}</Fact>
        <Fact term="Source" isWide>
          <SourceBadge source={barrier.source} />
        </Fact>
        <Fact term="Location" isWide>
          {barrier.locationDescription}
        </Fact>
      </dl>
      <p className="mt-5 break-words whitespace-pre-wrap text-ink">{barrier.description}</p>
      <WatchToggle barrierId={barrier.id} />
      {barrier.dataKind ? <EvidenceProvenanceList evidence={barrier.evidence ?? []} /> : null}
    </>
  );
}
