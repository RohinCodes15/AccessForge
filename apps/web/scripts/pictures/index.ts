import { BARRIER_TYPES } from "@/lib/barriers";
import { barrierPicture } from "./barriers";
import { CURBS } from "./curb";
import { CITIES } from "./cities";
import { FIGURES } from "./figures";
import { HOUSES } from "./house";
import { shootRepairs, shootStreet } from "./intersection";
import { PROMISE_NAMES, shootPromise } from "./promises";
import { shootShare } from "./share";
import { STATES } from "./states";
import { STORY_PARTS, shootStory } from "./story";
import { shoot, type Shoot } from "./studio";
import { SYMBOL_PICTURES } from "./symbols";

const PICTURES: Readonly<Record<string, Shoot>> = {
  ...Object.fromEntries(BARRIER_TYPES.map((type) => [`barrier-${type}`, barrierPicture(type)])),
  ...CITIES,
  ...CURBS,
  ...STATES,
  ...FIGURES,
  ...HOUSES,
  ...SYMBOL_PICTURES,
};

const STORY_NAMES = STORY_PARTS.map((part) => `story-${part + 1}`);

/** The planner's intersection has a camera of its own. */
const PLANNER: Readonly<Record<string, () => Promise<HTMLCanvasElement>>> = {
  "intersection-street": shootStreet,
  "intersection-repairs": shootRepairs,
};

/** Link previews take no WebP, so this one is a JPEG. */
const SHARE = "share";

export const NAMES = [
  ...Object.keys(PICTURES),
  ...STORY_NAMES,
  ...PROMISE_NAMES,
  ...Object.keys(PLANNER),
  SHARE,
];
const QUALITY = 0.82;
export async function take(name: string): Promise<string> {
  if (name === SHARE) return (await shootShare()).toDataURL("image/jpeg", QUALITY);
  return (await draw(name)).toDataURL("image/webp", QUALITY);
}

async function draw(name: string): Promise<HTMLCanvasElement> {
  const [part, promise] = [STORY_NAMES.indexOf(name), PROMISE_NAMES.indexOf(name)];
  if (part >= 0) return shootStory(part);
  if (promise >= 0) return shootPromise(promise);
  return PLANNER[name]?.() ?? shoot(PICTURES[name]!);
}
