import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LANDMARK_SPOTS } from "@/components/scene/map-city-landmarks";
import { tilesAround } from "./city-ground";
import type { CityAnswer, CityRequest } from "./city-worker";

const fetchTile = vi.hoisted(() => vi.fn());
vi.mock("./landing-tiles", async (original) => ({
  ...(await original<typeof import("./landing-tiles")>()),
  fetchTile,
}));

const EXTENT = 4096;
/** One block of 200 by 200 units in the middle of the tile. */
const RING = [
  [2000, 2000],
  [2200, 2000],
  [2200, 2200],
  [2000, 2200],
  [2000, 2000],
].map(([x, y]) => ({ x, y }));
const TILE = {
  layers: {
    building: {
      length: 1,
      feature: () => ({
        extent: EXTENT,
        type: 3,
        properties: { render_height: 24 },
        loadGeometry: () => [RING],
      }),
    },
  },
};
const FREMONT = LANDMARK_SPOTS.find(({ id }) => id === "fremont")!;

describe("the city's worker", () => {
  const post = vi.fn<(answer: CityAnswer, options: { transfer: Transferable[] }) => void>();
  const ask = async (request: CityRequest) => {
    await self.onmessage!({ data: request } as MessageEvent<CityRequest>);
    return post.mock.lastCall!;
  };
  const [id] = tilesAround(FREMONT, 100, 1);

  beforeEach(async () => {
    vi.spyOn(self, "postMessage").mockImplementation(post as never);
    await import("./city-worker");
  });
  afterEach(() => vi.restoreAllMocks());

  it("answers with the tile's buildings and the landmark that stands in it", async () => {
    // Arrange
    fetchTile.mockResolvedValue(TILE);

    // Act
    const [{ id: answered, city }, { transfer }] = await ask({ id: id!, template: "tiles" });

    // Assert
    expect(answered).toEqual(id);
    expect(city!.heights).toEqual([24]);
    expect(city!.middles).toHaveLength(1);
    expect(city!.standing.map((spot) => spot.id)).toEqual(["fremont"]);
    expect(city!.mesh.index.length).toBeGreaterThan(0);
    // Handed over instead of copied, so that the page does not wait.
    expect(transfer).toContain(city!.mesh.place.buffer);
  });

  it("says so when the tile did not load, so that the plain buildings stay", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetchTile.mockRejectedValue(new Error("offline"));

    const [answer] = await ask({ id: id!, template: "tiles" });

    expect(answer).toEqual({ id, city: null });
    expect(console.error).toHaveBeenCalledOnce();
  });
});
