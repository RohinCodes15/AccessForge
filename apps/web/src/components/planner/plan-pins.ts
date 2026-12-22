import type { LngLat } from "@/lib/barriers";

// The plan map's markers. MapLibre moves the outer element; the face inside it is what changes.

export type PlanView = "before" | "after";

export const CHOSEN_CLASS =
  "inline-block rounded-md border-2 border-ink bg-marker px-2 py-1 text-xs font-bold whitespace-nowrap text-ink shadow-[0_0_0_5px_rgb(242_194_48/0.4)]";
const UNREPAIRED_CLASS =
  "inline-block rounded-md border-2 border-surface bg-blocked px-2 py-1 text-xs font-bold whitespace-nowrap text-surface shadow-lift";
export const OTHER_CLASS = "block size-4 rounded-full border-[3px] border-ink bg-surface";
const STOP_CLASS =
  "flex size-8 items-center justify-center rounded-full border-2 border-ink bg-surface text-sm font-bold text-ink shadow-lift";

/** Repairs light up one after another, all of them within this long. */
const LIGHT_UP_MS = 1400;
const LIGHT_UP_STEP_MS = 130;
export const lightUpDelay = (index: number, count: number): number =>
  Math.round(index * Math.min(LIGHT_UP_STEP_MS, LIGHT_UP_MS / Math.max(count, 1)));

function pinElement(label: string, text: string, className: string, isRaised: boolean) {
  const element = document.createElement("div");
  element.setAttribute("role", "img");
  element.setAttribute("aria-label", label);
  if (isRaised) element.className = "z-10";
  const face = document.createElement("span");
  face.className = className;
  face.textContent = text;
  element.append(face);
  return { element, face };
}

export type ChosenPin = {
  readonly at: LngLat;
  readonly element: HTMLElement;
  /** Shows the spot repaired or still blocked; does nothing when it already does. */
  readonly show: (view: PlanView) => void;
};

export function chosenPin(name: string, at: LngLat, view: PlanView, delayMs: number): ChosenPin {
  const { element, face } = pinElement("", "", "", true);
  let shown: PlanView | null = null;
  const show = (next: PlanView) => {
    if (next === shown) return;
    const isRepaired = next === "after";
    element.setAttribute(
      "aria-label",
      isRepaired ? `${name}, chosen` : `${name}, chosen, before its repair`,
    );
    face.textContent = `${isRepaired ? "✓" : "✕"} ${name}`;
    face.className = isRepaired ? CHOSEN_CLASS : UNREPAIRED_CLASS;
    // Reading the size makes the browser drop the old entrance, so it plays again.
    void face.offsetWidth;
    face.classList.add("af-spring-in");
    face.style.animationDelay = shown === null ? `${delayMs}ms` : "";
    shown = next;
  };
  show(view);
  return { at, element, show };
}

export const otherPin = (name: string): HTMLElement =>
  pinElement(`${name}, not chosen`, "", OTHER_CLASS, false).element;

export const stopPin = (label: string, letter: string): HTMLElement =>
  pinElement(label, letter, STOP_CLASS, true).element;
