"use client";

import { ChevronDown, Megaphone } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
} from "react";
import { PageIcon } from "@/components/ui/Icon";
import { NAV_GROUPS, NAV_ITEMS, REPORT_HREF, isCurrentPath } from "@/lib/navigation";
import { BrandMark } from "./BrandMark";
import { CommandPalette } from "./CommandPalette";
import { PhoneMenu } from "./PhoneMenu";

const MORE_ID = "more-pages";
/** The bar turns to glass once the page has moved this far under it. */
const SCROLLED_PX = 24;

const BAR_ITEMS = NAV_ITEMS.filter((item) => item.isInBar);
const MORE_ITEMS = NAV_ITEMS.filter((item) => !item.isInBar && item.href !== REPORT_HREF);

function useIsScrolled(): boolean {
  const [isScrolled, setIsScrolled] = useState(false);
  useEffect(() => {
    const read = () => setIsScrolled(window.scrollY > SCROLLED_PX);
    read();
    window.addEventListener("scroll", read, { passive: true });
    return () => window.removeEventListener("scroll", read);
  }, []);
  return isScrolled;
}

/** Slides the lamp under the link of the current page. Null when that page is not in the bar. */
function useLampPosition(pathname: string) {
  const listRef = useRef<HTMLUListElement>(null);
  const [lampX, setLampX] = useState<number | null>(null);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const place = () => {
      const link = list.querySelector("[data-current]")?.getBoundingClientRect();
      setLampX(link ? link.left + link.width / 2 - list.getBoundingClientRect().left : null);
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(list);
    return () => observer.disconnect();
  }, [pathname]);
  return { listRef, lampX };
}

/** The floating bar. It shrinks and turns to glass as the page scrolls under it. */
export function SiteBar() {
  const pathname = usePathname();
  const isScrolled = useIsScrolled();
  return (
    <header
      data-scrolled={isScrolled ? "" : undefined}
      className="af-bar fixed inset-x-0 top-0 z-40 px-3 pt-3 sm:px-5 sm:pt-4 print:hidden"
    >
      <div className="af-bar-body mx-auto flex h-16 max-w-7xl items-center gap-2 pr-2 pl-3 sm:gap-3 sm:pl-4">
        <Link
          href="/"
          aria-label="AccessForge AI, overview"
          className="group flex min-h-11 items-center gap-2.5 rounded-full pr-2"
        >
          <BrandMark />
          <span className="af-display text-[1.1875rem] tracking-tight whitespace-nowrap">
            AccessForge
          </span>
        </Link>
        <DesktopNav pathname={pathname} />
        <div className="ml-auto flex items-center gap-2">
          <CommandPalette />
          <Link
            href={REPORT_HREF}
            aria-current={isCurrentPath(pathname, REPORT_HREF) ? "page" : undefined}
            className="af-button-primary hidden min-h-11 px-5 text-small md:inline-flex"
          >
            <Megaphone aria-hidden="true" className="size-4.5" />
            Report a barrier
          </Link>
          <PhoneMenu pathname={pathname} />
        </div>
      </div>
    </header>
  );
}

function DesktopNav({ pathname }: { readonly pathname: string }) {
  const { listRef, lampX } = useLampPosition(pathname);
  // The home page has the brand for its link, so there the lamp stays off.
  const isMoreCurrent =
    pathname !== "/" && MORE_ITEMS.some((item) => isCurrentPath(pathname, item.href));
  return (
    <nav aria-label="Main" className="ml-2 hidden lg:block">
      <ul ref={listRef} className="relative flex items-center">
        {BAR_ITEMS.map((item) => {
          const isCurrent = isCurrentPath(pathname, item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={isCurrent ? "page" : undefined}
                data-current={isCurrent ? "" : undefined}
                className="af-bar-link"
              >
                {item.label}
              </Link>
            </li>
          );
        })}
        <MoreMenu pathname={pathname} isCurrent={isMoreCurrent} />
        <li
          aria-hidden="true"
          className="af-bar-lamp"
          style={{
            opacity: lampX === null ? 0 : 1,
            transform: `translateX(${lampX ?? 0}px)`,
          }}
        />
      </ul>
    </nav>
  );
}

/** The other pages, under one button. Closes on Escape, on a choice, and when focus leaves. */
function MoreMenu({
  pathname,
  isCurrent,
}: {
  readonly pathname: string;
  readonly isCurrent: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemRef = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!itemRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [isOpen]);

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key !== "Escape" || !isOpen) return;
    setIsOpen(false);
    buttonRef.current?.focus();
  }

  function closeWhenLeft(event: FocusEvent) {
    if (!event.relatedTarget || event.currentTarget.contains(event.relatedTarget)) return;
    setIsOpen(false);
  }

  return (
    <li ref={itemRef} className="relative" onKeyDown={closeOnEscape} onBlur={closeWhenLeft}>
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={isOpen}
        aria-controls={MORE_ID}
        data-current={isCurrent ? "" : undefined}
        onClick={() => setIsOpen((open) => !open)}
        className="af-bar-link"
      >
        More
        <ChevronDown
          aria-hidden="true"
          className={`size-4 transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`}
        />
      </button>
      <div
        id={MORE_ID}
        inert={!isOpen}
        aria-hidden={!isOpen}
        data-open={isOpen ? "" : undefined}
        className="af-menu absolute top-full left-1/2 mt-4 w-[40rem] -translate-x-1/2"
      >
        <div className="grid grid-cols-2 gap-x-3 gap-y-5 p-4">
          {NAV_GROUPS.map((group) => {
            const items = MORE_ITEMS.filter((item) => item.group === group);
            return (
              <div key={group} className="last:col-span-2">
                <p className="px-3 pb-1.5 text-small font-semibold text-muted">{group}</p>
                <ul className={group === NAV_GROUPS.at(-1) ? "grid grid-cols-2 gap-x-3" : ""}>
                  {items.map((item) => (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-label={item.label}
                        aria-current={isCurrentPath(pathname, item.href) ? "page" : undefined}
                        onClick={() => setIsOpen(false)}
                        className="af-menu-link"
                      >
                        <PageIcon href={item.href} className="mt-0.5 size-6 text-accent" />
                        <span className="min-w-0">
                          <span className="block font-bold">{item.label}</span>
                          <span className="block text-caption text-muted">{item.description}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </li>
  );
}
