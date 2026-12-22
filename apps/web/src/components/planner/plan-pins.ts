import type { LngLat } from "@/lib/barriers";
import { drawingElement } from "@/lib/drawings";
import { placeCategory, placeName } from "@/lib/place-categories";

// The plan map's markers. MapLibre moves the outer element; the face inside it is what changes.
// Their looks are in styles/map.css.

export type PlanView = "before" | "after";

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

/** The barrier leaves the map on top of the lamp that takes its place. */
function popOff(face: HTMLElement): void {
  const barrier = face.cloneNode(true) as HTMLElement;
  barrier.className = "af-repair af-pop-off absolute inset-0";
  barrier.style.animationDelay = "";
  barrier.addEventListener("animationend", () => barrier.remove());
  face.after(barrier);
}

/** A repair the plan pays for: a lamp with its number, or its barrier while the map shows before. */
export function chosenPin(name: string, at: LngLat, view: PlanView, delayMs: number): ChosenPin {
  const { element, face } = pinElement("", "", "", true);
  const number = name.replace(/\D+/g, "");
  let shown: PlanView | null = null;
  const show = (next: PlanView) => {
    if (next === shown) return;
    const isRepaired = next === "after";
    if (shown === "before") popOff(face);
    element.setAttribute(
      "aria-label",
      isRepaired ? `${name}, chosen` : `${name}, chosen, before its repair`,
    );
    face.textContent = `${isRepaired ? "✓" : "✕"} ${number}`;
    face.className = "af-repair";
    face.dataset.view = next;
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
  pinElement(`${name}, not chosen`, "", "af-repair-unlit", false).element;

export const stopPin = (label: string, letter: string): HTMLElement =>
  pinElement(label, letter, "af-stop af-drop", true).element;

/** A listed place that the repairs bring back within reach of a home. */
export function placePin(
  place: { readonly name?: string | null; readonly category: string },
  delayMs: number,
): HTMLElement {
  const { element, face } = pinElement(
    `${placeName(place)}, newly in reach`,
    "",
    "af-reached af-spring-in",
    false,
  );
  face.append(drawingElement(placeCategory(place.category).drawing, "size-3.5"));
  face.style.animationDelay = `${delayMs}ms`;
  return element;
}
