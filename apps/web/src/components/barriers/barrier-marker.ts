import { BARRIER_DRAWINGS, drawingElement } from "@/lib/drawings";
import { equityLevel } from "@/lib/equity";
import { SOURCE_CODES, barrierSummary, verificationDisplay, type Barrier } from "@/lib/barriers";

// One barrier on the map: a button MapLibre positions, holding a beacon that is free to move
// (styles/map.css). The picture is the barrier's type. The beacon is hollow until someone has
// checked it. Its corners carry the status symbol and the source code, so nothing on the map is
// told by colour alone (WCAG 1.4.1).

/** How far the beacon's stem holds its head above the spot on the ground. */
export const STEM_PX = 14;
// Beacons drop in one after another; the cap keeps a long list from making anyone wait.
const DROP_STAGGER_MS = 45;
const DROP_MAX_PINS = 16;

/** The score in figures, shown while the map is coloured by equity: colour never stands alone. */
export function equityScoreElement(score: number): HTMLSpanElement {
  const element = document.createElement("span");
  element.setAttribute("aria-hidden", "true");
  element.className = "af-equity-score";
  // Drawn from an attribute, so a group's count stays its only text.
  element.dataset.score = score.toFixed(2);
  return element;
}

export function createMarkerElement(barrier: Barrier, index: number): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "af-beacon";
  button.setAttribute("aria-label", barrierSummary(barrier));
  button.dataset.barrierId = barrier.id;
  button.dataset.state = barrier.state;
  if (barrier.equityScore !== undefined) {
    button.dataset.equityScore = String(barrier.equityScore);
    // Painted only while the map is coloured by equity (styles/map.css).
    button.dataset.equity = String(equityLevel(barrier.equityScore));
  }
  const pin = document.createElement("span");
  pin.setAttribute("aria-hidden", "true");
  pin.className = "af-beacon-pin af-drop";
  pin.style.animationDelay = `${Math.min(index, DROP_MAX_PINS) * DROP_STAGGER_MS}ms`;
  const symbol = document.createElement("span");
  symbol.className = "af-beacon-status";
  symbol.textContent = verificationDisplay(barrier.state).symbol;
  // Drawn from an attribute, so the status symbol and the source code do not read as one word.
  // The marker's accessible name carries the code as well (WCAG 2.5.3).
  const source = document.createElement("span");
  source.className = "af-beacon-source";
  source.dataset.source = barrier.source;
  source.dataset.code = SOURCE_CODES[barrier.source];
  pin.append(drawingElement(BARRIER_DRAWINGS[barrier.type], "size-[1.375rem]"), symbol, source);
  if (barrier.equityScore !== undefined) pin.append(equityScoreElement(barrier.equityScore));
  button.append(pin);
  return button;
}

export function styleMarker(element: HTMLElement, isSelected: boolean): void {
  element.classList.toggle("af-pulse", isSelected);
  element.setAttribute("aria-pressed", String(isSelected));
}
