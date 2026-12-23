import { render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { savedPlan, type SavedPlans } from "@/lib/saved-plans";
import { ImpactPanel } from "./ImpactPanel";

const saved = JSON.parse(readFileSync("public/plans/dc.json", "utf8")) as SavedPlans;

describe("ImpactPanel", () => {
  it("shows who newly reaches what and links the city's report", () => {
    render(<ImpactPanel plan={savedPlan(saved, 10_000)} isUpdating={false} />);

    const reach = screen.getByRole("heading", {
      name: "New wheelchair trips (modeled)",
    }).parentElement!;
    expect(within(reach).getByText("Residents")).toBeInTheDocument();
    expect(within(reach).getByText("Transit stops")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Download report" })).toHaveAttribute(
      "href",
      "/reports/dc.pdf",
    );
  });

  it("hides the figures a plan does not have", () => {
    const plan = savedPlan(saved, 10_000);
    const without = { ...plan, plans: [{ ...plan.plans[0]!, wheelchair_impact: undefined }] };

    render(<ImpactPanel plan={without} isUpdating={false} />);

    expect(screen.queryByText("New wheelchair trips (modeled)")).not.toBeInTheDocument();
  });
});
