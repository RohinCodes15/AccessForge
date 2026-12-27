import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as routingApi from "@/lib/routing-api";
import { AskRouteBox } from "./AskRouteBox";

const MOCK_STREET_RESULT: routingApi.StreetRouteAnalysis = {
  snapshot_id: "snap-chicago-1",
  origin: { node_id: "n1", coordinates: [-87.6403, 41.8787], snap_distance_m: 14 },
  destination: { node_id: "n2", coordinates: [-87.6213, 41.8946], snap_distance_m: 22 },
  recommended_repair_ids: ["r1"],
  current: {
    status: "no_route",
    reason: "barrier",
    generalized_cost: null,
    distance_m: null,
    node_ids: [],
    edge_ids: [],
    geometry: null,
    barriers_on_route: [
      {
        id: "b-curb",
        edge_id: "e1",
        node_id: null,
        type: "missing_curb_ramp",
        severity: 5,
        verified: false,
        blocks_profile: true,
      },
    ],
    barriers_avoided: [],
  },
  after_repairs: {
    status: "accessible",
    reason: null,
    generalized_cost: 1850,
    distance_m: 1850,
    node_ids: ["n1", "n2"],
    edge_ids: ["e1"],
    geometry: null,
    barriers_on_route: [],
    barriers_avoided: [],
  },
};

describe("AskRouteBox", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("answers a natural wheelchair question with barriers and caveats", async () => {
    const fetchSpy = vi.spyOn(routingApi, "fetchStreetRoute").mockResolvedValue(MOCK_STREET_RESULT);
    const user = userEvent.setup();
    render(<AskRouteBox />);

    const input = screen.getByRole("searchbox", { name: "Ask a route question" });
    await user.type(
      input,
      "Can I get from Union Station to Northwestern hospital in a wheelchair?",
    );
    await user.click(screen.getByRole("button", { name: "Ask" }));

    expect(await screen.findByTestId("ask-route-answer")).toBeVisible();
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        dataset: "city:chicago",
        profile: "wheelchair",
      }),
      expect.any(AbortSignal),
    );

    expect(screen.getByRole("heading", { name: "No modeled route found" })).toBeVisible();
    expect(screen.getByText(/After the city's modeled repairs, a route opens/i)).toBeVisible();

    const barriers = screen.getByTestId("ask-route-barriers");
    expect(barriers).toHaveTextContent("Missing curb ramp");
    expect(barriers).toHaveTextContent("Severity 5/5");
    expect(barriers).toHaveTextContent("Unverified");
    expect(barriers).toHaveTextContent("Blocks this traveler");

    const caveats = screen.getByTestId("ask-route-caveats");
    expect(caveats).toHaveTextContent(/Modeled estimate only/i);
    expect(caveats).toHaveTextContent(/not been verified on site/i);
  });

  it("shows an accessible alert with coverage caveats when the route API reports a coverage gap", async () => {
    vi.spyOn(routingApi, "fetchStreetRoute").mockRejectedValue(
      new Error(
        "No mapped street is close enough to one of your points. Pick a point nearer a street.",
      ),
    );
    const user = userEvent.setup();
    render(<AskRouteBox />);

    await user.click(
      screen.getByRole("button", {
        name: "Can I get from Union Station to Northwestern hospital in a wheelchair?",
      }),
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Chicago Union Station");
    expect(alert).toHaveTextContent("Northwestern Memorial Hospital");
    expect(alert).toHaveTextContent("No mapped street is close enough");
    expect(alert).toHaveTextContent(/focused street box/i);
  });

  it("explains how to rephrase unparseable questions", async () => {
    const user = userEvent.setup();
    render(<AskRouteBox />);

    await user.type(screen.getByRole("searchbox", { name: "Ask a route question" }), "is it open?");
    await user.click(screen.getByRole("button", { name: "Ask" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /from \[start\] to \[destination\]/i,
    );
  });
});
