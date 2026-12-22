import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import OverviewPage from "@/app/page";
import { CITIES } from "@/lib/cities";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push }) }));

const box = () => screen.getByRole("searchbox", { name: "Find your city" });
const signs = () =>
  screen
    .getAllByRole("link")
    .filter((link) => link.getAttribute("href")?.startsWith("/city/"))
    // jsdom loads no stylesheet, so read the class that hides an arm.
    .filter((link) => !link.closest(".invisible"))
    .map((link) => link.getAttribute("href"));

/** The city standing behind the headline. */
const lit = () =>
  signs().filter((href) =>
    screen
      .getAllByRole("link")
      .find((link) => link.getAttribute("href") === href)
      ?.closest("[data-lit]"),
  );

beforeEach(() => {
  push.mockClear();
  render(<OverviewPage />);
});

describe("Choosing a city on the home page", () => {
  it("links to all registered cities before anything is typed", () => {
    expect(signs()).toEqual(CITIES.map(({ slug }) => `/city/${slug}`));
    expect(screen.getByRole("link", { name: /Fremont, CA/ })).toHaveTextContent(
      /\d+\s*barriers mapped/,
    );
  });

  it.each([
    ["dc", "/city/dc"],
    ["Washington, D.C.", "/city/dc"],
    ["seat", "/city/seattle"],
    ["fremont ca", "/city/fremont"],
    ["Union Station", "/city/dc"],
  ])("opens the city for %s", async (text, href) => {
    await userEvent.type(box(), `${text}{Enter}`);

    expect(signs()).toEqual([href]);
    expect(push).toHaveBeenCalledExactlyOnceWith(href);
  });

  it("names the city a place is in", async () => {
    await userEvent.type(box(), "harborview");

    expect(screen.getByText("Harborview Medical Center is in Seattle, WA.")).toBeInTheDocument();
  });

  it("asks people to pick when several cities match", async () => {
    await userEvent.type(box(), "washington{Enter}");

    expect(signs()).toEqual(["/city/dc", "/city/seattle"]);
    expect(push).not.toHaveBeenCalled();
  });

  it("keeps every city card when no name matches, and says how to go on", async () => {
    await userEvent.type(box(), "Boston{Enter}");

    expect(signs()).toEqual(CITIES.map(({ slug }) => `/city/${slug}`));
    expect(
      screen.getByText("No city or place matches that name. Check the spelling or choose a card."),
    ).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("never says how many cities there are", async () => {
    const search = box().closest("section")!;
    const counts = /\b(only|\d+|one|two|three) (cit(y|ies)|available)|available cities|covers/i;

    for (const text of ["", "s", "washington", "Boston"]) {
      await userEvent.clear(box());
      if (text) await userEvent.type(box(), text);
      expect(search).not.toHaveTextContent(counts);
    }
  });

  it("offers suggestions that the arrow keys walk through and Enter opens", async () => {
    await userEvent.type(box(), "washington");
    const options = within(screen.getByRole("listbox")).getAllByRole("option");

    await userEvent.keyboard("{ArrowDown}{ArrowDown}");

    expect(options[1]).toHaveAttribute("aria-selected", "true");
    expect(box()).toHaveAttribute("aria-activedescendant", options[1]!.id);
    await userEvent.keyboard("{Enter}");
    expect(push).toHaveBeenCalledExactlyOnceWith("/city/seattle");
  });

  it("opens the city of a clicked suggestion", async () => {
    await userEvent.type(box(), "harborview");

    await userEvent.click(screen.getByRole("option", { name: /Harborview Medical Center/ }));

    expect(push).toHaveBeenCalledExactlyOnceWith("/city/seattle");
  });

  it("closes the suggestions on Escape and keeps what was typed", async () => {
    await userEvent.type(box(), "sea");

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(box()).toHaveValue("sea");
  });

  it("raises the city of the card someone points at", () => {
    expect(lit()).toEqual(["/city/seattle"]);

    fireEvent.pointerEnter(screen.getByRole("link", { name: /Washington, DC/ }), {
      pointerType: "mouse",
    });

    expect(lit()).toEqual(["/city/dc"]);
  });

  it("raises the only city that matches what is typed", async () => {
    await userEvent.type(box(), "fremont");

    expect(lit()).toEqual(["/city/fremont"]);
  });
});
