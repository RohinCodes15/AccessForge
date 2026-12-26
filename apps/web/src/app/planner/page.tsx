import type { Metadata } from "next";
import { AccessStory } from "@/components/planner/AccessStory";
import { CityPlanner } from "@/components/planner/CityPlanner";
import { RepairPlanner } from "@/components/planner/RepairPlanner";
import { PageHeader } from "@/components/ui/PageHeader";
import { findNavItem } from "@/lib/navigation";

const item = findNavItem("/planner");

export const metadata: Metadata = { title: item.label };

export default function Page() {
  return (
    <>
      <PageHeader title={item.label} view="planner">
        Set a budget and see which combination of repairs opens the most modeled access, and why
        ranking barriers one at a time can miss it.
      </PageHeader>
      <div className="af-page space-y-24 py-10 sm:space-y-32 sm:py-14">
        <CityPlanner />
        <section aria-labelledby="planner-network-heading">
          <h2 id="planner-network-heading" className="af-h2">
            Why one repair matters
          </h2>
          <div className="mt-7">
            <AccessStory />
          </div>
        </section>
        <section aria-labelledby="planner-compare-heading">
          <h2 id="planner-compare-heading" className="af-h2">
            Compare methods and export
          </h2>
          <div className="mt-7">
            <RepairPlanner />
          </div>
        </section>
      </div>
    </>
  );
}
