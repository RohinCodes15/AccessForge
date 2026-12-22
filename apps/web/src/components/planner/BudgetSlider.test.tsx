import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import { axeViolations } from "@/test/axe";
import { BudgetSlider } from "./BudgetSlider";

function Slider({ onChange }: { readonly onChange: (dollars: number) => void }) {
  const [dollars, setDollars] = useState(10_000);
  return (
    <BudgetSlider
      dollars={dollars}
      onChange={(next) => {
        setDollars(next);
        onChange(next);
      }}
    />
  );
}

it("moves by a real range input that speaks dollars", async () => {
  const onChange = vi.fn();
  const { container } = render(<Slider onChange={onChange} />);
  const slider = screen.getByRole("slider", { name: /Repair budget/ });
  expect(slider).toHaveAttribute("aria-valuetext", "$10,000");

  fireEvent.pointerDown(slider);
  fireEvent.change(slider, { target: { value: "4500" } });
  fireEvent.pointerUp(slider);

  expect(onChange).toHaveBeenCalledExactlyOnceWith(4500);
  expect(slider).toHaveAttribute("aria-valuetext", "$4,500");
  expect(slider).toHaveAccessibleDescription(/not local bids/);
  expect(await axeViolations(container)).toEqual([]);
});
