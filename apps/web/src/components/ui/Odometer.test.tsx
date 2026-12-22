import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { Odometer } from "./Odometer";
import { Skeleton, SkeletonRows } from "./Skeleton";

it("reads as one plain number while its digits roll out of sight of screen readers", () => {
  const { container } = render(<Odometer text="$8,971" />);

  expect(screen.getByText("$8,971")).toHaveClass("sr-only");
  const digits = [...container.querySelectorAll<HTMLElement>(".af-digit")];
  expect(digits.map((digit) => digit.style.getPropertyValue("--digit"))).toEqual([
    "8",
    "9",
    "7",
    "1",
  ]);
  expect(digits.every((digit) => digit.closest("[aria-hidden]"))).toBe(true);
});

it("keeps the ones column in place as the number grows", () => {
  const { container, rerender } = render(<Odometer text="9" />);
  const ones = container.querySelector(".af-digit");

  rerender(<Odometer text="10" />);

  expect([...container.querySelectorAll(".af-digit")].at(-1)).toBe(ones);
});

it("announces what is loading and hides the shimmer", () => {
  render(
    <>
      <Skeleton label="Loading map…" />
      <SkeletonRows label="Loading reports…" rows={3} />
    </>,
  );

  const [map, reports] = screen.getAllByRole("status");
  expect(map).toHaveTextContent("Loading map…");
  expect(reports).toHaveTextContent("Loading reports…");
  expect(reports!.querySelectorAll("[aria-hidden] , .af-skeleton")).toHaveLength(3);
});
