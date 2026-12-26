import { Group, PerspectiveCamera } from "three";
import { describe, expect, it, vi } from "vitest";
import { createActors, wobble } from "./actors";

const LENGTH = 2;

/** One thing to click in the middle of the picture, and another out of sight. */
function setUp(isStill = false) {
  const camera = new PerspectiveCamera(30, 1, 1, 100);
  camera.position.set(0, 2, 20);
  camera.lookAt(0, 2, 0);
  camera.updateMatrixWorld();
  const [thing, other] = [new Group(), new Group()];
  other.position.set(50, 0, 0);
  const act = vi.fn();
  const onPoke = vi.fn();
  const actors = createActors(isStill);
  actors.add(thing, [4, 4, 4], LENGTH, act, { onPoke });
  actors.add(other, [4, 4, 4], LENGTH, vi.fn());
  // Drawing a frame does this.
  [thing, other].forEach((each) => each.updateMatrixWorld());
  return { actors, camera, thing, act, onPoke };
}

describe("wobble", () => {
  it("starts and ends at rest", () => {
    expect(wobble(0, 3)).toBe(0);
    expect(wobble(1, 3)).toBeCloseTo(0);
    expect(wobble(0.05, 3)).toBeGreaterThan(0.5);
  });
});

describe("createActors", () => {
  it("plays an answer once when it is clicked, then rests", () => {
    const { actors, camera, act, onPoke } = setUp();

    expect(actors.poke(camera, 0, 0)).toBe(true);
    actors.play(LENGTH / 2);
    expect(act).toHaveBeenLastCalledWith(expect.closeTo(0.5, 2), 0);
    expect(actors.isPlaying()).toBe(true);

    actors.play(LENGTH);
    expect(act).toHaveBeenLastCalledWith(0, 0);
    expect(actors.isPlaying()).toBe(false);
    expect(onPoke).toHaveBeenCalledTimes(1);
  });

  it("does not start again while it is still answering", () => {
    const { actors, camera, onPoke } = setUp();

    actors.poke(camera, 0, 0);

    expect(actors.poke(camera, 0, 0)).toBe(false);
    expect(onPoke).toHaveBeenCalledTimes(1);
  });

  it("stirs what is pointed at until the pointer leaves", () => {
    const { actors, camera, act } = setUp();

    expect(actors.point(camera, 0, 0)).toEqual({ isOnSomething: true, hasChanged: true });
    expect(actors.point(camera, 0, 0)).toEqual({ isOnSomething: true, hasChanged: false });
    actors.play(1);
    expect(act.mock.lastCall![1]).toBeGreaterThan(0.9);

    actors.leave();
    actors.play(1);
    expect(act.mock.lastCall![1]).toBeLessThan(0.1);
  });

  it("finds nothing beside things or where one is hidden", () => {
    const { actors, camera, thing } = setUp();

    expect(actors.poke(camera, 0.95, 0.95)).toBe(false);
    thing.visible = false;
    expect(actors.poke(camera, 0, 0)).toBe(false);
  });

  it("takes turns through everything that is shown", () => {
    const { actors, onPoke } = setUp();

    expect([actors.pokeNext(), actors.pokeNext()]).toEqual([true, true]);
    expect(onPoke).toHaveBeenCalledTimes(1);
  });

  it("never moves for people who ask for less motion", () => {
    const { actors, camera } = setUp(true);

    expect(actors.poke(camera, 0, 0)).toBe(false);
    expect(actors.pokeNext()).toBe(false);
    expect(actors.point(camera, 0, 0).isOnSomething).toBe(false);
  });
});
