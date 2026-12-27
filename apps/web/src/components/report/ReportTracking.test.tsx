import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { ReportTracking } from "./ReportTracking";

const id = "9b647da6-eae7-47f5-9e14-e5331217cffa";
afterEach(() => vi.unstubAllGlobals());

it("looks up only the bookmarked report and refreshes its status", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ data: { id, state: "unverified" } }))
    .mockResolvedValueOnce(Response.json({ data: { id, state: "resolved" } }));
  vi.stubGlobal("fetch", fetch);
  render(<ReportTracking id={id} />);
  expect(screen.getByRole("status")).toHaveTextContent("Loading report status");
  expect(await screen.findByRole("heading", { name: "Pending" })).toBeVisible();
  await userEvent.setup().click(screen.getByRole("button", { name: "Refresh status" }));
  expect(await screen.findByRole("heading", { name: "Resolved" })).toBeVisible();
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    `/api/reports/${id}`,
    `/api/reports/${id}`,
  ]);
});

it.each([undefined, "unrecognized"])("shows unavailable for API state %s", async (state) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ data: { id, state } })));
  render(<ReportTracking id={id} />);
  expect(await screen.findByRole("heading", { name: "Status unavailable" })).toBeVisible();
});

it("reports a missing record and never displays another report's verification", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(Response.json({ data: { id: "another-report", state: "confirmed" } })),
  );
  render(<ReportTracking id={id} />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Report not found.");
  await userEvent.setup().click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not confirm");
  expect(screen.queryByRole("heading", { name: "Verified" })).toBeNull();
});

const answers = (...reports: readonly object[]) => {
  const fetch = vi.fn();
  reports.forEach((report) =>
    fetch.mockResolvedValueOnce(Response.json({ data: { id, ...report } })),
  );
  vi.stubGlobal("fetch", fetch);
};

it("draws the kind of barrier at its stored stage, and says that it is only a drawing", async () => {
  answers({ type: "missing_curb_ramp", state: "repair_completed" });
  render(<ReportTracking id={id} />);

  const figure = await screen.findByRole("figure");
  expect(figure).toHaveTextContent("Nobody has checked it yet.");
  expect(figure).toHaveTextContent("not of this place");
  // The picture would be read out with every new status.
  expect(screen.getByRole("status")).not.toContainElement(figure);
});

it("keeps the drawing while the status is checked again, so it can play on from there", async () => {
  answers({ type: "obstruction", state: "unverified" }, { type: "obstruction", state: "resolved" });
  render(<ReportTracking id={id} />);
  const canvas = (await screen.findByRole("figure")).querySelector("canvas");

  await userEvent.setup().click(screen.getByRole("button", { name: "Refresh status" }));

  expect(await screen.findByText("Repaired, and checked.")).toBeVisible();
  expect(screen.getByRole("figure").querySelector("canvas")).toBe(canvas);
});

it("tells the status anew when it has not changed, so a refresh is never silent", async () => {
  answers(
    { type: "obstruction", state: "unverified" },
    { type: "obstruction", state: "unverified" },
  );
  render(<ReportTracking id={id} />);
  const before = await screen.findByRole("heading", { name: "Pending" });

  await userEvent.setup().click(screen.getByRole("button", { name: "Refresh status" }));

  await waitFor(() => expect(before).not.toBeInTheDocument());
  expect(screen.getByRole("heading", { name: "Pending" })).toBeVisible();
});

it("takes the drawing away when the new status cannot be loaded", async () => {
  answers({ type: "obstruction", state: "confirmed" });
  render(<ReportTracking id={id} />);
  await screen.findByRole("figure");

  await userEvent.setup().click(screen.getByRole("button", { name: "Refresh status" }));

  expect(await screen.findByRole("alert")).toBeVisible();
  expect(screen.queryByRole("figure")).toBeNull();
  expect(screen.queryByRole("heading", { name: "Verified" })).toBeNull();
});

it.each([
  { state: "confirmed" },
  { type: "a new kind", state: "confirmed" },
  { type: "obstruction", state: "rejected" },
  { type: "obstruction", state: "unrecognized" },
])("draws nothing for %o", async (report) => {
  answers(report);
  render(<ReportTracking id={id} />);

  expect(await screen.findByRole("heading", { level: 2 })).toBeVisible();
  expect(screen.queryByRole("figure")).toBeNull();
});
