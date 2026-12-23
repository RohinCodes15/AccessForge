import type { Metadata } from "next";
import { Suspense } from "react";
import { EstimatedCity } from "@/components/barriers/EstimatedCity";

export const metadata: Metadata = { title: "Estimated city" };

export default function Page() {
  return (
    <Suspense>
      <EstimatedCity />
    </Suspense>
  );
}
