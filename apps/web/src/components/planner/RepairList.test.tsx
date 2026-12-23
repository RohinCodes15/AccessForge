import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { cityPlan } from "@/test/city-plan";
import { RepairList } from "./RepairList";

const { network } = cityPlan(0, [], 0);

it.each([
  ["barriers without a priced repair", network.barriers, /have no priced repair/],
  ["no barriers", [], /No recorded barrier blocks wheelchair users/],
])("says why there is nothing to choose on a network with %s", (_, barriers, text) => {
  render(<RepairList network={{ ...network, barriers, repairs: [] }} plan={null} dollars={0} />);

  expect(screen.getByText(text)).toBeInTheDocument();
});

it("links each repair's price to where it was published", () => {
  const url = "https://example.gov/prices.pdf";
  const sources = [
    { tier: "typical", name: "County price list, $170 each", url },
    { tier: "typical", name: "County price list, $6,375 each", url },
    { tier: "low", name: "County price list, $100 before multipliers", url },
  ];
  const repairs = network.repairs.map((repair) => ({ ...repair, cost_sources: sources }));

  render(<RepairList network={{ ...network, repairs }} plan={null} dollars={0} />);

  const rowLinks = screen.getAllByRole("link", { name: /Price source for/ });
  expect(rowLinks).toHaveLength(repairs.length);
  expect(rowLinks[0]).toHaveAttribute("href", url);
  for (const { name } of sources) {
    expect(screen.getByRole("link", { name })).toHaveAttribute("href", url);
  }
});
