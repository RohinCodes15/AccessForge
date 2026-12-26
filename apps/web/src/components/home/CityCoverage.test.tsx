import { existsSync } from "node:fs";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CITIES, type City } from "@/lib/cities";
import { axeViolations } from "@/test/axe";
import { CityCoverage } from "./CityCoverage";

const city = (slug: string, name: string, citywide?: City["citywide"]): City => ({
  slug,
  name,
  citywide,
  source: citywide ? "project_sidewalk" : "open_map_data",
  center: { lng: -87.67, lat: 41.87 },
  barrierCount: 601,
  hasPlan: false,
  places: [],
});
const ALMA = city("alma", "Alma, IL", {
  labels: 1200,
  barriers: 1050,
  mappedPercent: 12,
  retrieved: "2026-12-22T17:47:45Z",
});
const BERN = city("bern", "Bern, IN", {
  labels: 34,
  barriers: 20,
  mappedPercent: 99,
  retrieved: "2026-12-23T17:47:45Z",
});
const CORK = city("cork", "Cork, CA");

describe("CityCoverage", () => {
  it("adds up every city's labels and dates the oldest count", () => {
    render(<CityCoverage cities={[ALMA, BERN, CORK]} />);

    expect(screen.getByText("1,234")).toBeInTheDocument();
    expect(screen.getByText(/Counted December 22, 2026/)).toBeInTheDocument();
  });

  it("gives each city a card with its barriers and the share that is mapped", () => {
    render(<CityCoverage cities={[ALMA]} />);

    const card = screen.getByRole("link", { name: /^Alma, IL/ });
    expect(card).toHaveAttribute("href", "/city/alma");
    expect(card).toHaveTextContent(/1,050 barrier labels citywide/);
    expect(card).toHaveTextContent(/12% of streets mapped/);
    expect(card).toHaveTextContent(/601 on the AccessForge map/);
  });

  it("has a landmark for every city", () => {
    for (const { slug } of CITIES)
      expect(existsSync(`public/pictures/city-${slug}.webp`), slug).toBe(true);
  });

  it("shows no percent and no total where nobody has counted", () => {
    render(<CityCoverage cities={[CORK]} />);

    expect(screen.getByRole("link", { name: /^Cork, CA/ })).toHaveTextContent(
      /No citywide count yet/,
    );
    expect(screen.queryByText(/%/)).not.toBeInTheDocument();
    expect(screen.queryByText(/sidewalk labels made by/)).not.toBeInTheDocument();
  });

  it("lights a city on the map while its card is pointed at or focused", () => {
    const { container } = render(<CityCoverage cities={[ALMA]} />);
    const isLit = () => container.querySelector("text.fill-lamp-hot") !== null;
    const card = screen.getByRole("link", { name: /^Alma, IL/ });
    expect(isLit()).toBe(false);

    fireEvent.focus(card);
    expect(isLit()).toBe(true);
    fireEvent.blur(card);
    expect(isLit()).toBe(false);
  });

  it("lists every real city both on the map and as a card, with no axe violations", async () => {
    const { container } = render(
      <main>
        <CityCoverage cities={CITIES} />
      </main>,
    );

    const map = screen.getByRole("img", { name: /^Map of the United States/ });
    const cards = within(screen.getByRole("list")).getAllByRole("link");
    expect(cards.map((card) => card.getAttribute("href"))).toEqual(
      CITIES.map(({ slug }) => `/city/${slug}`),
    );
    for (const { name } of CITIES) expect(map).toHaveAccessibleName(expect.stringContaining(name));
    expect(await axeViolations(container)).toEqual([]);
  });
});
