import { BlockStory } from "@/components/home/BlockStory";
import { CityChooser } from "@/components/home/CityChooser";
import { CityCoverage } from "@/components/home/CityCoverage";
import { CityLights } from "@/components/home/CityLights";
import { HowItWorks } from "@/components/home/HowItWorks";
import { RepairStory } from "@/components/home/RepairStory";
import { GlideScroll } from "@/components/motion/GlideScroll";
import { MotionLink } from "@/components/motion/MotionLink";
import { ScrollProgress } from "@/components/motion/ScrollProgress";
import { Badge } from "@/components/ui/Badge";
import { KineticTitle } from "@/components/ui/KineticTitle";
import { PageStreet } from "@/components/ui/PageStreet";
import { Skyline } from "@/components/ui/Skyline";
import { CITIES } from "@/lib/cities";
import { CITY_OPTIONS } from "@/lib/city-options";
import { findNavItem } from "@/lib/navigation";

const item = findNavItem("/");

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
    text: "Reported by the community or mapped in OpenStreetMap, and not checked yet.",
  },
  {
    label: "Modeled estimate",
    tone: "modeled",
    text: "Worked out by the AccessForge engine from mapped streets, homes and typical prices. A projection, not a measurement.",
  },
] as const;

export default function OverviewPage() {
  return (
    <div className="flex flex-col">
      <ScrollProgress />
      <GlideScroll />
      <section aria-labelledby="home-heading">
        <CityChooser cities={CITY_OPTIONS}>
          <h1
            id="home-heading"
            className="af-display relative z-10 max-w-[15ch] text-hero lg:max-w-[min(45vw,36rem)] lg:text-[clamp(2.75rem,0.8rem+3.4vw,4rem)]"
          >
            <KineticTitle text={item.heading ?? item.label} />
          </h1>
        </CityChooser>
      </section>

      <CityCoverage cities={CITIES} />
      <BlockStory />

      <section aria-labelledby="story-heading" className="bg-well pb-20 lg:pb-28">
        <div className="af-page">
          <RepairStory
            heading={
              <h2
                id="story-heading"
                className="af-display pt-20 pb-10 text-title lg:pt-28 lg:pb-14"
              >
                One ramp can open nothing.{" "}
                <span className="lg:block">The right pair can open the whole trip.</span>
              </h2>
            }
            skyline={
              <Skyline
                city="seattle"
                className="absolute bottom-[24%] left-0 h-[52%] w-[122%] min-w-[42rem] opacity-55"
              />
            }
          />
        </div>
      </section>

      <HowItWorks />
      <EvidenceKey />
      <ClosingCall />
    </div>
  );
}

function EvidenceKey() {
  return (
    <section aria-labelledby="evidence-heading" className="af-page pb-24 lg:pb-32">
      <div className="af-divider grid gap-10 border-t pt-14 lg:grid-cols-[5fr_7fr] lg:gap-16">
        <div>
          <h2 id="evidence-heading" className="af-h2">
            How to read what you see
          </h2>
          <p className="mt-4 max-w-md text-muted">
            AccessForge is a research pilot, not an official inspection tool. It does not give
            directions and cannot say whether a path is safe.
          </p>
        </div>
        <dl className="grid gap-7">
          {EVIDENCE_KINDS.map((kind) => (
            <div key={kind.label} className="grid gap-2 sm:grid-cols-[12rem_1fr] sm:gap-6">
              <dt>
                <Badge label={kind.label} tone={kind.tone} />
              </dt>
              <dd className="max-w-prose text-lead">{kind.text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function ClosingCall() {
  return (
    <section aria-labelledby="pitch-heading" className="relative isolate overflow-hidden">
      <div className="af-page pointer-events-none relative z-10 pt-24 pb-10 lg:flex lg:min-h-[52rem] lg:flex-col lg:justify-center lg:pt-28">
        <h2
          id="pitch-heading"
          className="af-display max-w-[11ch] text-hero lg:text-[clamp(2.75rem,0.8rem+3.4vw,4.25rem)]"
        >
          Fix the barriers that reconnect the most routes
        </h2>
        <div className="pointer-events-auto mt-10 flex w-fit flex-wrap items-center gap-4">
          <MotionLink href="/report" className="af-button-primary">
            Report a barrier
          </MotionLink>
          <MotionLink href="/planner" className="af-button-secondary">
            Open the repair planner
          </MotionLink>
        </div>
      </div>
      <PageStreet view="closing">
        <div className="absolute inset-x-0 bottom-0">
          <CityLights>
            {/* Wider than a phone, so the towers keep their proportions. */}
            <Skyline
              city="seattle"
              className="relative left-1/2 block aspect-24/5 w-full min-w-3xl -translate-x-1/2"
            />
          </CityLights>
        </div>
      </PageStreet>
    </section>
  );
}
