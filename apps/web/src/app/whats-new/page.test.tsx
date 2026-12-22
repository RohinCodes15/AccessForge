import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/layout/AppShell";
import { parsePatchNotes } from "@/lib/patch-notes";
import { parseInlineTokens, splitLead } from "@/lib/patch-notes-text";
import { axeViolations } from "@/test/axe";
import WhatsNewPage from "./page";

vi.mock("next/navigation", () => ({
  usePathname: () => "/whats-new",
  useRouter: () => ({ push: vi.fn() }),
}));

describe("WhatsNewPage", () => {
  it("renders user-facing sections from docs/PATCH_NOTES.md with no axe violations", async () => {
    const { container } = render(
      <AppShell>
        <WhatsNewPage />
      </AppShell>,
    );

    expect(screen.getByRole("heading", { level: 1, name: "What's new" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "New in December" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Why it matters" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "What still doesn't work" }),
    ).toBeInTheDocument();
    expect(await axeViolations(container)).toEqual([]);
  });

  it("links to /whats-new from the site footer", () => {
    render(
      <AppShell>
        <WhatsNewPage />
      </AppShell>,
    );

    const footer = screen.getByRole("contentinfo");
    const link = within(footer).getByRole("link", { name: "What's new" });
    expect(link).toHaveAttribute("href", "/whats-new");
  });
});

describe("patch-notes parser", () => {
  it("splits a note into its title and text, and leaves other notes whole", () => {
    expect(splitLead("**City pages:** Pick a city.")).toEqual({
      lead: "City pages",
      body: "Pick a city.",
    });
    expect(splitLead("**City pages** for three cities.")).toEqual({
      lead: null,
      body: "**City pages** for three cities.",
    });
  });

  it("parses inline bold and code tokens and markdown sections", () => {
    expect(parseInlineTokens("Adds **costs** via `cost_model.py`.")).toEqual([
      { kind: "text", value: "Adds " },
      { kind: "strong", value: "costs" },
      { kind: "text", value: " via " },
      { kind: "code", value: "cost_model.py" },
      { kind: "text", value: "." },
    ]);

    const parsed = parsePatchNotes(
      "# Release\n\nIntro line.\n\n> Notice.\n\n## Area\n- Item one\n",
    );
    expect(parsed).toEqual({
      title: "Release",
      intro: ["Intro line."],
      callout: "Notice.",
      sections: [{ heading: "Area", items: ["Item one"], paragraphs: [] }],
    });
  });
});
