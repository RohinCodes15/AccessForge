import type { Metadata } from "next";
import { Fragment } from "react";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { loadPatchNotes, parseInlineTokens } from "@/lib/patch-notes";

export const metadata: Metadata = { title: "What's new" };

function RichText({ text }: { readonly text: string }) {
  return (
    <>
      {parseInlineTokens(text).map((token, index) => {
        if (token.kind === "strong") {
          return (
            <strong key={index} className="font-semibold text-ink">
              {/* Bold text can hold code of its own. */}
              <RichText text={token.value} />
            </strong>
          );
        }
        if (token.kind === "code") {
          return (
            <code
              key={index}
              className="rounded bg-canvas px-1.5 py-0.5 font-mono text-xs [overflow-wrap:anywhere] text-ink"
            >
              {token.value}
            </code>
          );
        }
        return <Fragment key={index}>{token.value}</Fragment>;
      })}
    </>
  );
}

export default function WhatsNewPage() {
  const notes = loadPatchNotes();

  return (
    <>
      <PageHeader title="What's new" eyebrow={notes.title}>
        {notes.intro.map((paragraph) => (
          <p key={paragraph}>
            <RichText text={paragraph} />
          </p>
        ))}
      </PageHeader>
      <div className="space-y-5">
        {notes.callout ? (
          <aside
            aria-label="Estimate notice"
            className="af-panel border-l-4 border-l-accent p-5 text-sm leading-relaxed text-muted"
          >
            <RichText text={notes.callout} />
          </aside>
        ) : null}
        {notes.sections.map((section) => (
          <Card key={section.heading} title={<RichText text={section.heading} />}>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph} className="mb-2">
                <RichText text={paragraph} />
              </p>
            ))}
            {section.items.length > 0 ? (
              <ul className="list-disc space-y-2 pl-5">
                {section.items.map((item) => (
                  <li key={item}>
                    <RichText text={item} />
                  </li>
                ))}
              </ul>
            ) : null}
          </Card>
        ))}
      </div>
    </>
  );
}
