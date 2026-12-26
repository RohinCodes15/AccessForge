"use client";

import Link from "next/link";
import { m, useInView, useMotionValueEvent, useTransform, type MotionValue } from "motion/react";
import { useEffect, useReducer, useRef, type PointerEvent } from "react";
import { useScrolledPart } from "@/components/motion/use-scrolled-part";
import { placeInPicture } from "@/components/scene/SceneControls";
import type { StepScene } from "@/components/scene/step-scene";
import { useScene } from "@/components/scene/use-scene";
import { useMediaQuery } from "@/lib/use-media-query";
import { clamp } from "./block-story";
import { play, START, type Act, type Story } from "./how-it-works";
import { Lamp, PlanPicture, ReportPicture, VerifyPicture } from "./step-scenes";
import { NextStep } from "./NextStep";
import { PlanPanel, ReportPanel, VerifyPanel } from "./StepPanels";

const STEPS = [
  {
    title: "Report",
    href: "/report",
    action: "Report a barrier",
    text: "Photograph a missing curb ramp, a broken surface or a blocked sidewalk and drop it on the map. No account, no name.",
    Panel: ReportPanel,
    Picture: ReportPicture,
    isDone: ({ isPinned }: Story) => isPinned,
  },
  {
    title: "Verify",
    href: "/verify",
    action: "See the verification queue",
    text: "Signed-in reviewers confirm or reject each report and say why. Every decision is kept in an audit log.",
    Panel: VerifyPanel,
    Picture: VerifyPicture,
    isDone: ({ log }: Story) => log.length > 0,
  },
  {
    title: "Plan",
    href: "/planner",
    action: "Open the repair planner",
    text: "Set a budget. The engine looks for the group of repairs that opens the most accessible routes together, and explains each choice.",
    Panel: PlanPanel,
    Picture: PlanPicture,
    isDone: () => false,
  },
] as const;

/** A window tall enough to hold a whole step. The `pinned` variant in globals.css says the same. */
const HOLDS_A_STEP = "screen and (min-height: 33rem)";
/** One scroll plays all the steps. Each gets the time to be read and to finish: see the glide. */
const PLAYS_S = STEPS.length * 4.5;
/** Where a press on a step lands: at its start, before anything happens by itself. */
const STARTS_AT = 0.1;

const buildSteps =
  (onAct: (act: Act) => void) =>
  async (
    canvas: HTMLCanvasElement,
    {
      box,
      isStill,
      onSettled,
    }: { readonly box: HTMLElement; readonly isStill: boolean; readonly onSettled: () => void },
  ): Promise<StepScene> => {
    const { createStepScene } = await import("@/components/scene/step-scene");
    const panels = [...box.parentElement!.querySelectorAll("[data-panel]")];
    return createStepScene(canvas, { panels, isStill, onSettled, onAct });
  };

/**
 * The page stops here, and one report goes all the way: the reader takes the photo, stamps the
 * report and pays for the repairs. Scrolling walks on from lamp to lamp, and does each thing for
 * those who only read. On a window too short to hold a step, each stands under its own picture.
 */
export function HowItWorks() {
  const trackRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const isPinned = useMediaQuery(HOLDS_A_STEP);
  const { part, goTo, progress } = useScrolledPart(trackRef, STEPS.length);
  const [story, act] = useReducer(play, START);
  // It is here once it reaches the middle of the window, from above or from below.
  const isHere = useInView(stageRef, { once: true, margin: "-50% 0px -50% 0px" });
  useMotionValueEvent(progress, "change", (value) =>
    act({ kind: "scroll", steps: value * STEPS.length }),
  );
  /** Brings a step on, and whoever hears the page or goes through it by keyboard with it. */
  const focusStep = (index: number) =>
    stageRef.current?.querySelectorAll("h3")[index]?.focus({ preventScroll: true });
  return (
    <section aria-labelledby="steps-heading" className="pt-10 pinned:lg:pt-0">
      <div
        ref={trackRef}
        data-paced={isPinned ? PLAYS_S : undefined}
        // On a window a little too short for a whole step, the heading makes room for the rest. On a
        // wide one the picture starts beside the words.
        className="[--bar:clamp(5.25rem,12svh,6rem)] [--picture:max(26.5rem,36%,50%-14rem)] [--short:min(0px,100svh-37.5rem)] pinned:h-[340svh] pinned:lg:grid"
      >
        <div className="af-page pointer-events-none relative z-20 pinned:lg:sticky pinned:lg:top-(--short) pinned:lg:self-start pinned:lg:pt-(--bar) pinned:lg:[grid-area:1/1]">
          <h2 id="steps-heading" className="af-display text-h2">
            From a reported barrier to a funded repair
          </h2>
          <p className="mt-2 text-small text-muted pinned:lg:absolute pinned:lg:top-[calc(var(--bar)+7rem)] pinned:lg:right-8 pinned:lg:mt-0 pinned:lg:text-right">
            A made-up example with typical prices.{" "}
            <span className="pinned:lg:block">Nothing you do here is sent.</span>
          </p>
        </div>
        <div
          ref={stageRef}
          className="mt-6 flex flex-col pinned:sticky pinned:top-0 pinned:-mt-15 pinned:h-svh pinned:pt-20 pinned:lg:top-(--short) pinned:lg:mt-0 pinned:lg:h-[max(100svh,37.5rem)] pinned:lg:self-start pinned:lg:pt-[calc(var(--bar)+4rem)] pinned:lg:[grid-area:1/1]"
        >
          <ol
            aria-label="Steps"
            className="af-page relative z-10 hidden w-full grid-cols-3 gap-3 pinned:grid sm:gap-6"
          >
            {STEPS.map(({ title }, index) => (
              <li key={title}>
                <button
                  type="button"
                  aria-current={index === part ? "step" : undefined}
                  onClick={() => goTo(index, STARTS_AT)}
                  className="group block min-h-11 w-full text-left"
                >
                  <StepBar index={index} progress={progress} />
                  <span className="mt-2 block font-display text-body font-bold text-muted transition-colors group-hover:text-ink group-aria-[current]:text-lamp-hot">
                    {index + 1} {title}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <div className="group/stage relative min-h-0 flex-1">
            <StepStage part={part} story={story} act={act} isHere={isHere} />
            <ol className="grid gap-12 md:grid-cols-3">
              {STEPS.map((step, index) => (
                <Step
                  key={step.title}
                  {...step}
                  number={index + 1}
                  story={story}
                  act={act}
                  isOnStage={index === part && isHere}
                  next={STEPS[index + 1]?.title}
                  onNext={() => focusStep(index + 1)}
                  // Off stage a step can still be reached, and that brings it on.
                  onFocus={() => {
                    if (isPinned && index !== part) goTo(index, STARTS_AT);
                  }}
                />
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}

/** How far the page has gone through one step. */
function StepBar({
  index,
  progress,
}: {
  readonly index: number;
  readonly progress: MotionValue<number>;
}) {
  const scaleX = useTransform(progress, (value) => clamp(value * STEPS.length - index));
  return (
    <span className="block h-1.5 overflow-hidden rounded-full bg-raised">
      <m.span style={{ scaleX }} className="block h-full origin-left rounded-full bg-lamp" />
    </span>
  );
}

function Step({
  number,
  title,
  href,
  action,
  text,
  Panel,
  Picture,
  isDone,
  story,
  act,
  isOnStage,
  next,
  onNext,
  onFocus,
}: (typeof STEPS)[number] & {
  readonly number: number;
  readonly story: Story;
  readonly act: (act: Act) => void;
  readonly isOnStage: boolean;
  readonly next?: string;
  readonly onNext: () => void;
  readonly onFocus: () => void;
}) {
  return (
    <li
      onFocus={onFocus}
      className={`flex flex-col transition-opacity pinned:pointer-events-none pinned:absolute pinned:inset-0 ${isOnStage ? "delay-150 duration-300" : "duration-150 pinned:opacity-0"}`}
    >
      <div
        aria-hidden="true"
        className={`h-72 pinned:h-auto pinned:min-h-0 pinned:flex-1 pinned:pb-6 pinned:lg:absolute pinned:lg:inset-y-8 pinned:lg:right-0 pinned:lg:left-(--picture) pinned:group-has-[canvas:not([data-flat])]/stage:invisible ${isOnStage ? "" : "pinned:af-wait"}`}
      >
        <Lamp number={number}>
          <Picture story={story} />
        </Lamp>
      </div>
      {/* On a phone the words lie over the foot of the 3D picture, which fades out behind them. */}
      <div
        data-panel=""
        className="af-page relative pt-3 pb-3 pinned:bg-canvas pinned:before:absolute pinned:before:inset-x-0 pinned:before:bottom-full pinned:before:h-8 pinned:before:bg-linear-to-t pinned:before:from-canvas pinned:lg:mt-[clamp(0rem,30svh-14rem,8rem)] pinned:lg:bg-transparent pinned:lg:before:hidden"
      >
        <div
          className={`flex flex-col gap-3 lg:gap-4 pinned:lg:w-[max(36%,26rem)] ${isOnStage ? "pointer-events-auto" : ""}`}
        >
          <h3
            tabIndex={-1}
            className="af-display text-[length:min(var(--text-hero),11svh)] leading-none pinned:max-lg:sr-only pinned:[@media(height<45rem)]:sr-only"
          >
            <span className={isOnStage ? "pinned:af-word" : ""}>{title}</span>
          </h3>
          <p className="max-w-md text-muted max-lg:leading-snug pinned:[@media(width>=64rem)_and_(height>=45rem)]:text-lead">
            {text}
          </p>
          <Panel story={story} act={act} />
          <div
            className={`flex min-h-12 items-center gap-4 lg:gap-6 ${next ? "pinned:lg:min-h-14" : ""}`}
          >
            {next && isDone(story) ? (
              <NextStep title={next} turn={story.photos + story.log.length} onPress={onNext} />
            ) : null}
            <Link href={href} className="af-link inline-flex min-h-11 items-center leading-tight">
              {action}
            </Link>
          </div>
        </div>
      </div>
    </li>
  );
}

/** The same in 3D: one street with all three lamps. The drawings stand in where 3D is not available. */
function StepStage({
  part,
  story,
  act,
  isHere,
}: {
  readonly part: number;
  readonly story: Story;
  readonly act: (act: Act) => void;
  readonly isHere: boolean;
}) {
  const { boxRef, canvasRef, canvasKey, sceneRef, state, isFlat } = useScene({
    build: buildSteps(act),
    onReady: (scene) => {
      scene.show(story);
      if (isHere) scene.goTo(part);
    },
  });
  useEffect(() => sceneRef.current?.show(story), [sceneRef, story]);
  useEffect(() => {
    if (isHere) sceneRef.current?.goTo(part);
  }, [sceneRef, part, isHere]);
  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    sceneRef.current?.press(...placeInPicture(event));
  };
  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.style.cursor = sceneRef.current?.point(...placeInPicture(event)) ?? "";
  };
  return (
    <div
      ref={boxRef}
      aria-hidden="true"
      className="absolute inset-0 hidden overflow-hidden lg:-top-3 lg:left-(--picture) pinned:block"
    >
      <canvas
        key={canvasKey}
        ref={canvasRef}
        data-street={state}
        data-flat={isFlat || undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => sceneRef.current?.release()}
        onPointerCancel={() => sceneRef.current?.cancel()}
        onPointerLeave={() => sceneRef.current?.leave()}
        className="absolute inset-0 size-full touch-pan-y [mask-image:linear-gradient(to_right,transparent,black_16%,black_95%,transparent),linear-gradient(to_bottom,transparent,black_8%)] [mask-composite:intersect] transition-opacity duration-500 data-[street=drawing]:pointer-events-none data-[street=drawing]:opacity-0"
      />
    </div>
  );
}
