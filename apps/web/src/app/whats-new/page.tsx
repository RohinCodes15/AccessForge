import type { Metadata } from "next";
import { PatchStreet, RichText } from "@/components/about/PatchStreet";
import { GlideScroll } from "@/components/motion/GlideScroll";
import { Badge } from "@/components/ui/Badge";
import { PageHeader } from "@/components/ui/PageHeader";
import { loadPatchNotes } from "@/lib/patch-notes";

export const metadata: Metadata = { title: "What's new" };

export default function WhatsNewPage() {
  const notes = loadPatchNotes();
  return (
    <>
      <GlideScroll />
      <PageHeader title="What's new" view="news">
        {notes.intro.map((paragraph) => (
          <p key={paragraph}>
            <RichText text={paragraph} />
          </p>
        ))}
      </PageHeader>
      <div className="af-page py-14 sm:py-20">
        {notes.callout ? (
          <aside
            aria-label="Estimate notice"
            className="mb-16 flex max-w-[72ch] flex-wrap items-start gap-x-5 gap-y-3 sm:mb-20 sm:flex-nowrap"
          >
            <span className="shrink-0">
              <Badge label="Modeled estimates" tone="modeled" />
            </span>
            <p className="text-muted">
              <RichText text={notes.callout} />
            </p>
          </aside>
        ) : null}
        <PatchStreet sections={notes.sections} />
      </div>
    </>
  );
}
