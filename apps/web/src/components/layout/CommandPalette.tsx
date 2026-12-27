"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useId, useState, type KeyboardEvent } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { PageIcon } from "@/components/ui/Icon";
import { NAV_ITEMS, type NavItem } from "@/lib/navigation";

const SHORTCUT_KEY = "k";

/**
 * Pages whose label, description, or group contain every word typed. Those with the words in their
 * label come first, because people type the name of the page they want.
 */
export function filterPages(query: string): readonly NavItem[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hasEveryWord = (text: string) => words.every((word) => text.toLowerCase().includes(word));
  const found = NAV_ITEMS.filter(({ label, description, group }) =>
    hasEveryWord(`${label} ${description} ${group}`),
  );
  return [
    ...found.filter(({ label }) => hasEveryWord(label)),
    ...found.filter(({ label }) => !hasEveryWord(label)),
  ];
}

/** Jump to any page by typing. Ctrl+K or ⌘K opens it from anywhere; the visible button does too. */
export function CommandPalette() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();
  const results = filterPages(query);
  const activeIndex = Math.min(active, Math.max(results.length - 1, 0));
  const activeItem = results[activeIndex];

  function open() {
    setQuery("");
    setActive(0);
    setIsOpen(true);
  }

  function go(item: NavItem) {
    setIsOpen(false);
    router.push(item.href);
  }

  const onShortcut = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (event.key.toLowerCase() !== SHORTCUT_KEY || !(event.metaKey || event.ctrlKey)) return;
    event.preventDefault();
    open();
  });

  useEffect(() => {
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);

  function moveWithKeys(event: KeyboardEvent<HTMLInputElement>) {
    const count = results.length;
    if (event.key === "ArrowDown" && count) setActive((activeIndex + 1) % count);
    else if (event.key === "ArrowUp" && count) setActive((activeIndex - 1 + count) % count);
    else if (event.key === "Enter" && activeItem) go(activeItem);
    else return;
    event.preventDefault();
  }

  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-keyshortcuts="Control+K Meta+K"
        className="af-button-secondary min-h-11 px-3 text-small xl:px-4"
      >
        <Search aria-hidden="true" className="size-5" />
        <span className="sr-only">Search pages</span>{" "}
        {/* Part of the name wherever it shows: what a voice user reads is what they can say. */}
        <kbd className="hidden font-sans text-caption text-muted xl:inline">Ctrl K</kbd>
      </button>
      <Dialog
        title="Go to a page"
        isTitleHidden
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        className="mt-[12vh] w-[min(36rem,calc(100%-2rem))]"
      >
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-5 size-5 -translate-y-1/2 text-primary"
          />
          <input
            role="combobox"
            aria-label="Search pages"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={activeItem ? `${listId}-${activeIndex}` : undefined}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={moveWithKeys}
            placeholder="Type a page name"
            className="min-h-16 w-full border-b border-ink/12 bg-transparent pr-5 pl-13 text-lead placeholder:text-muted focus-visible:outline-offset-[-3px]"
          />
        </div>
        <ul
          id={listId}
          role="listbox"
          aria-label="Pages"
          className="af-more max-h-[50vh] overflow-y-auto p-2"
        >
          {results.map((item, index) => (
            <li
              key={item.href}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === activeIndex}
              onClick={() => go(item)}
              onPointerMove={() => setActive(index)}
              className={`flex cursor-pointer items-start gap-4 rounded-card px-4 py-3 ${
                index === activeIndex ? "bg-primary/8 ring-2 ring-primary ring-inset" : ""
              }`}
            >
              <PageIcon
                href={item.href}
                className={`mt-0.5 size-6 ${index === activeIndex ? "text-primary" : "text-muted"}`}
              />
              <span>
                <span className="block font-bold">{item.label}</span>
                <span className="block text-small text-muted">{item.description}</span>
              </span>
            </li>
          ))}
        </ul>
        <p role="status" className="border-t border-ink/12 px-5 py-3 text-caption text-muted">
          {results.length
            ? "Arrow keys to move, Enter to open, Escape to close."
            : "No pages match."}
        </p>
      </Dialog>
    </>
  );
}
