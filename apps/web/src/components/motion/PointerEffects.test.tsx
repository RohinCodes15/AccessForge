import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { PointerEffects } from "./PointerEffects";

function renderPage() {
  render(
    <>
      <PointerEffects />
      <button className="af-button-primary">Save</button>
      <article className="af-tilt">Card</article>
    </>,
  );
  const [button, card] = [screen.getByRole("button"), screen.getByRole("article")];
  for (const element of [button, card])
    vi.spyOn(element, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 100, 200, 50));
  return { button, card };
}
const move = (target: Element, clientX: number, clientY: number, pointerType = "mouse") =>
  fireEvent.pointerMove(target, { clientX, clientY, pointerType });
const pullOf = (element: HTMLElement) =>
  ["--pull-x", "--pull-y"].map((name) => parseFloat(element.style.getPropertyValue(name)));

test("pulls a primary button a little toward the pointer and lets it go", async () => {
  const { button, card } = renderPage();

  move(button, 220, 125);
  await waitFor(() => expect(pullOf(button)[0]).toBeCloseTo(4.4));
  expect(pullOf(button)[1]).toBe(0);

  move(card, 200, 125);
  await waitFor(() => expect(button.style.getPropertyValue("--pull-x")).toBe(""));
});

test("never pulls or leans further than a little, even when a scroll moved the element away", async () => {
  const { button, card } = renderPage();

  move(button, 900, -3000);
  await waitFor(() => expect(pullOf(button)).toEqual([10, -5.5]));

  move(card, 900, -3000);
  await waitFor(() => expect(card.style.getPropertyValue("--tilt-x")).toBe("7deg"));
  expect(card.style.getPropertyValue("--tilt-y")).toBe("7deg");
});

test("does nothing for a finger", async () => {
  const { button } = renderPage();

  move(button, 220, 125, "touch");
  await new Promise((resolve) => requestAnimationFrame(resolve));

  expect(button.getAttribute("style")).toBeNull();
});
