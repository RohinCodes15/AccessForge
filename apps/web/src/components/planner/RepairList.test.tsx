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
