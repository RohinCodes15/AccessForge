import type { Metadata } from "next";
import { Suspense } from "react";
import { CommunityTrips } from "@/components/trips/CommunityTrips";
import { PageHeader } from "@/components/ui/PageHeader";
import { findNavItem } from "@/lib/navigation";
import { Skeleton } from "@/components/ui/Skeleton";

const item = findNavItem("/trips");
export const metadata: Metadata = { title: item.label };
export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ trip?: string | string[] }>;
}) {
  return (
    <>
      <PageHeader title={item.label} view="trips">
        {item.description}
      </PageHeader>
      <div className="af-page py-12 sm:py-16">
        <Suspense
          fallback={<Skeleton label="Loading community trips…" className="h-160 rounded-card" />}
        >
          {searchParams.then(({ trip }) => (
            <CommunityTrips initialTripId={Array.isArray(trip) ? "" : (trip ?? null)} />
          ))}
        </Suspense>
      </div>
    </>
  );
}
