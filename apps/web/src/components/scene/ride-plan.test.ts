import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { CURB } from "@/components/home/story-path";
import type { Lane, LaneMark } from "@/components/routing/trip-lane";
import {
  CROSSING,
  heightAt,
  lookOf,
  rideEnd,
  rideLength,
  rideStops,
  rideView,
  stoppedBy,
} from "./ride-plan";
import { SIGN_AT } from "./side-models";

const mark = (id: string, type: string, kind: LaneMark["kind"]): LaneMark => ({
  id,
  type,
  kind,
  at: 0.5,
});
const lane = (end: Lane["end"], marks: readonly LaneMark[], reach = 1): Lane => ({
  length: 1,
  reach,
  end,
  marks,
});
const TWO = [mark("a", "step", "repaired"), mark("b", "obstruction", "blocking")];

describe("the plan of a ride", () => {
  it("draws each kind of barrier, and an unknown one as something in the way", () => {
    expect(lookOf(mark("a", "missing_curb_ramp", "blocking"))).toBe("curb");
    expect(lookOf(mark("a", "no_sidewalk", "blocking"))).toBe("gap");
    expect(lookOf(mark("a", "something_new", "blocking"))).toBe("obstruction");
    expect(lookOf(mark("a", "step", "passable"))).toBe("aside");
  });

  it("stops in front of the first barrier that is not repaired", () => {
    const blocked = lane("blocked", TWO);
    const [first, second] = rideStops(TWO);

    expect(stoppedBy(blocked)!.id).toBe("b");
    expect(rideEnd(blocked)).toBeGreaterThan(first!.along);
    expect(rideEnd(blocked)).toBeLessThan(second!.along);
  });

  it("does not roll past a barrier that nobody has verified", () => {
    const unsure = lane("unsure", [mark("a", "surface_problem", "passable")]);

    expect(stoppedBy(unsure)!.id).toBe("a");
    expect(rideEnd(unsure)).toBeLessThan(rideLength(unsure.marks));
  });

  it("reaches the door only when the trip arrives", () => {
    const repaired = TWO.map((each) => ({ ...each, kind: "repaired" as const }));
    const length = rideLength(TWO);

    expect(rideEnd(lane("arrives", repaired))).toBeGreaterThan(length - 40);
    expect(rideEnd(lane("out of range", [], 0.64))).toBeCloseTo(rideLength([]) * 0.64);
  });

  it("follows the street down a ramp, across the road and up again", () => {
    const stops = rideStops([mark("a", "step", "repaired")]);
    const { along } = stops[0]!;

    expect(heightAt(0, stops, [1])).toBe(0);
    expect(heightAt(along - CROSSING / 2, stops, [1])).toBe(-CURB);
    expect(heightAt(along + 60, stops, [1])).toBe(0);
  });

  it("flattens a steep slope as it is repaired", () => {
    const stops = rideStops([mark("a", "steep_slope", "repaired")]);
    const top = stops[0]!.along + 70;

    expect(heightAt(top, stops, [1])).toBeLessThan(heightAt(top, stops, [0]));
    expect(heightAt(top, stops, [1])).toBeGreaterThan(0);
  });

  it("looks round to the side once the traveler is stopped", () => {
    expect(rideView(1).from[0]).toBeGreaterThan(rideView(0).from[0]);
    expect(rideView(5)).toEqual(rideView(1));
  });

  it("keeps the whole sign and the traveler in the picture on arrival", () => {
    const camera = new PerspectiveCamera(44, 1216 / 521, 4, 1500);
    const { from, at } = rideView(0, 1);
    camera.position.set(...from);
    camera.lookAt(...at);
    camera.updateMatrixWorld();
    const left = rideLength([]) - rideEnd(lane("arrives", []));
    const signTop = new Vector3(0, SIGN_AT.y + 11, SIGN_AT.z - left).project(camera);
    const wheels = new Vector3(-2, 0, 8).project(camera);

    expect(signTop.y).toBeLessThan(0.95);
    expect(wheels.y).toBeGreaterThan(-0.95);
  });
});
