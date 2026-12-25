import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { axeViolations } from "@/test/axe";
import { Lifecycle } from "./Lifecycle";

const STAGES = ["Pending", "Verified", "Repair planned", "Repair completed", "Resolved"];

it.each([
  ["unverified", "0", "Pending"],
  ["repair_planned", "2", "Repair planned"],
  ["resolved", "4", "Resolved"],
] as const)("stands the report at its stored stage: %s", (state, index, label) => {
  render(<Lifecycle current={state} />);

  expect(screen.getByTestId("verification-token")).toHaveAttribute("data-stage-index", index);
  expect(screen.getByText(label).closest("li")).toHaveAttribute("aria-current", "step");
  STAGES.forEach((stage) => expect(screen.getByText(stage)).toBeVisible());
  // Nothing to press, so nothing that could seem to change the verification.
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

it("moves the same report from stage to stage, so it goes on from where it is", () => {
  const { rerender } = render(<Lifecycle current="unverified" />);
  const token = screen.getByTestId("verification-token");

  rerender(<Lifecycle current="repair_planned" />);

  expect(screen.getByTestId("verification-token")).toBe(token);
  expect(token).toHaveAttribute("data-stage-index", "2");
});

it("shows only the stages when no record is chosen", () => {
  render(<Lifecycle />);

  expect(screen.queryByTestId("verification-token")).not.toBeInTheDocument();
  expect(screen.getAllByRole("listitem")).toHaveLength(STAGES.length);
});

it("leaves a rejected report at the first stage and says so", () => {
  render(<Lifecycle current="rejected" />);

  expect(screen.getByTestId("verification-token")).toHaveAttribute("data-stage-index", "0");
  expect(screen.getByText(/Rejected by a reviewer/)).toBeVisible();
});

it("lists reports by stage without moving the report", async () => {
  const user = userEvent.setup();
  const [onFilter, onOpen] = [vi.fn(), vi.fn()];
  const { container, rerender } = render(
    <Lifecycle current="confirmed" filter="all" onFilter={onFilter} onOpen={onOpen} />,
  );
  const stages = screen.getByRole("group", { name: "List reports by stage" });

  await user.click(within(stages).getByRole("button", { name: "Resolved" }));
  expect(onFilter).toHaveBeenLastCalledWith("resolved");
  expect(screen.getByTestId("verification-token")).toHaveAttribute("data-stage-index", "1");

  rerender(<Lifecycle current="confirmed" filter="resolved" onFilter={onFilter} onOpen={onOpen} />);
  const pressed = within(stages).getByRole("button", { pressed: true });
  expect(pressed).toHaveAccessibleName("Resolved");
  await user.click(pressed);
  expect(onFilter).toHaveBeenLastCalledWith("all");

  await user.click(
    within(stages).getByRole("button", { name: "Open the selected report, stage: Verified" }),
  );
  expect(onOpen).toHaveBeenCalledOnce();
  expect(await axeViolations(container)).toEqual([]);
});
