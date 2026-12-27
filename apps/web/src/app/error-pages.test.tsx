import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { axeViolations } from "@/test/axe";
import PageError from "./error";
import NotFound from "./not-found";

afterEach(() => vi.restoreAllMocks());

test("a page that fails says so, logs the reason, and Retry loads it again", async () => {
  // Arrange
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const retry = vi.fn();
  const failure = new Error("broken");
  const { container } = render(<PageError error={failure} retry={retry} />);

  // Act
  await userEvent.click(screen.getByRole("button", { name: "Retry" }));

  // Assert
  expect(screen.getByRole("alert")).toHaveTextContent("This page stopped working");
  expect(retry).toHaveBeenCalledOnce();
  expect(logged).toHaveBeenCalledWith("A page stopped working", failure);
  expect(await axeViolations(container)).toEqual([]);
});

test("a missing page points to the overview and the maps", async () => {
  const { container } = render(<NotFound />);

  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("not on our map");
  expect(screen.getByRole("link", { name: "Go to the overview" })).toHaveAttribute("href", "/");
  expect(await axeViolations(container)).toEqual([]);
});

test.each([
  ["missing", <NotFound key="missing" />],
  ["failed", <PageError key="failed" error={new Error("broken")} retry={() => {}} />],
])(
  "the screen for a %s page starts at the top, wherever the last page stood",
  (_name, screenShown) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    document.documentElement.scrollTop = 500;

    render(screenShown);

    expect(document.documentElement.scrollTop).toBe(0);
  },
);
