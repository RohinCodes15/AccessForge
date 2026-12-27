import { SUBJECTS } from "@/components/home/how-it-works";
import { BARRIER_TYPE_LABELS } from "@/lib/barriers";

// What the reader has done with the five examples of the accessibility page. Pure, so that the
// controls on the page and the 3D picture beside them always show the same.

/** A made-up map and its list. They come in the same order. */
export const LISTED = [
  { what: BARRIER_TYPE_LABELS[SUBJECTS[0]], where: "At the main crossing" },
  { what: BARRIER_TYPE_LABELS[SUBJECTS[1]], where: "One corner to the right" },
  { what: BARRIER_TYPE_LABELS[SUBJECTS[2]], where: "Behind the main crossing" },
] as const;
export const HOUSES = ["Left house", "Middle house", "Right house"] as const;

export type Examples = {
  /** The barrier chosen on the map or in the list. */
  readonly chosen: number | null;
  /** The house with the focus ring. Null until the keyboard gets there. */
  readonly focused: number | null;
  readonly lit: readonly boolean[];
  /** How often Tab has moved the ring, and Enter or a click has switched a light. */
  readonly tabs: number;
  readonly presses: number;
  readonly isGrey: boolean;
  /** How often the traveler has been sent across. */
  readonly trips: number;
  readonly isCalm: boolean;
  readonly text: string;
  readonly result: "none" | "error" | "fine";
  readonly sends: number;
};
export type Act =
  | { readonly kind: "choose"; readonly index: number }
  | { readonly kind: "focus"; readonly index: number }
  /** The big Tab key of the picture. */
  | { readonly kind: "tab" }
  | { readonly kind: "press"; readonly index: number }
  | { readonly kind: "grey"; readonly isOn: boolean }
  | { readonly kind: "calm"; readonly isOn: boolean }
  | { readonly kind: "ride" }
  | { readonly kind: "type"; readonly text: string }
  | { readonly kind: "send" };

export const START: Examples = {
  chosen: null,
  focused: null,
  lit: [true, false, false],
  tabs: 0,
  presses: 0,
  isGrey: false,
  trips: 0,
  isCalm: false,
  text: "",
  result: "none",
  sends: 0,
};

export function play(now: Examples, act: Act): Examples {
  switch (act.kind) {
    case "choose":
      return { ...now, chosen: act.index === now.chosen ? null : act.index };
    case "focus":
      return act.index === now.focused ? now : { ...now, focused: act.index, tabs: now.tabs + 1 };
    case "tab":
      return play(now, { kind: "focus", index: ((now.focused ?? -1) + 1) % HOUSES.length });
    case "press":
      return {
        ...now,
        focused: act.index,
        lit: now.lit.map((isLit, index) => (index === act.index ? !isLit : isLit)),
        presses: now.presses + 1,
      };
    case "grey":
      return { ...now, isGrey: act.isOn };
    case "calm":
      return { ...now, isCalm: act.isOn };
    case "ride":
      return { ...now, trips: now.trips + 1 };
    case "type":
      return { ...now, text: act.text };
    case "send":
      return { ...now, result: now.text.trim() ? "fine" : "error", sends: now.sends + 1 };
  }
}
