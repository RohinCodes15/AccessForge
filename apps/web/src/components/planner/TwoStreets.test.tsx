import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Plan } from "@/lib/planning-api";
import type { RouteImpact } from "@/lib/routing-api";
import { axeViolations } from "@/test/axe";
import corridor from "@/test/corridor-plan.json";
import { TwoStreets } from "./TwoStreets";
import { twoStreets } from "./two-streets";

const OPENED: RouteImpact = {
  profile_id: "wheelchair",
  origin_id: "home",
  destination_id: "clinic",
  modeled_reach_before: 0,
  modeled_reach_after: 1,
  contributing_repair_ids: ["r0", "r1"],
};
const withImpacts = (impacts: Readonly<Record<string, readonly RouteImpact[]>>): Plan => {
  const plan = corridor as unknown as Plan;
  return {
    ...plan,
    plans: plan.plans.map((item) => ({ ...item, route_impacts: impacts[item.method] })),
  };
};
const COMPARED = withImpacts({ exhaustive: [OPENED], B3: [] });

describe("twoStreets", () => {
  it("finds the trip that only repairs chosen together open", () => {
    const streets = twoStreets(COMPARED)!;

    expect(streets.together.lane.end).toBe("arrives");
    expect(streets.together.lane.marks.map(({ kind }) => kind)).toEqual(["repaired", "repaired"]);
    expect(streets.oneAtATime.lane.end).toBe("blocked");
    expect(streets.oneAtATime.lane.marks.map(({ kind }) => kind)).toEqual(["blocking", "blocking"]);
  });

  it("shows nothing when both ways open the trip", () => {
    expect(twoStreets(withImpacts({ exhaustive: [OPENED], B3: [OPENED] }))).toBeNull();
  });

  it("shows nothing for a city, where the service ranks one repair at a time only", () => {
    const only = COMPARED.plans.filter(({ method }) => method === "B3");

    expect(twoStreets({ ...COMPARED, plans: only })).toBeNull();
  });

  it("shows nothing when the service does not report trips", () => {
    expect(twoStreets(withImpacts({ exhaustive: [OPENED] }))).toBeNull();
  });
});

it("says in words what each street shows, and plays both again", async () => {
  const { container } = render(<TwoStreets plan={COMPARED} />);

  expect(screen.getByRole("heading", { name: /One repair at a time/ })).toHaveTextContent(
    "still blocked",
  );
  expect(screen.getByText(/It funds nothing/)).toBeVisible();
  expect(screen.getByText(/It funds Repair 1, Repair 2 as a group/)).toBeVisible();
  expect(screen.getByText(/made-up network/)).toBeVisible();
  const [before] = container.querySelectorAll(".af-travel");
  await userEvent.click(screen.getByRole("button", { name: "Play both trips again" }));

  expect(before).not.toBeInTheDocument();
  expect(await axeViolations(container)).toEqual([]);
});
