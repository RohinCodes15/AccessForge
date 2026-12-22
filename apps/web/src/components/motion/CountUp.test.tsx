import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { CountUp } from "./CountUp";

describe("CountUp", () => {
  test("gives assistive tech the final value before any counting happens", () => {
    // Arrange & Act: jsdom never reports the number as in view, so it stays at its start.
    const { container } = render(<CountUp value={1234} />);

    // Assert
    expect(screen.getByText("1,234")).toHaveClass("sr-only");
    const digits = container.querySelectorAll("[data-digit]");
    expect(digits).toHaveLength(4);
    for (const digit of digits) expect(digit.closest("[aria-hidden='true']")).not.toBeNull();
  });

  test("uses the supplied format for the final value", () => {
    // Arrange & Act
    render(<CountUp value={42} format={(value) => `${Math.round(value)}%`} />);

    // Assert
    expect(screen.getByText("42%")).toHaveClass("sr-only");
  });
});
