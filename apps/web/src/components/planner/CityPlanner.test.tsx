import { readFileSync } from "node:fs";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { improvedTrip, planWithin, repairsCost, tripPast } from "@/lib/city-planning";
import type { Plan } from "@/lib/planning-api";
import repairCosts from "@/lib/repair-costs.json";
import { axeViolations } from "@/test/axe";
import corridorPlan from "@/test/corridor-plan.json";
import corridorRoute from "@/test/corridor-route.json";
import { fakeMapControl, resetFakeMaplibre } from "@/test/fake-maplibre";
import { CityPlanner } from "./CityPlanner";

vi.mock("maplibre-gl", () => import("@/test/fake-maplibre"));

// The engine's corridor (home, two barriers in a row, clinic), placed on a map as curb ramps.
const LONGITUDES = [-121.98, -121.979, -121.978];
function cityPlan(units: number, chosen: readonly string[], gain: number): Plan {
  const corridor = corridorPlan as unknown as Plan;
  return {
    ...corridor,
    budget: units,
    snapshot_id: "snapshot-1",
    network: {
      ...corridor.network,
      nodes: corridor.network.nodes.map((node, index) => ({
        ...node,
        lng: LONGITUDES[index],
        lat: 37.55,
      })),
      barriers: corridor.network.barriers.map((item) => ({ ...item, type: "missing_curb_ramp" })),
    },
    // City-sized networks answer with the greedy method only.
    plans: [
      {
        ...corridor.plans[0],
        method: "B3",
        selected_repair_ids: chosen,
        delta_a: gain,
        accessibility_after: 10 + gain,
      },
    ],
  };
}
const ONE = cityPlan(1, ["r0"], 4);
const TWO = cityPlan(2, ["r0", "r1"], 10);
const fetchMock = vi.fn();

// The street bends, so a straight line between nodes would not match it.
const STREET = [
  [
    [-121.98, 37.55],
    [-121.9795, 37.5501],
    [-121.979, 37.55],
  ],
  [
    [-121.979, 37.55],
    [-121.978, 37.55],
  ],
];
/** Like /routing/city-analysis: both repairs open the street, which is blocked until then. */
function streetRoute(units: number) {
  const { current, after_repairs: after, affecting_barriers: barriers } = corridorRoute;
  const blocked = { ...current, geometry: null, barriers_avoided: [] };
  const open = {
    ...after,
    geometry: { type: "MultiLineString", coordinates: STREET },
    barriers_avoided: barriers.map((item) => ({ ...item, type: "missing_curb_ramp" })),
  };
  return {
    ...corridorRoute,
    threshold_m: null,
    origin: { node_id: "a", coordinates: [-121.98, 37.55], snap_distance_m: 12 },
    destination: { node_id: "c", coordinates: [-121.978, 37.55], snap_distance_m: 0 },
    recommended_repair_ids: units === 2 ? ["r0", "r1"] : [],
    current: blocked,
    after_repairs: units === 2 ? open : blocked,
  };
}

function answer(url: string): Response {
  const query = new URL(url, "http://localhost").searchParams;
  const units = Number(query.get("budget"));
  if (url.includes("/routing/")) {
    return new Response(JSON.stringify({ data: streetRoute(units) }));
  }
  return new Response(JSON.stringify({ data: units === 1 ? ONE : TWO }));
}

async function renderPlanner() {
  const view = render(<CityPlanner />);
  await waitFor(() => expect(fakeMapControl.instances).toHaveLength(1));
  act(() => fakeMapControl.instances[0].emit("load"));
  await screen.findByText(/After repairs: Modeled route found/);
  return view;
}

const setBudget = (dollars: number) =>
  fireEvent.change(screen.getByRole("slider", { name: /Repair budget/ }), {
    target: { value: String(dollars) },
  });
const chosenRows = () =>
  within(screen.getByRole("table", { name: /Every repair on the map/ }))
    .queryAllByRole("row", { name: /✓ Chosen/ })
    .map((row) => within(row).getByRole("rowheader").textContent);
const chosenMarkers = () =>
  screen
    .queryAllByRole("img", { name: /, chosen$/ })
    .map((marker) => marker.getAttribute("aria-label")!.replace(", chosen", ""));
/** Coordinates last drawn for one route line. */
function drawn(source: string): unknown {
  const call = fakeMapControl.instances[0].addSource.mock.calls.findLast(([id]) => id === source);
  return call?.[1].data.geometry.coordinates;
}

beforeEach(() => {
  resetFakeMaplibre();
  fetchMock.mockImplementation((url: string) => Promise.resolve(answer(url)));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe("CityPlanner", () => {
  it("asks for the chosen city's plans and its route on the same snapshot", async () => {
    await renderPlanner();
    await userEvent.selectOptions(screen.getByLabelText("City"), "seattle");

    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(
        expect.arrayContaining([
          "/api/planning/plans?dataset=city%3Afremont&budget=2",
          "/api/planning/plans?dataset=city%3Aseattle&budget=1",
          "/api/planning/plans?dataset=city%3Aseattle&budget=2",
          expect.stringMatching(
            /routing\/city-analysis\?dataset=city%3Aseattle.*snapshot_id=snapshot-1/,
          ),
        ]),
      ),
    );
  });

  it("highlights the same repairs on the map and in the list as the dollar budget moves", async () => {
    const { container } = await renderPlanner();
    expect(chosenMarkers()).toEqual(["Repair 1", "Repair 2"]);
    expect(chosenRows()).toEqual(["Repair 1", "Repair 2"]);
    expect(await axeViolations(container)).toEqual([]);

    setBudget(5000);
    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuetext", "$5,000");
    expect(chosenMarkers()).toEqual(["Repair 1"]);
    expect(chosenRows()).toEqual(["Repair 1"]);

    setBudget(1000);
    expect(chosenMarkers()).toEqual([]);
    expect(chosenRows()).toEqual([]);
    expect(screen.getByText(/No plan with a known cost fits \$1,000/)).toBeInTheDocument();
  });

  it("draws both routes along the streets, with distance and barriers avoided in a table", async () => {
    await renderPlanner();

    expect(screen.getByText(/Before repairs: No modeled route\./)).toBeInTheDocument();
    expect(drawn("af-route-before")).toEqual([]);
    expect(drawn("af-route-after")).toEqual(STREET);
    expect(screen.getByRole("img", { name: "Start" })).toHaveTextContent("A");
    expect(screen.getByRole("img", { name: "End" })).toHaveTextContent("B");
    const cells = (name: string) =>
      within(screen.getByRole("row", { name: new RegExp(`^${name}`) }))
        .getAllByRole("cell")
        .map((cell) => cell.textContent);
    expect(cells("Distance")).toEqual(["No route", "50 m"]);
    expect(cells("Barriers avoided")).toEqual([
      "No route",
      "2: Missing curb ramp (Repair 1), repaired; Missing curb ramp (Repair 2), repaired",
    ]);
    expect(cells("Barriers still on the route")).toEqual(["No route", "None recorded"]);
    expect(screen.getByText(/12 m from A and 0 m from B/)).toBeInTheDocument();

    setBudget(5000);
    expect(await screen.findByText(/After repairs: No modeled route/)).toBeInTheDocument();
    expect(drawn("af-route-after")).toEqual([]);
  });

  it("routes between two points picked on the map, by click or by map center", async () => {
    await renderPlanner();
    const [map] = fakeMapControl.instances;
    const lastRoute = () =>
      new URL(
        fetchMock.mock.calls.map(([url]) => url).findLast((url) => url.includes("/routing/")),
        "http://localhost",
      ).searchParams;

    act(() => map.emit("click", { lngLat: { lng: -121.9812, lat: 37.5512 } }));
    expect(screen.getByRole("radio", { name: "end (B)" })).toBeChecked();
    await userEvent.click(screen.getByRole("button", { name: "Set end (B) at map center" }));

    const center = map.getCenter();
    await waitFor(() =>
      expect(Object.fromEntries(lastRoute())).toMatchObject({
        origin_lat: "37.5512",
        origin_lon: "-121.9812",
        destination_lat: String(center.lat),
        destination_lon: String(center.lng),
        profile: "wheelchair",
        budget: "2",
      }),
    );
    expect(screen.getByLabelText(/listed start/)).toHaveDisplayValue("Point picked on the map");

    await userEvent.selectOptions(screen.getByLabelText(/listed start/), "home");
    await waitFor(() => expect(lastRoute().get("origin_lon")).toBe("-121.98"));
  });

  it("explains a point too far from any street, and draws no old route", async () => {
    await renderPlanner();
    fetchMock.mockImplementation(() => Promise.resolve(new Response("", { status: 404 })));

    act(() => fakeMapControl.instances[0].emit("click", { lngLat: { lng: -121, lat: 37 } }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/No mapped street is close enough/);
    expect(drawn("af-route-after")).toEqual([]);
    expect(screen.queryByRole("table", { name: /Route before and after/ })).not.toBeInTheDocument();
  });

  it("says when a city's plans are not ready, and tries again on request", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(new Response("", { status: 503 })));
    render(<CityPlanner />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/not ready yet/);

    fetchMock.mockImplementation((url: string) => Promise.resolve(answer(url)));
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText(/Chosen: Repair 1 and Repair 2/)).toBeInTheDocument();
  });

  it("does not blame the budget when the service chooses no repairs", async () => {
    const none = cityPlan(2, [], 0);
    fetchMock.mockImplementation(async (url: string) =>
      url.includes("/routing/") ? answer(url) : new Response(JSON.stringify({ data: none })),
    );
    render(<CityPlanner />);

    expect(await screen.findByText(/found no repairs that improve modeled access/)).toBeVisible();
    expect(screen.queryByText(/No plan with a known cost fits/)).not.toBeInTheDocument();
  });

  it("keeps the list when the service sends no map positions", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url.includes("/routing/")) return answer(url);
      return new Response(JSON.stringify({ data: { ...TWO, network: corridorPlan.network } }));
    });
    render(<CityPlanner />);

    expect(await screen.findByText(/does not send map positions yet/)).toBeInTheDocument();
    expect(screen.getByRole("table", { name: /Every repair/ })).toBeInTheDocument();
    expect(fakeMapControl.instances).toHaveLength(0);
  });
});

describe("Dollar costs", () => {
  it("uses the repository's cost table unchanged", () => {
    expect(repairCosts).toEqual(
      JSON.parse(readFileSync("../../data/costs/repair_costs.json", "utf8")),
    );
  });

  it("adds benchmark costs, and funds nothing whose price is unknown", () => {
    const unpriced: Plan = {
      ...ONE,
      network: {
        ...ONE.network,
        barriers: ONE.network.barriers.map((item) => ({ ...item, type: "obstruction" })),
      },
    };

    expect(repairsCost(TWO.network, ["r0", "r1"])).toEqual({
      low: 4400,
      typical: 8872,
      high: 50000,
    });
    expect(repairsCost(unpriced.network, ["r0"])).toBeNull();
    expect(planWithin([unpriced], 10_000)).toBeNull();
    expect(planWithin([ONE, TWO], 8871)).toBe(ONE);
    expect(planWithin([ONE, TWO], 8872)).toBe(TWO);
  });

  it("starts with the trip the plan improves most, when the service names one", () => {
    const impact = (origin_id: string, modeled_reach_after: number, profile_id = "wheelchair") => ({
      profile_id,
      origin_id,
      destination_id: "clinic",
      modeled_reach_before: 0,
      modeled_reach_after,
      contributing_repair_ids: [],
    });
    const plan = {
      ...TWO.plans[0],
      route_impacts: [
        impact("a", 0),
        impact("b", 0.5),
        impact("c", 1),
        impact("d", 1, "pedestrian"),
      ],
    };

    expect(improvedTrip(plan, "wheelchair")).toEqual({ origin: "c", destination: "clinic" });
    expect(improvedTrip(TWO.plans[0], "wheelchair")).toBeNull();
  });

  it("otherwise starts with a trip that passes the repair", () => {
    const { network } = TWO;
    const aside = { ...network.destinations[0], id: "aside", node_id: "d" };
    const nodes = [...network.nodes, { id: "d", x_m: 0, y_m: 40 }];

    expect(
      tripPast({ ...network, nodes, destinations: [aside, ...network.destinations] }, "r1"),
    ).toEqual({ origin: "home", destination: "clinic" });
  });
});
