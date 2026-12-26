import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { usePageFlag } from "./page-flag";

const page = document.documentElement;
function Holder({ isOn }: { readonly isOn?: boolean }) {
  usePageFlag("dialog", isOn);
  return null;
}

describe("usePageFlag", () => {
  it("marks the page until the last one that asked for it is gone", () => {
    const first = render(<Holder />);
    const second = render(<Holder />);
    expect(page).toHaveAttribute("data-has-dialog");

    first.unmount();
    expect(page).toHaveAttribute("data-has-dialog");

    second.unmount();
    expect(page).not.toHaveAttribute("data-has-dialog");
  });

  it("follows what is open", () => {
    const { rerender } = render(<Holder isOn={false} />);
    expect(page).not.toHaveAttribute("data-has-dialog");

    rerender(<Holder isOn />);
    expect(page).toHaveAttribute("data-has-dialog");

    rerender(<Holder isOn={false} />);
    expect(page).not.toHaveAttribute("data-has-dialog");
  });
});

describe("the style sheets", () => {
  const folder = join(process.cwd(), "src/styles");
  const sheets = readdirSync(folder).filter((name) => name.endsWith(".css"));

  it.each(sheets)("%s never asks what the whole page holds", (name) => {
    const css = readFileSync(join(folder, name), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

    expect(css).not.toMatch(/(?:^|[\s,}])(?:html|:root|body)[^\s,{]*:has\(/);
    // The same, nested: `html { &:has(…) }`.
    expect(css).not.toMatch(/(?:html|:root|body)\s*\{[^}]*&:has\(/);
  });
});
