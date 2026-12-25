"use client";

import { RotateCcw, RotateCw, Undo2 } from "lucide-react";
import { m } from "motion/react";
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { MOTION_EASE_ENTER } from "@/components/motion/motion-tokens";
import { usePrefersReducedMotion } from "@/components/motion/use-prefers-reduced-motion";
import { Badge } from "@/components/ui/Badge";
import {
  BARRIER_TYPE_LABELS,
  verificationDisplay,
  type Barrier,
  type BarrierType,
} from "@/lib/barriers";
import { SourceBadge } from "./SourceBadge";
import {
  applyDragDelta,
  CURB_CUTAWAY_ENTRANCE_MS,
  CURB_CUTAWAY_ENTRANCE_S,
  CUTAWAY_CAPTIONS,
  DEFAULT_CUTAWAY_ANGLES,
  formatCutawayTransform,
  isDefaultAngles,
  PITCH_STEP_DEG,
  ROTATE_STEP_DEG,
  rotateCutaway,
  type CutawayAngles,
} from "./curb-cutaway";

type DragOrigin = {
  readonly pointerId: number;
  readonly clientX: number;
  readonly clientY: number;
  readonly angles: CutawayAngles;
};

/**
 * Interactive illustrative 3D curb cutaway shown when a barrier is selected.
 * Opens with a 300 ms rise and fade (instant under reduced motion), with type,
 * source, and verification status beside it plus rotate, drag, touch, keyboard, and reset.
 */
export function CurbCutaway({ barrier }: { readonly barrier: Barrier }) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [angles, setAngles] = useState<CutawayAngles>(DEFAULT_CUTAWAY_ANGLES);
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<DragOrigin | null>(null);

  const state = verificationDisplay(barrier.state);
  const statusLabel = barrier.state === "unverified" ? "Unverified" : state.label;
  const entranceMs = prefersReducedMotion ? 0 : CURB_CUTAWAY_ENTRANCE_MS;

  function rotateBy(deltaYaw: number, deltaPitch = 0) {
    setAngles((prev) => rotateCutaway(prev, deltaYaw, deltaPitch));
  }

  function resetView() {
    setAngles(DEFAULT_CUTAWAY_ANGLES);
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    dragRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      angles,
    };
    setIsDragging(true);
    if (typeof event.currentTarget.setPointerCapture === "function") {
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Synthetic pointer events in tests may not have an active pointer id.
      }
    }
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const origin = dragRef.current;
    if (!origin || origin.pointerId !== event.pointerId) return;
    setAngles(
      applyDragDelta(origin.angles, event.clientX - origin.clientX, event.clientY - origin.clientY),
    );
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    const origin = dragRef.current;
    if (!origin || origin.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setIsDragging(false);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      rotateBy(-ROTATE_STEP_DEG);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      rotateBy(ROTATE_STEP_DEG);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      rotateBy(0, PITCH_STEP_DEG);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      rotateBy(0, -PITCH_STEP_DEG);
    } else if (event.key === "r" || event.key === "R" || event.key === "Home" || event.key === "0") {
      event.preventDefault();
      resetView();
    }
  }

  return (
    <m.section
      aria-label="Illustrative curb cutaway"
      data-testid="curb-cutaway"
      data-entrance-ms={String(entranceMs)}
      initial={prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: prefersReducedMotion ? 0 : CURB_CUTAWAY_ENTRANCE_S,
        ease: MOTION_EASE_ENTER,
      }}
      className="mb-5 rounded-card border border-line bg-canvas/80 p-3.5"
    >
      <div className="grid grid-cols-1 items-center gap-3.5 sm:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-2">
          <div
            role="group"
            tabIndex={0}
            aria-roledescription="3D rotatable cutaway"
            aria-label={`Illustrative 3D curb cutaway for ${BARRIER_TYPE_LABELS[barrier.type]}. Drag or use arrow keys to rotate, R to reset.`}
            data-testid="curb-cutaway-stage"
            data-yaw={String(angles.yaw)}
            data-pitch={String(angles.pitch)}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onKeyDown={handleKeyDown}
            style={{ perspective: "460px" }}
            className="relative flex h-40 w-full touch-none items-center justify-center overflow-hidden rounded-lg border border-line/80 bg-gradient-to-b from-raised to-canvas select-none cursor-grab active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lamp"
          >
            <div
              data-testid="curb-cutaway-scene"
              style={{
                transformStyle: "preserve-3d",
                transform: formatCutawayTransform(angles),
                transition:
                  prefersReducedMotion || isDragging ? "none" : "transform 180ms ease-out",
              }}
              className="relative size-28"
            >
              <CutawayGeometry type={barrier.type} />
            </div>
            <span className="pointer-events-none absolute top-2 left-2 rounded-full bg-canvas/90 px-2 py-0.5 text-[0.6875rem] font-semibold text-muted ring-1 ring-line/80">
              Illustrative
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="toolbar" aria-label="Cutaway controls">
            <button
              type="button"
              onClick={() => rotateBy(-ROTATE_STEP_DEG)}
              className="af-chip min-h-9 px-2.5 text-caption"
              aria-label="Rotate cutaway left"
            >
              <RotateCcw aria-hidden="true" className="size-3.5" />
              Left
            </button>
            <button
              type="button"
              onClick={() => rotateBy(ROTATE_STEP_DEG)}
              className="af-chip min-h-9 px-2.5 text-caption"
              aria-label="Rotate cutaway right"
            >
              <RotateCw aria-hidden="true" className="size-3.5" />
              Right
            </button>
            <button
              type="button"
              onClick={resetView}
              disabled={isDefaultAngles(angles)}
              className="af-chip min-h-9 px-2.5 text-caption disabled:opacity-50"
              aria-label="Reset cutaway view"
            >
              <Undo2 aria-hidden="true" className="size-3.5" />
              Reset
            </button>
          </div>
        </div>

        <div className="min-w-0 space-y-2.5" data-testid="curb-cutaway-meta">
          <div>
            <p className="text-[0.6875rem] font-semibold tracking-wide text-muted uppercase">
              Barrier type
            </p>
            <p className="mt-0.5 text-small font-bold text-ink">
              {BARRIER_TYPE_LABELS[barrier.type]}
            </p>
          </div>
          <div>
            <p className="text-[0.6875rem] font-semibold tracking-wide text-muted uppercase">
              Source
            </p>
            <div className="mt-0.5">
              <SourceBadge source={barrier.source} className="text-caption" />
            </div>
          </div>
          <div>
            <p className="text-[0.6875rem] font-semibold tracking-wide text-muted uppercase">
              Status
            </p>
            <div className="mt-1">
              <Badge label={statusLabel} symbol={state.symbol} tone={state.tone} />
            </div>
          </div>
          <p className="text-[0.75rem] leading-snug text-muted">
            {CUTAWAY_CAPTIONS[barrier.type]} Not a site photo or inspection.
          </p>
        </div>
      </div>
    </m.section>
  );
}

/** Pure CSS 3D block faces for the curb, street bed, cutaway cross-section, and barrier feature. */
function CutawayGeometry({ type }: { readonly type: BarrierType }) {
  return (
    <div aria-hidden="true" className="relative size-full" style={{ transformStyle: "preserve-3d" }}>
      {/* Asphalt street bed */}
      <div
        className="absolute inset-x-0 bottom-2 h-14 rounded-sm border border-slate-600/60 bg-slate-700/85"
        style={{ transform: "rotateX(90deg) translateZ(-26px)" }}
      />
      {/* Sidewalk concrete slab (top surface) */}
      <div
        className="absolute inset-x-1 top-3 h-14 rounded-sm border border-slate-300/80 bg-slate-200/95"
        style={{
          transform:
            type === "steep_slope"
              ? "rotateX(74deg) translateZ(16px)"
              : "rotateX(90deg) translateZ(18px)",
        }}
      />
      {/* Front curb face */}
      <div
        className="absolute inset-x-1 top-11 h-7 border border-slate-400/80 bg-slate-300"
        style={{ transform: "translateZ(26px)" }}
      />
      {/* Cutaway cross-section side (concrete + gravel sub-base) */}
      <div
        className="absolute top-11 right-1 h-7 w-14 border border-amber-900/40 bg-gradient-to-b from-slate-300 via-stone-400 to-amber-900/70"
        style={{ transform: "rotateY(90deg) translateZ(48px)" }}
      />
      {/* Barrier-specific 3D highlight */}
      {type === "missing_curb_ramp" ? (
        <div
          className="absolute inset-x-2 top-10 h-2 rounded-xs bg-red-600/90 shadow-sm"
          style={{ transform: "translateZ(28px)" }}
        />
      ) : null}
      {type === "surface_problem" ? (
        <div
          className="absolute top-8 left-6 h-3 w-14 rounded-xs border border-amber-800/70 bg-amber-500/90"
          style={{ transform: "rotateZ(-8deg) translateZ(14px)" }}
        />
      ) : null}
      {type === "obstruction" ? (
        <div
          className="absolute top-3 left-11 h-12 w-5 rounded-xs border border-red-900/60 bg-red-600/90"
          style={{ transform: "translateZ(10px)" }}
        />
      ) : null}
      {type === "no_sidewalk" ? (
        <div
          className="absolute top-9 right-2 h-5 w-10 rounded-xs border border-amber-900/50 bg-amber-700/75"
          style={{ transform: "rotateX(90deg) translateZ(17px)" }}
        />
      ) : null}
      {type === "steep_slope" ? (
        <div
          className="absolute top-6 left-4 h-2 w-20 rounded-xs bg-amber-500/90"
          style={{ transform: "rotateZ(-16deg) translateZ(20px)" }}
        />
      ) : null}
    </div>
  );
}
