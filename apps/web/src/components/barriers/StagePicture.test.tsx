import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import type { Barrier } from "@/lib/barriers";
import { StagePicture } from "./StagePicture";

const barrier = (state: Barrier["state"]) => ({ type: "obstruction", state }) as Barrier;

it("follows the stored status, and says it is a drawing", () => {
  const { container, rerender } = render(<StagePicture barrier={barrier("repair_planned")} />);
  const picture = () => container.querySelector("img")!.getAttribute("src");

  expect(picture()).toBe("/pictures/curb-obstruction-planned.webp");
  expect(screen.getByText(/The barrier is still there/)).toBeVisible();
  expect(screen.getByText(/not of this place/)).toBeVisible();

  rerender(<StagePicture barrier={barrier("repair_completed")} />);
  expect(picture()).toBe("/pictures/curb-fixed_walk-check.webp");
  expect(screen.getByText(/Nobody has checked it yet/)).toBeVisible();
});

it("shows nothing for a rejected report", () => {
  const { container } = render(<StagePicture barrier={barrier("rejected")} />);

  expect(container).toBeEmptyDOMElement();
});
