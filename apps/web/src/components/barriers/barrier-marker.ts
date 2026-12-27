import { BARRIER_DRAWINGS, SOURCE_DRAWINGS, STATUS_DRAWINGS, drawingElement } from "@/lib/drawings";
import { equityLevel } from "@/lib/equity";
import { barrierSummary, type Barrier } from "@/lib/barriers";

// One barrier on the map: a button MapLibre positions, holding a beacon that is free to move
// (styles/map.css). The picture is the barrier's type. The ring is thin until someone has checked it.
// One corner carries the status, and another the source while the marker is pointed at or selected.
// Each has a picture of its own, so nothing on the map is told by colour alone (WCAG 1.4.1).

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
  const status = document.createElement("span");
  status.className = "af-coin af-beacon-status";
  status.dataset.state = barrier.state;
  status.append(drawingElement(STATUS_DRAWINGS[barrier.state], "size-[72%]"));
  const source = drawingElement(SOURCE_DRAWINGS[barrier.source], "af-beacon-source");
  source.dataset.source = barrier.source;
  pin.append(drawingElement(BARRIER_DRAWINGS[barrier.type], "af-beacon-symbol"), status, source);
  if (barrier.equityScore !== undefined) pin.append(equityScoreElement(barrier.equityScore));
  button.append(pin);
  return button;
}

export function styleMarker(element: HTMLElement, isSelected: boolean): void {
  element.classList.toggle("af-pulse", isSelected);
  element.setAttribute("aria-pressed", String(isSelected));
}
