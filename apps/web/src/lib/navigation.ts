import cityIndex from "./city-index.json";

export const NAV_GROUPS = ["Explore", "Plan", "About"] as const;
export type NavGroup = (typeof NAV_GROUPS)[number];

export type NavItem = {
  readonly href: string;
  readonly group: NavGroup;
  readonly label: string;
  readonly description: string;
  /** Page heading when it differs from the short navigation label. */
  readonly heading?: string;
  /** Has its own place in the bar on wide screens; the rest are under More. */
  readonly isInBar?: boolean;
};

export const REPORT_HREF = "/report";

export const NAV_ITEMS: readonly NavItem[] = [
  {
    href: "/",
    group: "Explore",
    label: "Overview",
    description: "Choose a city, and see what AccessForge does.",
    heading: "Which sidewalk repairs should your city fund first?",
  },
  {
    href: "/city/fremont",
    group: "Explore",
    label: "Cities",
    // Names every city, so searching the pages for one finds its map.
    description: `Barriers on the map in ${cityIndex.map(({ name }) => name).join("; ")}.`,
    heading: "Fremont, CA",
    isInBar: true,
  },
  {
    href: "/barriers",
    group: "Explore",
    label: "Barriers",
    description: "Known sidewalk barriers in the pilot area, as a list and a map.",
    isInBar: true,
  },
  {
    href: "/trips",
    group: "Explore",
    label: "Community Trips",
    description:
      "Nominate a trip between public Fremont landmarks and explore trips saved by the community.",
  },
  {
    href: REPORT_HREF,
    group: "Explore",
    label: "Report a barrier",
    description: "Tell us about a barrier you found.",
  },
  {
    href: "/planner",
    group: "Plan",
    label: "Repair planner",
    description: "Compare which repairs to fund first within a budget.",
    isInBar: true,
  },
  {
    href: "/routes",
    group: "Plan",
    label: "Route analysis",
    description: "Check a modeled route for a traveler, and what recommended repairs change.",
    isInBar: true,
  },
  {
    href: "/verify",
    group: "Plan",
    label: "Verification queue",
    description: "Barriers waiting for a trained verifier to check them on site.",
  },
  {
    href: "/pilot",
    group: "Plan",
    label: "Pilot dashboard",
    description: "Report counts, data sources, methods, and limits for the Fremont pilot.",
  },
  {
    href: "/whats-new",
    group: "About",
    label: "What's new",
    description: "What changed, and what does not work yet.",
  },
  {
    href: "/credits",
    group: "About",
    label: "Data credits",
    description: "Where the data comes from, and the license of each source.",
  },
  {
    href: "/accessibility",
    group: "About",
    label: "Accessibility",
    description: "How we approach accessibility for this site.",
  },
];

export function findNavItem(href: string): NavItem {
  const item = NAV_ITEMS.find((candidate) => candidate.href === href);
  if (!item) throw new Error(`No navigation item for ${href}`);
  return item;
}

/** Any city page counts as "Cities", whose link opens the pilot city. */
export function isCurrentPath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  if (href.startsWith("/city/")) return pathname.startsWith("/city/");
  return pathname === href || pathname.startsWith(`${href}/`);
}
