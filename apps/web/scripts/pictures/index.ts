import { CURBS } from "./curb";
import { shootRepairs, shootStreet } from "./intersection";
import { shoot } from "./studio";

const PICTURES: Readonly<Record<string, () => HTMLCanvasElement>> = {
  ...Object.fromEntries(
    Object.entries(CURBS).map(([name, picture]) => [name, () => shoot(picture)]),
  ),
  "intersection-street": shootStreet,
  "intersection-repairs": shootRepairs,
};

export const NAMES = Object.keys(PICTURES);
const QUALITY = 0.82;
export const take = (name: string): string => PICTURES[name]!().toDataURL("image/webp", QUALITY);
