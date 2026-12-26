"use client";

import { Megaphone, Menu, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { PageIcon } from "@/components/ui/Icon";
import { NAV_GROUPS, NAV_ITEMS, REPORT_HREF, isCurrentPath } from "@/lib/navigation";
import { usePageFlag } from "@/lib/page-flag";

const PHONE_MENU_ID = "phone-menu";

/** Every page on one full screen, for phones and tablets. A native modal, so focus stays in it. */
export function PhoneMenu({ pathname }: { readonly pathname: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  usePageFlag("dialog", isOpen);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open === isOpen) return;
    // shortcut: very old browsers and jsdom lack showModal; there a plain open dialog still works.
    if (isOpen) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    } else if (typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
  }, [isOpen]);

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key !== "Escape" || !isOpen) return;
    event.preventDefault();
    setIsOpen(false);
    buttonRef.current?.focus();
  }

  return (
    <div className="lg:hidden" onKeyDown={closeOnEscape}>
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={isOpen}
        aria-controls={PHONE_MENU_ID}
        onClick={() => setIsOpen(true)}
        className="af-button-secondary min-h-11 px-4 text-small max-[23rem]:px-3"
      >
        <Menu aria-hidden="true" className="size-5" />
        {/* The narrowest phones have room for the icon only. */}
        <span className="max-[23rem]:sr-only">Menu</span>
      </button>
      <dialog
        ref={dialogRef}
        id={PHONE_MENU_ID}
        aria-label="Menu"
        onClose={() => setIsOpen(false)}
        className="af-phone-menu m-0 h-dvh max-h-none w-screen max-w-none bg-canvas p-0 text-ink"
      >
        <div className="flex min-h-full flex-col px-5 pt-4 pb-8">
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => {
              setIsOpen(false);
              buttonRef.current?.focus();
            }}
            className="af-icon-button ml-auto"
          >
            <X aria-hidden="true" className="size-6" />
          </button>
          {/* The links exist only while the menu is open, so each opening plays their entrance. */}
          {isOpen ? <PhoneLinks pathname={pathname} onNavigate={() => setIsOpen(false)} /> : null}
        </div>
      </dialog>
    </div>
  );
}

function PhoneLinks({
  pathname,
  onNavigate,
}: {
  readonly pathname: string;
  readonly onNavigate: () => void;
}) {
  const items = NAV_ITEMS.filter((item) => item.href !== REPORT_HREF);
  return (
    <nav aria-label="Main" className="mt-2 flex flex-1 flex-col">
      {NAV_GROUPS.map((group) => (
        <div key={group} className="mb-6">
          <p className="mb-1 text-small font-semibold text-muted">{group}</p>
          <ul>
            {items
              .filter((item) => item.group === group)
              .map((item) => {
                const isCurrent = isCurrentPath(pathname, item.href);
                return (
                  <li
                    key={item.href}
                    className="af-unfold"
                    style={{ "--i": items.indexOf(item) } as CSSProperties}
                  >
                    <Link
                      href={item.href}
                      aria-current={isCurrent ? "page" : undefined}
                      onClick={onNavigate}
                      className={`af-display flex min-h-13 items-center gap-4 rounded-control text-[1.5rem] ${
                        isCurrent ? "text-primary" : ""
                      }`}
                    >
                      <PageIcon href={item.href} className="size-6 text-primary" />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
      <Link href={REPORT_HREF} onClick={onNavigate} className="af-button-primary mt-auto min-h-14">
        <Megaphone aria-hidden="true" className="size-5" />
        Report a barrier
      </Link>
    </nav>
  );
}
