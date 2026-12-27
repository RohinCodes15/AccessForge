import { describe, expect, it } from "vitest";
import type { StreetRouteAnalysis } from "./routing-api";
import {
  EXAMPLE_QUESTIONS,
  askServiceMessage,
  buildAskRouteAnswer,
  parseRouteQuestion,
  resolveRouteQuestion,
} from "./ask-route";

const SAMPLE_ANALYSIS: StreetRouteAnalysis = {
  snapshot_id: "snap-1234567890",
  origin: { node_id: "n1", coordinates: [-87.6403, 41.8787], snap_distance_m: 18 },
  destination: { node_id: "n2", coordinates: [-87.6213, 41.8946], snap_distance_m: 74 },
  recommended_repair_ids: ["r1"],
  current: {
    status: "uncertain",
    reason: null,
    generalized_cost: 2400,
    distance_m: 2310,
    node_ids: ["n1", "n2"],
    edge_ids: ["e1"],
    geometry: null,
    barriers_on_route: [
      {
        id: "b1",
        edge_id: "e1",
        node_id: null,
        type: "missing_curb_ramp",
        severity: 4,
        verified: false,
        blocks_profile: true,
      },
    ],
    barriers_avoided: [
      {
        id: "b2",
        edge_id: "e2",
        node_id: null,
        type: "obstruction",
        severity: 3,
        verified: true,
        blocks_profile: true,
      },
    ],
  },
  after_repairs: {
    status: "accessible",
    reason: null,
    generalized_cost: 2200,
    distance_m: 2250,
    node_ids: ["n1", "n2"],
    edge_ids: ["e1"],
    geometry: null,
    barriers_on_route: [],
    barriers_avoided: [],
  },
};

describe("parseRouteQuestion", () => {
  it("parses natural wheelchair route questions", () => {
    const parsed = parseRouteQuestion(
      "Can I get from Union Station to Northwestern hospital in a wheelchair?",
    );
    expect(parsed).toEqual({
      raw: "Can I get from Union Station to Northwestern hospital in a wheelchair?",
      originText: "Union Station",
      destinationText: "Northwestern hospital",
      profile: "wheelchair",
      profileInferred: false,
    });
  });

  it("detects low-vision, pedestrian, and inferred wheelchair profiles", () => {
    expect(
      parseRouteQuestion("Route from Fremont BART to Washington Health with a white cane"),
    ).toMatchObject({
      originText: "Fremont BART",
      destinationText: "Washington Health",
      profile: "low_vision",
      profileInferred: false,
    });

    expect(
      parseRouteQuestion("Walk from King Street Station to Harborview Medical Center"),
    ).toMatchObject({
      originText: "King Street Station",
      destinationText: "Harborview Medical Center",
      profile: "pedestrian",
      profileInferred: false,
    });

    expect(parseRouteQuestion("between Fremont BART and Washington Health")).toMatchObject({
      originText: "Fremont BART",
      destinationText: "Washington Health",
      profile: "wheelchair",
      profileInferred: true,
    });
  });
});

describe("resolveRouteQuestion", () => {
  it("resolves a Chicago question to places inside the city's street network", () => {
    const resolved = resolveRouteQuestion(
      "Can I get from Damen & Jackson to the CORE Center in a wheelchair?",
    );
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    expect(resolved.citySlug).toBe("chicago");
    expect(resolved.dataset).toBe("city:chicago");
    expect(resolved.origin.name).toBe("Damen & Jackson");
    expect(resolved.destination.name).toBe("Ruth M. Rothstein CORE Center");
  });

  it("resolves every example question to one city", () => {
    for (const example of EXAMPLE_QUESTIONS) {
      expect(resolveRouteQuestion(example), example).toMatchObject({ ok: true });
    }
  });

  it("disambiguates Union Station to Washington, DC when paired with GW Hospital", () => {
    const resolved = resolveRouteQuestion(
      "Can I get from Union Station to GW Hospital in a wheelchair?",
    );
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    expect(resolved.citySlug).toBe("dc");
    expect(resolved.origin.name).toBe("Washington Union Station");
    expect(resolved.destination.name).toBe("The George Washington University Hospital");
  });

  it("returns clear errors for empty, unparseable, unknown, and cross-city questions", () => {
    expect(resolveRouteQuestion("   ")).toMatchObject({ ok: false, reason: "empty" });
    expect(resolveRouteQuestion("hello there")).toMatchObject({
      ok: false,
      reason: "unparseable",
    });
    expect(resolveRouteQuestion("from Atlantis to Washington Health")).toMatchObject({
      ok: false,
      reason: "origin_not_found",
    });
    expect(
      resolveRouteQuestion("from Fremont BART to Harborview Medical Center in a wheelchair"),
    ).toMatchObject({
      ok: false,
      reason: "different_cities",
    });
  });
});

describe("buildAskRouteAnswer", () => {
  it("formats status, barriers, after-repairs summary, and mandatory caveats", () => {
    const resolved = resolveRouteQuestion(
      "Can I get from Damen & Jackson to the CORE Center in a wheelchair?",
    );
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;

    const answer = buildAskRouteAnswer(resolved, SAMPLE_ANALYSIS);
    expect(answer.status).toBe("uncertain");
    expect(answer.headline).toContain("unverified barriers");
    expect(answer.afterRepairsSummary).toContain("2,250 m");
    expect(answer.barriers).toHaveLength(2);
    expect(answer.barriers[0]).toMatchObject({ id: "b1", role: "on_route", verified: false });
    expect(answer.barriers[1]).toMatchObject({ id: "b2", role: "avoided", verified: true });
    expect(answer.caveats.some((c) => c.includes("Modeled estimate only"))).toBe(true);
    expect(answer.caveats.some((c) => c.includes("not been verified on site"))).toBe(true);
    expect(answer.caveats.some((c) => c.includes("snapped 74 m"))).toBe(true);
  });
});

describe("askServiceMessage", () => {
  const outage = "The route service could not complete this check. Please try again.";

  it("explains that a city without a live network cannot answer yet", () => {
    expect(askServiceMessage("seattle", "Seattle, WA", outage)).toMatch(
      /not available for Seattle, WA yet.*Chicago/,
    );
  });

  it("keeps the service's own message for other cities and other errors", () => {
    expect(askServiceMessage("chicago", "Chicago, IL", outage)).toBe(outage);
    expect(askServiceMessage("seattle", "Seattle, WA", "Too many route checks.")).toBe(
      "Too many route checks.",
    );
  });
});
