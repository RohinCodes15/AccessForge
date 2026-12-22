import { describe, expect, it } from "vitest";
import { placeType } from "./place-types";

const idOf = (placeClass: string, subclass: string, name?: string) =>
  placeType({ class: placeClass, subclass, name })?.id;

// Rows as the live basemap tiles list them.
describe("placeType", () => {
  it.each([
    ["post", "post_office", "The UPS Store"],
    ["post", "post_office", "FedEx Ship Center"],
    ["post", "post_office", undefined],
    ["post", "post_box", "USPS"],
    ["post", "parcel_locker", "Amazon Locker"],
    ["library", "books", "Barnes & Noble"],
  ])("does not list %s/%s %s as a civic place", (placeClass, subclass, name) => {
    expect(idOf(placeClass, subclass, name)).toBeUndefined();
  });

  it.each([
    ["post", "post_office", "Midtown Post Office"],
    ["library", "library", "Fremont Main Library"],
    ["town_hall", "townhall", "Seattle City Hall"],
    ["town_hall", "community_centre", "Fremont Community Center"],
  ])("lists %s/%s %s as a civic place", (placeClass, subclass, name) => {
    expect(idOf(placeClass, subclass, name)).toBe("community");
  });

  it("keeps other types as they were", () => {
    expect(idOf("hospital", "clinic", "ZoomCare")).toBe("health");
    expect(placeType(null)).toBeUndefined();
  });
});
