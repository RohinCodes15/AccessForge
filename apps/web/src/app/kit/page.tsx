import { KitDemo } from "./KitDemo";
import { PageHeader } from "@/components/ui/PageHeader";

export default function KitPage() {
  return (
    <>
      <PageHeader title="Repair planner" city="seattle" aside={<button className="af-button-primary">Run plan</button>}>
        Compare which repairs to fund first within a budget.
      </PageHeader>
      <KitDemo />
    </>
  );
}
