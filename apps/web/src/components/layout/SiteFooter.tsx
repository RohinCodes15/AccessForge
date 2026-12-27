import Link from "next/link";
import { DISCLAIMERS } from "@/lib/disclaimers";
import { NAV_GROUPS, NAV_ITEMS } from "@/lib/navigation";
import { BrandMark } from "./BrandMark";
import { FooterLamps } from "./FooterLamps";

/** Every page by name, and the limits that hold on all of them. */
export function SiteFooter() {
  return (
    <footer className="relative bg-abyss pt-10 print:pt-4">
      <FooterLamps />
      <div className="af-page grid gap-12 py-14 lg:grid-cols-[1.1fr_2fr] lg:gap-20 print:py-4">
        <div>
          <p className="flex items-center gap-3">
            <BrandMark className="size-12" />
            <span className="af-display text-[1.75rem] whitespace-nowrap">AccessForge AI</span>
          </p>
          <p className="mt-5 max-w-sm text-muted">
            Fremont pilot. Results are modeled estimates, not official inspections.
          </p>
        </div>
        <nav aria-label="All pages" className="grid grid-cols-2 gap-8 sm:grid-cols-3 print:hidden">
          {NAV_GROUPS.map((group) => (
            <div key={group}>
              <h2 className="text-small font-semibold text-muted">{group}</h2>
              <ul className="mt-3 space-y-1">
                {NAV_ITEMS.filter((item) => item.group === group).map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="inline-flex min-h-9 items-center font-semibold text-ink decoration-lamp decoration-2 underline-offset-4 hover:underline"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="border-t border-ink/10">
        <section aria-labelledby="important-notes" className="af-page py-10 print:py-4">
          <h2 id="important-notes" className="text-small font-semibold text-ink">
            Important notes
          </h2>
          <ul className="mt-4 grid gap-x-10 gap-y-4 text-small text-muted md:grid-cols-3">
            {DISCLAIMERS.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </section>
      </div>
    </footer>
  );
}
