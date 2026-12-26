import { existsSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { BARRIER_TYPES } from "@/lib/barriers";
import { SeverityPicture } from "./SeverityPicture";

it("waits until both the kind and the severity are chosen", () => {
  const { container, rerender } = render(<SeverityPicture type="" severity="3" />);
  expect(container).toBeEmptyDOMElement();

  rerender(<SeverityPicture type="obstruction" severity="" />);
  expect(container).toBeEmptyDOMElement();
});

it("shows the chosen kind at the chosen severity, and says it is only a drawing", () => {
  const { container } = render(<SeverityPicture type="steep_slope" severity="4" />);

  expect(container.querySelector("img")).toHaveAttribute(
    "src",
    "/pictures/severity-steep_slope-4.webp",
  );
  expect(screen.getByText(/not an official definition/)).toBeVisible();
});

it("has a picture for every kind at every severity", () => {
  for (const type of BARRIER_TYPES)
    for (const level of [1, 2, 3, 4, 5])
      expect(existsSync(`public/pictures/severity-${type}-${level}.webp`)).toBe(true);
});
