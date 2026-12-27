import type { Metadata } from "next";
import { AskRouteBox } from "@/components/routing/AskRouteBox";
import { RouteAnalysis } from "@/components/routing/RouteAnalysis";
import { PageHeader } from "@/components/ui/PageHeader";
import { findNavItem } from "@/lib/navigation";

const item = findNavItem("/routes");

export const metadata: Metadata = { title: item.label };

export default function Page() {
  return (
    <>
      <PageHeader title={item.label} view="routes">
        Send someone from A to B. See how far they get today, what stops them, and what the
        recommended repairs would change.
      </PageHeader>
      <div className="af-page py-10 sm:py-14">
        <AskRouteBox />
        <RouteAnalysis />
      </div>
    </>
  );
}
