import type { Metadata } from "next";
import { PilotDashboard } from "@/components/pilot/PilotDashboard";
import { PilotSummary } from "@/components/pilot/PilotSummary";
import { ReportHouse } from "@/components/pilot/ReportHouse";
import { PageHeader } from "@/components/ui/PageHeader";
import { configuredFeedbackEmail } from "@/lib/feedback-email";
import { findNavItem } from "@/lib/navigation";

const item = findNavItem("/pilot");

export const metadata: Metadata = { title: item.label };

export default function Page() {
  const feedbackEmail = configuredFeedbackEmail();
  return (
    <PilotSummary>
      <PageHeader title={item.label} stage={<ReportHouse />}>
        A preview of what a Fremont pilot would report, not an official dashboard: how many barriers
        people have submitted, how many a reviewer has checked, and what the numbers can and cannot
        tell you.
      </PageHeader>
      <div className="af-page py-14 sm:py-20">
        <PilotDashboard feedbackEmail={feedbackEmail} />
      </div>
    </PilotSummary>
  );
}
