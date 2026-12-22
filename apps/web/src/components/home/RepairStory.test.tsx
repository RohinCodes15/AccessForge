import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import { RepairStory } from "./RepairStory";

describe("RepairStory", () => {
  test("starts on today's blocked trip and says it is an illustration", () => {
    // Arrange & Act
    render(<RepairStory />);

    // Assert
    expect(screen.getByRole("radio", { name: "Today" })).toBeChecked();
    expect(screen.getByRole("img", { name: /blocked at the first corner/i })).toBeInTheDocument();
    expect(screen.getByText(/illustration, not a map or a real result/i)).toBeInTheDocument();
  });

  test("draws the figure without loose text that reads as stray labels", () => {
    // Arrange & Act
    render(<RepairStory />);

    // Assert
    expect(screen.getByRole("img", { name: /blocked at the first corner/i }).textContent).toBe("");
  });

  test("explains that one repair alone opens nothing", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<RepairStory />);

    // Act
    await user.click(screen.getByRole("radio", { name: "Fix one corner" }));

    // Assert
    expect(screen.getByRole("img", { name: /still blocked at the second corner/i })).toBeVisible();
    const step = screen.getByRole("heading", { name: "Fix one corner" }).closest("li");
    expect(step).toHaveAttribute("aria-current", "step");
    expect(step).toHaveTextContent(/scores this repair as zero/i);
  });

  test("opens the whole trip when both repairs are funded together", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<RepairStory />);

    // Act
    await user.click(screen.getByRole("radio", { name: "Fix both corners" }));

    // Assert
    expect(screen.getByRole("img", { name: /whole trip is open/i })).toBeVisible();
  });

  test("moves between scenarios with the arrow keys", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<RepairStory />);
    await user.click(screen.getByRole("radio", { name: "Today" }));

    // Act
    await user.keyboard("{ArrowRight}");

    // Assert
    expect(screen.getByRole("radio", { name: "Fix one corner" })).toBeChecked();
  });

  test("counts what is spent and what it opens", async () => {
    // Arrange
    const user = userEvent.setup();
    render(<RepairStory />);
    const figure = (term: RegExp) => screen.getByText(term).closest("div")!;

    // Act
    await user.click(screen.getByRole("radio", { name: "Fix one corner" }));

    // Assert
    expect(figure(/spent on ramps/)).toHaveTextContent("$4,436");
    expect(figure(/trips opened/)).toHaveTextContent("0");

    // Act
    await user.click(screen.getByRole("radio", { name: "Fix both corners" }));

    // Assert
    expect(figure(/spent on ramps/)).toHaveTextContent("$8,872");
    expect(figure(/trip opened/)).toHaveTextContent("1");
  });
});
