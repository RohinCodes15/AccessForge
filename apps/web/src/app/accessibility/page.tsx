import type { Metadata } from "next";
import { AccessPromises } from "@/components/about/AccessPromises";
import { FeedbackForm } from "@/components/pilot/FeedbackForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { configuredFeedbackEmail } from "@/lib/feedback-email";

export const metadata: Metadata = { title: "Accessibility" };

const EMAIL_SUBJECT = "AccessForge accessibility problem";

export default function AccessibilityPage() {
  const email = configuredFeedbackEmail();
  return (
    <>
      <PageHeader title="Accessibility" view="accessibility">
        We aim for this site to meet WCAG 2.2 Level AA. It is early in development and has not been
        audited yet.
      </PageHeader>
      <div className="af-page space-y-20 py-14 sm:space-y-28 sm:py-20">
        <section aria-labelledby="promises-heading">
          <h2 id="promises-heading" className="af-h2">
            What we do
          </h2>
          <AccessPromises />
        </section>
        <section
          aria-labelledby="checks-heading"
          className="grid gap-x-16 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]"
        >
          <h2 id="checks-heading" className="af-h2">
            How we check
          </h2>
          <div className="space-y-5 text-lead text-muted">
            <p>Automated axe checks run on every page at phone, tablet, and desktop widths.</p>
            <p>
              Automated checks cannot find every problem. Testing with screen readers and with
              people who use assistive technology has not been done yet and is required before
              public launch.
            </p>
          </div>
        </section>
        <section
          aria-labelledby="problem-heading"
          className="grid gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]"
        >
          <div>
            <h2 id="problem-heading" className="af-h2">
              Reporting a problem
            </h2>
            <p className="mt-4 text-muted">
              If anything on this site gets in your way, tell us: a screen reader, keyboard, zoom,
              contrast, motion, or anything else. Messages are stored for the AccessForge team.
            </p>
            {email ? (
              <p className="mt-4 text-muted">
                Prefer email, or cannot use the form? Write to{" "}
                <a
                  className="af-link break-words"
                  href={`mailto:${email}?subject=${encodeURIComponent(EMAIL_SUBJECT)}`}
                >
                  {email}
                </a>
                . Email is the way to get a reply; the form is anonymous and cannot send one.
              </p>
            ) : null}
          </div>
          <FeedbackForm label="Report an accessibility problem" initialTopic="accessibility" />
        </section>
      </div>
    </>
  );
}
