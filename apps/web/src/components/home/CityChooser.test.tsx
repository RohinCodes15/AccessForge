import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import OverviewPage from "@/app/page";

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

beforeEach(() => {
  push.mockClear();
  render(<OverviewPage />);
});

describe("Choosing a city on the home page", () => {
  it("links to all three cities before anything is typed", () => {
    expect(signs()).toEqual(["/city/dc", "/city/seattle", "/city/fremont"]);
    expect(screen.getByRole("link", { name: /Fremont, CA/ })).toHaveTextContent("Our pilot city");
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

  it("says which cities are covered when nothing matches", async () => {
    await userEvent.type(box(), "Boston{Enter}");

    expect(signs()).toEqual([]);
    expect(screen.getByText(/^No match\. AccessForge covers/)).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });
});
