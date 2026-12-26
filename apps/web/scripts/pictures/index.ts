import { BARRIER_TYPES } from "@/lib/barriers";
import { barrierPicture } from "./barriers";
import { CURBS } from "./curb";
import { CITIES } from "./cities";
import { FIGURES } from "./figures";
import { HOUSES } from "./house";
import { shootRepairs, shootStreet } from "./intersection";
import { shootShare } from "./share";
import { STATES } from "./states";
import { STORY_PARTS, shootStory } from "./story";
import { shoot, type Shoot } from "./studio";

const PICTURES: Readonly<Record<string, Shoot>> = {
  ...Object.fromEntries(BARRIER_TYPES.map((type) => [`barrier-${type}`, barrierPicture(type)])),
  ...CITIES,
  ...CURBS,
  ...STATES,
  ...FIGURES,
  ...HOUSES,
};

const STORY_NAMES = STORY_PARTS.map((part) => `story-${part + 1}`);

/** The planner's intersection has a camera of its own. */
const PLANNER: Readonly<Record<string, () => HTMLCanvasElement>> = {
  "intersection-street": shootStreet,
  "intersection-repairs": shootRepairs,
};

/** Link previews take no WebP, so this one is a JPEG. */
const SHARE = "share";

export const NAMES = [...Object.keys(PICTURES), ...STORY_NAMES, ...Object.keys(PLANNER), SHARE];
const QUALITY = 0.82;
export async function take(name: string): Promise<string> {
  if (name === SHARE) return (await shootShare()).toDataURL("image/jpeg", QUALITY);
  const part = STORY_NAMES.indexOf(name);
  const picture = PLANNER[name]?.() ?? (part < 0 ? shoot(PICTURES[name]!) : await shootStory(part));
  return picture.toDataURL("image/webp", QUALITY);
}
