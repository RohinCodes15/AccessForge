import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import type { TripAnalysis } from "@/lib/trips-api";
import { TripDetail } from "./TripDetail";

const id = "9b647da6-eae7-47f5-9e14-e5331217cffa";
const crossing = (node_id: string) => ({
  node_id,
  barrier_ids: [`barrier-${node_id}`],
  alone_reachable: false,
  location: `Corner ${node_id}`,
});
const open: TripAnalysis = {
  baseline_reachable: true,
  combined_reachable: true,
  length_m: 521,
  edge_ids: [],
  crossings: [],
  coverage_gap_edge_ids: [],
  attribution: [],
  coverage_note: "Widths are not evaluated.",
};
const blocked: TripAnalysis = {
  ...open,
  baseline_reachable: false,
  crossings: [crossing("a"), crossing("b")],
};
const pathless: TripAnalysis = {
  ...open,
  baseline_reachable: false,
  combined_reachable: false,
  length_m: null,
};
const RIDE_NOTE = /The street is drawn, not mapped/;

async function show(analysis: TripAnalysis | null) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      Response.json({
        data: {
          id,
          start_name: "Station",
          end_name: "Library",
          purpose: "education",
          supports: 0,
          field_nominated: false,
          created_at: "2026-11-18T12:00:00Z",
          events: [],
          analysis,
        },
      }),
    ),
  );
  const view = render(<TripDetail id={id} />);
  await screen.findByRole("heading", { name: "Station to Library" });
  return view;
}
afterEach(() => vi.unstubAllGlobals());

it("rides a trip that is open today, with no repairs to switch to", async () => {
  await show(open);

  expect(screen.getByText("This traveler gets through in the model.")).toBeVisible();
  expect(screen.getByText(RIDE_NOTE)).toBeVisible();
  expect(screen.queryByText(/kind of each barrier/)).toBeNull();
  expect(screen.queryByRole("radio")).toBeNull();
});

it("stops at the first listed crossing today, and gets through once all are fixed", async () => {
  await show(blocked);
  expect(
    screen.getByText("Missing curb ramp stops this traveler. It is the first of 2 on the way."),
  ).toBeVisible();

  await userEvent.click(screen.getByRole("radio", { name: "After repairs" }));

  expect(
    screen.getByText("This traveler gets through in the model, past 2 repairs."),
  ).toBeVisible();
  expect(screen.getByText("The current model finds no step-free connection.")).toBeVisible();
});

it("does not blame barriers, or draw a street, where the model finds no path at all", async () => {
  await show(pathless);

  expect(screen.getByText("The current model finds no step-free connection.")).toBeVisible();
  expect(screen.queryByText(/Recorded barriers/)).toBeNull();
  expect(screen.queryByText(RIDE_NOTE)).toBeNull();
});

it("shows the street of an arrival only when there is no answer it could contradict", async () => {
  const unknown = await show(null);
  expect(unknown.container.querySelector("canvas")).not.toBeNull();
  expect(screen.getByText(/Mapped trip analysis is unavailable/)).toBeVisible();
  unknown.unmount();

  const { container } = await show(pathless);

  expect(container.querySelector("canvas")).toBeNull();
});
