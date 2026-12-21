import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/layout/AppShell";
import { parseInlineTokens, parsePatchNotes } from "@/lib/patch-notes";
import { axeViolations } from "@/test/axe";
import WhatsNewPage from "./page";

vi.mock("next/navigation", () => ({
  usePathname: () => "/whats-new",
  useRouter: () => ({ push: vi.fn() }),
}));

describe("WhatsNewPage", () => {
  it("renders headings and items from docs/PATCH_NOTES.md with no axe violations", async () => {
    const { container } = render(
      <AppShell>
        <WhatsNewPage />
      </AppShell>,
    );

    expect(screen.getByRole("heading", { level: 1, name: "What's new" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: /Three-city picker and barrier maps/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: /Real barrier data and barrier API/ }),
    ).toBeInTheDocument();
    expect(screen.getByText(/GET \/cities\/\{slug\}\/barriers/)).toBeInTheDocument();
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
