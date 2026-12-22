import type { BadgeTone } from "@/components/ui/Badge";
import { BARRIER_TYPE_ICONS, iconElement } from "@/lib/barrier-icons";
import { SOURCE_CODES, barrierSummary, verificationDisplay, type Barrier } from "@/lib/barriers";

// One map marker: a button MapLibre positions, holding a pin that is free to move. The pin shows
// the barrier's type; its corners carry the status symbol and the source code, so nothing on the
// map is told by colour alone (WCAG 1.4.1).

const TONE_CLASSES: Record<BadgeTone, string> = {
  success: "border-surface bg-success text-surface",
  warning: "border-surface bg-warning text-surface",
  info: "border-surface bg-accent text-surface",
  neutral: "border-ink bg-surface text-ink",
  modeled: "border-surface bg-modeled text-surface",
};
const PIN_CLASS =
  "relative flex size-full items-center justify-center rounded-full border-[3px] shadow-lift";
const CORNER_CLASS =
  "absolute flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded border border-ink bg-surface px-0.5 text-[0.625rem] leading-none font-bold text-ink";
// Drawn from an attribute so the status symbol and the source code do not read as one word.
// The marker's accessible name carries the code as well (WCAG 2.5.3).
const SOURCE_CLASS = `${CORNER_CLASS} -right-2.5 -bottom-2 before:content-[attr(data-code)]`;
const MARKER_CLASS =
  "group cursor-pointer rounded-full outline-offset-4 transition-[width,height] duration-200";
// Size, not `scale`: the scale property would also scale MapLibre's positioning transform
// and push the pin off its location.
const SIZE_CLASS = "size-10 hover:z-10";
const SELECTED_CLASS = "af-pulse z-10 size-12";
// Pins drop in one after another; the cap keeps a long list from making anyone wait.
const DROP_STAGGER_MS = 60;
const DROP_MAX_PINS = 12;

export function createMarkerElement(barrier: Barrier, index: number): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute("aria-label", barrierSummary(barrier));
  button.dataset.barrierId = barrier.id;
  const pin = document.createElement("span");
  pin.setAttribute("aria-hidden", "true");
  const display = verificationDisplay(barrier.state);
  pin.className = `af-drop ${PIN_CLASS} ${TONE_CLASSES[display.tone]}`;
  pin.style.animationDelay = `${Math.min(index, DROP_MAX_PINS) * DROP_STAGGER_MS}ms`;
  const symbol = document.createElement("span");
  symbol.className = `${CORNER_CLASS} -top-2 -left-2`;
  symbol.textContent = display.symbol;
  const source = document.createElement("span");
  source.className = SOURCE_CLASS;
  source.dataset.code = SOURCE_CODES[barrier.source];
  pin.append(iconElement(BARRIER_TYPE_ICONS[barrier.type], "size-5"), symbol, source);
  button.append(pin);
  return button;
}

export function styleMarker(element: HTMLElement, isSelected: boolean): void {
  // MapLibre's own classes position the marker on the map; dropping them leaves it in page flow.
  const maplibre = [...element.classList].filter((name) => name.startsWith("maplibregl-"));
  element.className = [...maplibre, MARKER_CLASS, isSelected ? SELECTED_CLASS : SIZE_CLASS].join(
    " ",
  );
  element.setAttribute("aria-pressed", String(isSelected));
}
