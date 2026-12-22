import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { Slider } from "./Slider";

function slider(value: number, onChange: (value: number) => void = () => {}) {
  return (
    <>
      <label htmlFor="dimmer">Repair budget</label>
      <Slider
        id="dimmer"
        value={value}
        max={100}
        step={10}
        valueText={`$${value}`}
        lampsAt={[20, 60]}
        onChange={onChange}
      />
    </>
  );
}

test("is a labelled range input that says its value and reports a change as a number", () => {
  const onChange = vi.fn();
  render(slider(20, onChange));

  const input = screen.getByRole("slider", { name: "Repair budget" });
  fireEvent.change(input, { target: { value: "70" } });

  expect(input).toHaveAttribute("aria-valuetext", "$20");
  expect(onChange).toHaveBeenCalledExactlyOnceWith(70);
});

test("lights the lamps the value has reached, and puts them out on the way back", () => {
  const { container, rerender } = render(slider(0));
  const lit = () =>
    [...container.querySelectorAll('[style*="--at"]')].map((lamp) => lamp.hasAttribute("data-lit"));
  expect(lit()).toEqual([false, false]);

  rerender(slider(20));
  expect(lit()).toEqual([true, false]);
  rerender(slider(100));
  expect(lit()).toEqual([true, true]);
  rerender(slider(10));
  expect(lit()).toEqual([false, false]);
});
