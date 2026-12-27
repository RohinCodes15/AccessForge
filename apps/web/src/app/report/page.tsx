import type { Metadata } from "next";
import { ReportForm } from "@/components/report/ReportForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { findNavItem } from "@/lib/navigation";

const item = findNavItem("/report");

export const metadata: Metadata = { title: item.label };

export default function Page() {
  return (
    <>
      <PageHeader title={item.label} view="report">
        Show what is in the way and pin it on the map. Your report is marked unverified until a
        reviewer checks it. Everything except the photo is required.
      </PageHeader>
      <div className="af-page py-6 sm:py-8">
        <ReportForm />
      </div>
    </>
  );
}
