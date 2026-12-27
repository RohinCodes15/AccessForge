import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ChicagoTrip } from "./ChicagoTrip";

it("shows the blocked trip and compares the repaired route with its detour", () => {
  render(<ChicagoTrip />);
  const status = screen.getByRole("status");
  expect(status).toHaveTextContent("Blocked within 800 m");
  expect(status).toHaveTextContent("1,195 m");
  fireEvent.click(screen.getByRole("button", { name: "After planned repairs" }));
  expect(status).toHaveTextContent("Open within 800 m");
  expect(status).toHaveTextContent("475 m");
  expect(status).toHaveTextContent("719 m and about 12 min saved");
});
