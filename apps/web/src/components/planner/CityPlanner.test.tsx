import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CITIES } from "@/lib/cities";
import { improvedTrip, repairsCost, tripPast } from "@/lib/city-planning";
import { axeViolations } from "@/test/axe";
import { STREET, cityPlan, planFor, streetRoute } from "@/test/city-plan";
import corridorPlan from "@/test/corridor-plan.json";
import { fakeBounds, fakeMapControl, resetFakeMaplibre } from "@/test/fake-maplibre";
import { CityPlanner } from "./CityPlanner";

vi.mock("maplibre-gl", () => import("@/test/fake-maplibre"));

const TWO = planFor(10_000);
const fetchMock = vi.fn();

function answer(url: string): Response {
  const query = new URL(url, "http://localhost").searchParams;
  const dollars = Number(query.get("budget"));
  if (url.includes("/routing/")) {
    return new Response(JSON.stringify({ data: streetRoute(dollars) }));
  }
  return new Response(JSON.stringify({ data: planFor(dollars) }));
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
    .map((row) => within(row).getByText(/^Repair \d+$/).textContent);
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
  it("offers every city, also the ones without saved plans", async () => {
    await renderPlanner();

    const cities = within(screen.getByRole("combobox", { name: "City" })).getAllByRole("option");
    expect(cities.map((option) => option.getAttribute("value")).toSorted()).toEqual(
      CITIES.map(({ slug }) => slug).toSorted(),
    );
  });

  it("asks for the chosen city's dollar plan and its route on the same snapshot", async () => {
    await renderPlanner();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "City" }), "seattle");

    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(
        expect.arrayContaining([
          "/api/planning/plans?dataset=city%3Afremont&budget=10000",
          "/api/planning/plans?dataset=city%3Aseattle&budget=10000",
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
    expect(chosenMarkers()).toEqual([]); // Never the old plan under the new budget.
    expect(await screen.findByText(/Chosen: 1 repair, .*Typical cost \$4,436/)).toBeVisible();
    await waitFor(() => expect(chosenMarkers()).toEqual(["Repair 1"]));
    expect(chosenRows()).toEqual(["Repair 1"]);
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain(
      "/api/planning/plans?dataset=city%3Afremont&budget=5000",
    );

    setBudget(1000);
    expect(await screen.findByText(/selected no repairs at \$1,000/)).toBeInTheDocument();
    expect(chosenMarkers()).toEqual([]);
    expect(chosenRows()).toEqual([]);
  });

  it.each([
    { who: "nobody has moved the map", isMoved: false, reframes: true },
    { who: "someone has moved the map", isMoved: true, reframes: false },
  ])("frames a new route again only while $who", async ({ isMoved, reframes }) => {
    // Arrange: part of the trip is out of view.
    await renderPlanner();
    const [map] = fakeMapControl.instances;
    map.getBounds.mockReturnValue({ ...fakeBounds(), contains: () => false });
    if (isMoved) act(() => map.emit("movestart", { originalEvent: new Event("mousemove") }));
    map.fitBounds.mockClear();

    // Act
    setBudget(5000);
    await screen.findByText(/After repairs: No modeled route/);

    // Assert
    expect(map.fitBounds.mock.calls.length > 0).toBe(reframes);
  });

  it("lets the wheel scroll the page past its map", async () => {
    // Arrange & Act
    await renderPlanner();

    // Assert
    expect(fakeMapControl.instances[0].options.cooperativeGestures).toBe(true);
  });

  it("asks for one plan when the slider passes over several budgets", async () => {
    await renderPlanner();
    for (const dollars of [9000, 7000, 5000]) setBudget(dollars);
    await screen.findByText(/Chosen: 1 repair,/);

    const plans = fetchMock.mock.calls.map(([url]) => url).filter((url) => url.includes("/plans"));
    expect(plans).toHaveLength(2);
  });

  it("asks to reload when the city's data changed under the slider", async () => {
    await renderPlanner();
    fetchMock.mockImplementation(
      async () =>
        new Response(JSON.stringify({ data: { ...planFor(5000), snapshot_id: "snapshot-2" } })),
    );
    setBudget(5000);

    expect(await screen.findByRole("alert")).toHaveTextContent(/data changed while loading/);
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
      "2: Missing curb ramp, repaired (Repair 1, Repair 2)",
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
        budget: "10000",
      }),
    );
    expect(screen.getByLabelText(/listed start/)).toHaveDisplayValue("Point picked on the map");

    await userEvent.selectOptions(screen.getByLabelText(/listed start/), "home");
    await waitFor(() => expect(lastRoute().get("origin_lon")).toBe("-121.98"));
  });

  it("shows the map before and after the repairs", async () => {
    await renderPlanner();
    const isShown = (id: string) =>
      fakeMapControl.instances[0].setLayoutProperty.mock.calls.findLast(
        ([layer]) => layer === id,
      )?.[2] === "visible";
    expect(chosenMarkers()).toEqual(["Repair 1", "Repair 2"]);
    await waitFor(() => expect(isShown("af-route-after")).toBe(true), { timeout: 3000 });

    await userEvent.click(screen.getByRole("button", { name: "Before" }));

    expect(screen.getByRole("button", { name: "Before" })).toHaveAttribute("aria-pressed", "true");
    await waitFor(
      () => {
        expect(screen.getAllByRole("img", { name: /, chosen, before its repair$/ })).toHaveLength(
          2,
        );
        expect(isShown("af-route-moving")).toBe(false);
      },
      { timeout: 3000 },
    );
    expect(isShown("af-route-after")).toBe(false);

    await userEvent.click(screen.getByRole("button", { name: "After" }));
    await waitFor(() => expect(isShown("af-route-after")).toBe(true), { timeout: 3000 });
    expect(chosenMarkers()).toEqual(["Repair 1", "Repair 2"]);
  });

  it("compares both sides while the curtain is pulled by hand, then falls to the nearer one", async () => {
    // Arrange: a map 100 pixels wide. jsdom has no pointer capture.
    await renderPlanner();
    const grip = screen.getByTitle("Drag to compare before and after");
    const stage = grip.parentElement!;
    vi.spyOn(stage, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 100, 60));
    Object.assign(grip, { setPointerCapture: vi.fn(), hasPointerCapture: () => true });

    // Act
    fireEvent.pointerDown(grip, { clientX: 100 });
    fireEvent.pointerMove(grip, { clientX: 40 });

    // Assert
    expect(stage.style.getPropertyValue("--share")).toBe("0.4");
    expect(stage).toHaveAttribute("data-sweeping");

    fireEvent.lostPointerCapture(grip);
    await waitFor(() => expect(stage).not.toHaveAttribute("data-sweeping"), { timeout: 3000 });
    expect(stage.style.getPropertyValue("--share")).toBe("0");
    expect(screen.getByRole("button", { name: "Before" })).toHaveAttribute("aria-pressed", "true");
  });

  it("switches before and after at once when motion is reduced", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("reduce"),
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
    }));
    await renderPlanner();

    await userEvent.click(screen.getByRole("button", { name: "Before" }));

    expect(chosenMarkers()).toEqual([]);
    expect(screen.getAllByRole("img", { name: /before its repair$/ })).toHaveLength(2);
  });

  it("rolls the places reconnected and fills the cost bar as the budget changes", async () => {
    await renderPlanner();
    const impact = screen.getByRole("region", { name: /^What \$/ });
    expect(impact).toHaveTextContent(/1\s*place reconnected/);
    expect(impact.querySelectorAll(".af-fill")).toHaveLength(2);

    setBudget(4500);

    await waitFor(() => expect(impact).toHaveTextContent(/\+40%\s*modeled access/));
    expect(impact.querySelectorAll(".af-fill")).toHaveLength(1);
    expect(impact).toHaveTextContent("Typical cost $4,436");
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
    expect(await screen.findByRole("alert")).toHaveTextContent(/still being prepared/);

    fetchMock.mockImplementation((url: string) => Promise.resolve(answer(url)));
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText(/Chosen: 2 repairs,/)).toBeInTheDocument();
  });

  it("shows the saved plan, with its date, when the service is offline", async () => {
    // Arrange
    const file = readFileSync("public/plans/fremont.json", "utf8");
    fetchMock.mockImplementation(async (url: string) =>
      url.startsWith("/plans/") ? new Response(file) : new Response("", { status: 503 }),
    );

    // Act
    const { container } = render(<CityPlanner />);

    // Assert: the pair of repairs that only help together, and a lamp at its price.
    expect(await screen.findByText(/live planning service is offline/)).toHaveTextContent(/20\d\d/);
    expect(screen.getByText(/Chosen: 2 repairs, .*Typical cost \$8,872/)).toBeInTheDocument();
    const lamps = () => container.querySelectorAll('[style*="--at"][data-lit]');
    expect(lamps()).toHaveLength(1);

    setBudget(8800);
    expect(await screen.findByText(/selected no repairs at \$8,800/)).toBeInTheDocument();
    expect(lamps()).toHaveLength(0);
    expect(await axeViolations(container)).toEqual([]);
  });

  it("does not blame the budget when the service chooses no repairs", async () => {
    const none = cityPlan(10_000, [], 0);
    fetchMock.mockImplementation(async (url: string) =>
      url.includes("/routing/") ? answer(url) : new Response(JSON.stringify({ data: none })),
    );
    render(<CityPlanner />);

    expect(await screen.findByText(/The planner selected no repairs/)).toBeVisible();
    expect(screen.queryByText(/improves modeled access fits/)).not.toBeInTheDocument();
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
  it("adds the prices the service gives each repair", () => {
    expect(repairsCost(TWO.network, ["r0", "r1"])).toEqual({
      low: 4400,
      typical: 8872,
      high: 50_000,
    });
    expect(repairsCost(TWO.network, [])).toEqual({ low: 0, typical: 0, high: 0 });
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

it("uses the same equity setting for the city plan and before/after route", async () => {
  await renderPlanner();
  const toggle = screen.getByRole("switch", { name: /prioritize repairs/i });
  expect(toggle).toBeChecked();

  await userEvent.click(toggle);

  await waitFor(() => {
    const requests = fetchMock.mock.calls.map(([url]) => String(url));
    expect(
      requests.some(
        (url) => url.includes("/planning/plans") && url.includes("equity_weighting=false"),
      ),
    ).toBe(true);
    expect(
      requests.some(
        (url) => url.includes("/routing/city-analysis") && url.includes("equity_weighting=false"),
      ),
    ).toBe(true);
  });
});
