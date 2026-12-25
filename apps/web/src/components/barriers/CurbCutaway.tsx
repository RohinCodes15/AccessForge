"use client";

import { RotateCcw, RotateCw, Undo2 } from "lucide-react";
import { m } from "motion/react";
import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { MOTION_EASE_ENTER } from "@/components/motion/motion-tokens";
import { usePrefersReducedMotion } from "@/components/motion/use-prefers-reduced-motion";
import type { CurbScene } from "@/components/scene/curb-scene";
import { useScene } from "@/components/scene/use-scene";
import { Badge } from "@/components/ui/Badge";
import { BARRIER_TYPE_LABELS, verificationDisplay, type Barrier } from "@/lib/barriers";
import { SourceBadge } from "./SourceBadge";
import {
  applyDragDelta,
  CURB_CUTAWAY_ENTRANCE_MS,
  CURB_CUTAWAY_ENTRANCE_S,
  CUTAWAY_CAPTIONS,
  DEFAULT_CUTAWAY_ANGLES,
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
 * An illustrative block of street with the selected barrier on it, beside its type, source and
 * verification status. It opens with a 300 ms rise and fade (at once under reduced motion). Where
 * the browser can draw it in 3D, it turns by button, drag, touch and keyboard; elsewhere it is a
 * still picture, without controls that would do nothing.
 */
export function CurbCutaway({ barrier }: { readonly barrier: Barrier }) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [angles, setAngles] = useState<CutawayAngles>(DEFAULT_CUTAWAY_ANGLES);
  const dragRef = useRef<DragOrigin | null>(null);
  const {
    boxRef,
    canvasRef,
    canvasKey,
    sceneRef,
    state: drawing,
  } = useScene<CurbScene>({
    build: async (canvas, { isStill }) => {
      const { createCurbScene } = await import("@/components/scene/curb-scene");
      return createCurbScene(canvas, { look: barrier.type, isStill });
    },
    onReady: (scene) => scene.turn(angles.yaw, angles.pitch, true),
  });
  const isLive = drawing !== "drawing";
  // The controls stay while a scene that was scrolled away is built again, so Tab still finds them.
  const [canTurn, setCanTurn] = useState(false);
  if (isLive && !canTurn) setCanTurn(true);

  const state = verificationDisplay(barrier.state);
  const statusLabel = barrier.state === "unverified" ? "Unverified" : state.label;
  const typeLabel = BARRIER_TYPE_LABELS[barrier.type];
  const entranceMs = prefersReducedMotion ? 0 : CURB_CUTAWAY_ENTRANCE_MS;

  function show(next: CutawayAngles, atOnce = false) {
    setAngles(next);
    sceneRef.current?.turn(next.yaw, next.pitch, atOnce);
  }

  function rotateBy(deltaYaw: number, deltaPitch = 0) {
    show(rotateCutaway(angles, deltaYaw, deltaPitch));
  }

  function resetView() {
    show(DEFAULT_CUTAWAY_ANGLES);
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    dragRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      angles,
    };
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
    show(
      applyDragDelta(origin.angles, event.clientX - origin.clientX, event.clientY - origin.clientY),
      true,
    );
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    const origin = dragRef.current;
    if (!origin || origin.pointerId !== event.pointerId) return;
    dragRef.current = null;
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
    } else if (
      event.key === "r" ||
      event.key === "R" ||
      event.key === "Home" ||
      event.key === "0"
    ) {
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
      className="@container mb-5 rounded-card border border-line bg-canvas/80 p-3.5"
    >
      <div className="grid items-center gap-3.5 @md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="relative h-56 overflow-hidden rounded-control border border-line/80 bg-linear-to-b from-raised to-canvas">
          <div
            ref={boxRef}
            data-testid="curb-cutaway-stage"
            {...(canTurn
              ? {
                  role: "group",
                  tabIndex: 0,
                  "aria-roledescription": "3D rotatable cutaway",
                  "aria-label": `Illustrative 3D curb cutaway for ${typeLabel}. Drag or use arrow keys to rotate, R to reset.`,
                  "data-yaw": angles.yaw,
                  "data-pitch": angles.pitch,
                  onPointerDown: handlePointerDown,
                  onPointerMove: handlePointerMove,
                  onPointerUp: endDrag,
                  onPointerCancel: endDrag,
                  onKeyDown: handleKeyDown,
                }
              : {})}
            className={`absolute inset-0 rounded-control -outline-offset-4 ${
              // Sideways turns the block; up and down still scrolls the panel under a finger.
              canTurn ? "cursor-grab touch-pan-y select-none active:cursor-grabbing" : ""
            }`}
          >
            {/* Stands in until the live block is there, and for good where 3D is not available. */}
            {/* eslint-disable-next-line @next/next/no-img-element -- small and already sized */}
            <img
              src={`/pictures/curb-${barrier.type}.webp`}
              alt={canTurn ? "" : `Illustrative curb cutaway for ${typeLabel}`}
              width={640}
              height={480}
              draggable={false}
              className={`absolute inset-0 size-full object-contain ${isLive ? "invisible" : ""}`}
            />
            <canvas
              key={canvasKey}
              ref={canvasRef}
              aria-hidden="true"
              data-street={drawing}
              className={`absolute inset-0 size-full ${isLive ? "" : "invisible"}`}
            />
          </div>
          <span className="pointer-events-none absolute top-2 left-2 rounded-full bg-canvas/90 px-2 py-0.5 text-caption font-semibold text-muted ring-1 ring-line/80">
            Illustrative
          </span>
          {canTurn ? (
            <div
              className="absolute right-2 bottom-2 flex gap-1.5"
              role="group"
              aria-label="Cutaway controls"
            >
              <TurnButton label="Rotate cutaway left" onClick={() => rotateBy(-ROTATE_STEP_DEG)}>
                <RotateCcw aria-hidden="true" className="size-4" />
              </TurnButton>
              <TurnButton label="Rotate cutaway right" onClick={() => rotateBy(ROTATE_STEP_DEG)}>
                <RotateCw aria-hidden="true" className="size-4" />
              </TurnButton>
              <TurnButton
                label="Reset cutaway view"
                onClick={resetView}
                isDisabled={isDefaultAngles(angles)}
              >
                <Undo2 aria-hidden="true" className="size-4" />
              </TurnButton>
            </div>
          ) : null}
        </div>

        <div className="min-w-0 space-y-2.5" data-testid="curb-cutaway-meta">
          <div>
            <p className="text-caption text-muted">Barrier type</p>
            <p className="mt-0.5 text-small font-bold text-ink">{typeLabel}</p>
          </div>
          <div>
            <p className="text-caption text-muted">Source</p>
            <div className="mt-0.5">
              <SourceBadge source={barrier.source} className="text-caption" />
            </div>
          </div>
          <div>
            <p className="text-caption text-muted">Status</p>
            <div className="mt-1">
              <Badge label={statusLabel} symbol={state.symbol} tone={state.tone} />
            </div>
          </div>
          <p className="text-caption text-muted">
            {CUTAWAY_CAPTIONS[barrier.type]} Not a site photo or inspection.
          </p>
        </div>
      </div>
    </m.section>
  );
}

function TurnButton({
  label,
  onClick,
  isDisabled = false,
  children,
}: {
  readonly label: string;
  readonly onClick: () => void;
  readonly isDisabled?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      // Not `disabled`: pressing Reset with the keyboard must not throw the focus away.
      aria-disabled={isDisabled}
      className="af-icon-button size-10 bg-surface/90 aria-disabled:opacity-50"
    >
      {children}
    </button>
  );
}
