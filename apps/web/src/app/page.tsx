import { HeroRoute } from "@/components/home/HeroRoute";
import { BarrierBreakHeading } from "@/components/home/BarrierBreakHeading";
import { BlockStory } from "@/components/home/BlockStory";
import { CityChooser } from "@/components/home/CityChooser";
import { RepairStory } from "@/components/home/RepairStory";
import { RouteCompare } from "@/components/home/RouteCompare";
import { StatusMark, StatusStamp } from "@/components/home/StatusStamp";
import { StepTitle } from "@/components/home/StepTitle";
import { MotionLink } from "@/components/motion/MotionLink";
import { MOTION_STAGGER_S } from "@/components/motion/motion-tokens";
import { Reveal } from "@/components/motion/Reveal";
import { ScrollSkew } from "@/components/motion/ScrollSkew";
import { ScrollProgress } from "@/components/motion/ScrollProgress";
import { Badge } from "@/components/ui/Badge";
import { KineticTitle } from "@/components/ui/KineticTitle";
import { CITIES } from "@/lib/cities";
import { CITY_BARRIERS } from "@/lib/city-barriers";
import type { CityOption } from "@/lib/city-search";
import { findNavItem } from "@/lib/navigation";

const item = findNavItem("/");
const PITCH = "Fix the barriers that reconnect the most routes";
const ROUTE_WORD = "reconnect";

const REGIONS: Readonly<Record<string, string>> = {
  dc: "District of Columbia",
  seattle: "Washington State",
  fremont: "California Bay Area",
};
const COORDINATE_DIGITS = 5;
const point = (lng: number, lat: number) =>
  [Number(lng.toFixed(COORDINATE_DIGITS)), Number(lat.toFixed(COORDINATE_DIGITS))] as const;

// Only what the search and cards need, so the barrier records stay out of the browser's download.
const CITY_OPTIONS: readonly CityOption[] = CITIES.map(({ slug, name, places, center }) => {
  const barriers = CITY_BARRIERS[slug];
  return {
    slug,
    name,
    region: REGIONS[slug] ?? "",
    detail: barriers ? "sidewalk barriers mapped" : "Our pilot city",
    barrierCount: barriers?.length,
    places: places.map((place) => place.name),
    center,
    points: barriers
      ? barriers.map(({ location }) => point(location.lng, location.lat))
      : places.map(({ longitude, latitude }) => point(longitude, latitude)),
  };
});

// The headline reads as plain text to assistive tech; the drawn route is decorative.
function PitchHeading({ text }: { readonly text: string }) {
  const index = text.indexOf(ROUTE_WORD);
  if (index === -1) return text;
  return (
    <>
      {text.slice(0, index)}
      <span className="relative inline-block">
        {ROUTE_WORD}
        <HeroRoute />
      </span>
      {text.slice(index + ROUTE_WORD.length)}
    </>
  );
}

const STEPS = [
  {
    title: "Report",
    href: "/report",
    action: "Report a barrier",
    text: "Anyone can mark a missing curb ramp, broken surface, or blocked sidewalk. No account, no name.",
  },
  {
    title: "Verify",
    href: "/verify",
    action: "See the verification queue",
    text: "Signed-in reviewers confirm or reject each report and record why. Every decision is kept in an audit log.",
  },
  {
    title: "Plan",
    href: "/planner",
    action: "Open the repair planner",
    text: "Set a budget. The engine searches for the group of repairs that opens the most accessible routes together.",
  },
] as const;

const STATUS = [
  {
    label: "Ready to use",
    tone: "success",
    items: [
      "Report barriers on a live map with a matching accessible list",
      "Reviewer sign-in with every verify and reject decision recorded",
      "Budget-limited repair planning with explanations and exports",
    ],
  },
  {
    label: "Modeled estimates",
    tone: "modeled",
    items: [
      "Every access number is an estimate from a transparent model",
      "The planner uses real Fremont streets from OpenStreetMap, with unverified barriers and repair units instead of dollars",
    ],
  },
] as const;

// The three kinds of information on this site, in the same tones every page uses.
const EVIDENCE_KINDS = [
  {
    label: "Verified",
    tone: "success",
    text: "A trained reviewer checked the report and confirmed it.",
  },
  {
    label: "Unverified",
    tone: "warning",
    text: "Reported by the community or mapped in OpenStreetMap, not yet checked.",
  },
  {
    label: "Modeled estimate",
    tone: "modeled",
    text: "Calculated by the AccessForge engine. A projection, not a measurement.",
  },
] as const;

function EvidenceKey() {
  return (
    <section
      aria-labelledby="evidence-heading"
      className="mt-12 rounded-2xl border border-line bg-surface/70 p-5 sm:p-6"
    >
      <h2 id="evidence-heading" className="text-sm font-bold text-ink">
        How to read what you see
      </h2>
      <dl className="mt-4 grid gap-5 sm:grid-cols-3">
        {EVIDENCE_KINDS.map((kind) => (
          <div key={kind.label} className="flex flex-col gap-2">
            <dt>
              <Badge label={kind.label} tone={kind.tone} />
            </dt>
            <dd className="text-sm leading-relaxed text-muted">{kind.text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const ROUTING_POINTS = [
  "Current routes come from the mapped street network in the pilot area.",
  "Modeled routes show what a recommended repair would open. They are estimates.",
  "AccessForge does not give directions and cannot say whether a path is safe.",
] as const;

const BUDGET_POINTS = [
  "Repairs are chosen as a group within the budget, because a repair can matter more alongside others.",
  "Each recommendation carries its explanation, so a planner can see why it was chosen.",
  "Costs in the planner are repair units, one per barrier, not dollars, until real Fremont estimates exist.",
] as const;

export default function OverviewPage() {
  return (
    // data-page opts the Overview out of the lively text styles in globals.css; the wide layout
    // lets the hero and the street story run edge to edge.
    <div data-page="overview" data-layout="wide" className="flex flex-col">
      <ScrollProgress />

      <section aria-labelledby="home-heading" className="-mx-4 -mt-6 sm:-mx-6 lg:-mx-8">
        <CityChooser cities={CITY_OPTIONS}>
          <h1
            id="home-heading"
            className="af-display max-w-[17ch] pr-12 text-[3.25rem] leading-[0.9] font-bold sm:pr-0 sm:text-7xl lg:text-[6.25rem]"
          >
            <KineticTitle text={item.heading ?? item.label} />
          </h1>
        </CityChooser>
      </section>

      <BlockStory />

      <section
        aria-labelledby="pitch-heading"
        className="mx-auto w-full max-w-5xl border-t border-line py-16 lg:py-24"
      >
        <h2
          id="pitch-heading"
          className="af-display max-w-4xl text-4xl leading-[1.05] sm:text-5xl lg:text-6xl"
        >
          <PitchHeading text={PITCH} />
        </h2>
        <p className="mt-7 max-w-prose text-lg leading-relaxed text-muted">
          AccessForge helps planners see which sidewalk repairs would reconnect the most routes, and
          checks whether repairs worked. It is a research pilot, not an official inspection tool.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <MotionLink href="/report" className="af-button-primary">
            Report a barrier
          </MotionLink>
          <MotionLink href="/planner" className="af-button-secondary">
            Open the repair planner
          </MotionLink>
        </div>
        <EvidenceKey />
      </section>

      <section aria-labelledby="story-heading" className="border-t border-line py-20 lg:py-28">
        <div className="mx-auto max-w-5xl">
          <Reveal>
            <p className="af-eyebrow">Why repairs are planned as a group</p>
            <ScrollSkew>
              <h2 id="story-heading" className="af-display mt-4 max-w-3xl text-4xl sm:text-5xl">
                One ramp can open nothing. The right pair can open the whole trip.
              </h2>
            </ScrollSkew>
          </Reveal>
          <div className="mt-12">
            <RepairStory />
          </div>
          <ul className="mt-10 grid gap-3 text-sm leading-relaxed text-muted sm:grid-cols-2">
            {BUDGET_POINTS.slice(1).map((point) => (
              <li key={point} className="border-l-2 border-marker pl-4">
                {point}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="steps-heading" className="border-t border-line py-20 lg:py-28">
        <div className="mx-auto max-w-5xl">
          <ScrollSkew>
            <BarrierBreakHeading
              id="steps-heading"
              before="From a reported barrier"
              after="to a funded repair"
              className="af-display text-4xl sm:text-5xl"
            />
          </ScrollSkew>
          <ol className="mt-16 flex flex-col gap-20">
            {STEPS.map((step, index) => (
              <li key={step.href}>
                <Reveal>
                  <article
                    className={`grid items-start gap-6 md:grid-cols-[auto_1fr] md:gap-14 ${
                      index % 2 === 1 ? "md:[&>p]:order-2" : ""
                    }`}
                  >
                    <p
                      aria-hidden="true"
                      className="af-display text-7xl leading-none text-accent sm:text-8xl"
                    >
                      {String(index + 1).padStart(2, "0")}
                    </p>
                    <div className="flex max-w-xl flex-col gap-4">
                      <StepTitle text={step.title} className="af-display text-3xl" />
                      <p className="text-lg leading-relaxed text-muted">{step.text}</p>
                      <MotionLink href={step.href} className="af-link">
                        {step.action}
                      </MotionLink>
                    </div>
                  </article>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section
        aria-labelledby="routing-heading"
        // The 3D street sign swings past the edge on a phone; it must not widen the page.
        className="overflow-x-clip rounded-3xl bg-ink px-6 py-16 text-surface sm:px-12 lg:py-20"
      >
        <div className="mx-auto grid max-w-5xl items-center gap-12 md:grid-cols-[1fr_1fr] md:gap-16">
          <Reveal>
            <p className="af-eyebrow text-accent-soft">Accessible routing</p>
            <ScrollSkew>
              <h2
                id="routing-heading"
                className="af-display mt-4 text-4xl text-surface sm:text-5xl"
              >
                See the route as it is, then as it could be
              </h2>
            </ScrollSkew>
            <ul className="mt-8 grid gap-3 text-base leading-relaxed text-surface/80">
              {ROUTING_POINTS.map((point) => (
                <li key={point} className="border-l-2 border-marker pl-4">
                  {point}
                </li>
              ))}
            </ul>
          </Reveal>
          <RouteCompare />
        </div>
      </section>

      {/* A ledger, not a card grid: one ruled row per status, read top to bottom. */}
      <section aria-labelledby="status-heading" className="pt-24 pb-16 lg:pt-28 lg:pb-20">
        <div className="mx-auto max-w-5xl">
          <Reveal>
            <ScrollSkew>
              <h2 id="status-heading" className="af-display max-w-3xl text-4xl sm:text-5xl">
                What AccessForge does
              </h2>
            </ScrollSkew>
          </Reveal>
          <dl className="mt-12 border-t-2 border-ink">
            {STATUS.map((group, index) => (
              // Reveal renders the row's own <div>, so the list keeps valid dl > div > dt/dd nesting.
              <Reveal
                key={group.label}
                delay={index * MOTION_STAGGER_S}
                className="grid gap-4 border-b border-line py-8 md:grid-cols-[14rem_1fr] md:gap-10"
              >
                <dt className="flex items-baseline gap-4 pt-0.5">
                  <span
                    aria-hidden="true"
                    className="font-display text-sm font-semibold text-muted tabular-nums"
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <StatusStamp>
                    <Badge label={group.label} tone={group.tone} />
                  </StatusStamp>
                </dt>
                <dd>
                  <ul className="grid gap-x-10 gap-y-3 text-base leading-relaxed text-ink sm:grid-cols-2">
                    {group.items.map((text, itemIndex) => (
                      <li key={text} className="flex gap-3">
                        {/* A shape as well as a colour; decorative, the badge text carries the meaning. */}
                        <StatusMark tone={group.tone} index={itemIndex} />
                        {text}
                      </li>
                    ))}
                  </ul>
                </dd>
              </Reveal>
            ))}
          </dl>
        </div>
      </section>
    </div>
  );
}
