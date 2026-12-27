import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ReportTracking } from "@/components/report/ReportTracking";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatePanel } from "@/components/ui/StatePanel";
import { isReportId } from "@/lib/reports-api";

export const metadata: Metadata = { title: "Track a report" };

export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ id?: string | string[] }>;
}) {
  return (
    <>
      <PageHeader title="Track a report" view="track">
        See where a report stands, from the day it was sent to the finished repair.
      </PageHeader>
      <div className="af-page py-12 sm:py-16">
        <div className="mx-auto max-w-4xl space-y-8">
          <Suspense
            fallback={
              <Skeleton
                label="Loading report status…"
                className="h-[59rem] rounded-card md:h-[39rem]"
              />
            }
          >
            {searchParams.then(({ id }) =>
              isReportId(id) ? (
                <>
                  <ReportTracking key={id.toLowerCase()} id={id.toLowerCase()} />
                  <Link href="/barriers" className="af-link inline-flex min-h-11 items-center">
                    View submitted reports
                  </Link>
                </>
              ) : (
                <StatePanel
                  kind="missing"
                  title="This link does not lead to a report"
                  action={
                    <Link href="/barriers" className="af-button-primary">
                      View submitted reports
                    </Link>
                  }
                >
                  Open the whole link from your submission confirmation, or find the report in the
                  list.
                </StatePanel>
              ),
            )}
          </Suspense>
        </div>
      </div>
    </>
  );
}
