import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { DATA_SOURCES } from "@/lib/credits";
import { axeViolations } from "@/test/axe";
import CreditsPage from "./page";

test("credits every data source with its license and has no detectable axe violations", async () => {
  const { container } = render(<CreditsPage />);

  for (const { name, by, license } of DATA_SOURCES) {
    const card = screen.getByRole("link", { name }).closest("article");
    expect(card).toHaveTextContent(by);
    expect(card).toHaveTextContent(license.name);
  }
  expect(screen.getAllByText("© OpenStreetMap contributors").length).toBeGreaterThan(0);
  expect(await axeViolations(container)).toEqual([]);
});
