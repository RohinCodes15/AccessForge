"use client";

import { ClipboardPlus, KeyRound, LogOut } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { LiveReports } from "@/components/barriers/ReportsExplorer";
import { IconTile } from "@/components/ui/Icon";
import { Lifecycle } from "@/components/ui/Lifecycle";
import type { Barrier } from "@/lib/barriers";
import { PAGE_DRAWINGS } from "@/lib/drawings";
import { fetchSession, signIn, signOut } from "@/lib/review-api";
import { FieldChecklist, type FieldVisit } from "./FieldChecklist";
import { ReportPhoto } from "./ReportPhoto";
import { ReviewForm } from "./ReviewForm";

/** Public visitors get the read-only queue; signed-in reviewers also get decisions. */
export function ReviewDashboard() {
  const [reviewer, setReviewer] = useState<string | null>(null);
  const [visits, setVisits] = useState<readonly FieldVisit[]>([]);
  const remove = (id: string) => setVisits((items) => items.filter((item) => item.id !== id));
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetchSession(controller.signal)
      .then((id) => {
        if (!controller.signal.aborted) setReviewer(id);
      })
      .catch(() => undefined); // Aborted on unmount; the visitor stays read-only.
    return () => controller.abort();
  }, []);

  function addVisit({ id, type, location }: Barrier) {
    setVisits((items) =>
      items.some((item) => item.id === id) ? items : [...items, { id, type, location }],
    );
  }

  return (
    <>
      <div className="af-page space-y-6 pt-10 pb-14">
        <ReviewAccess
          reviewer={reviewer}
          onSignedIn={(id) => {
            setReviewer(id);
            setNotice("Signed in as a reviewer.");
          }}
          onSignedOut={() => {
            setVisits([]);
            setReviewer(null);
            setNotice("Signed out.");
          }}
        />
        <p role="status" className="font-semibold text-ink empty:hidden print:hidden">
          {notice}
        </p>
        {reviewer ? <FieldChecklist visits={visits} remove={remove} /> : null}
      </div>
      <div className={reviewer ? "print:hidden" : undefined}>
        <LiveReports
          isInPage
          viewer={reviewer}
          initialFilter={{ type: "all", state: "unverified" }}
          header={
            <>
              <h2 className="af-stage-title">Reports to check</h2>
              <p className="mt-2 text-small text-muted">
                Pick a report to see its evidence and where it is.
              </p>
            </>
          }
          review={
            reviewer
              ? (report, reload) => (
                  <>
                    {report.photo ? (
                      <ReportPhoto key={report.id} reportId={report.id} size={report.photo} />
                    ) : null}
                    {report.state === "unverified" ? (
                      <AddVisit
                        isAdded={visits.some((item) => item.id === report.id)}
                        onAdd={() => addVisit(report)}
                      />
                    ) : null}
                    <ReviewForm
                      key={`${report.id}:${report.state}`}
                      report={report}
                      onReviewed={(message) => {
                        setNotice(message);
                        reload();
                      }}
                    />
                  </>
                )
              : undefined
          }
        />
      </div>
    </>
  );
}

function AddVisit({ isAdded, onAdd }: { readonly isAdded: boolean; readonly onAdd: () => void }) {
  return (
    <button
      type="button"
      className="af-button-secondary mt-5 w-full"
      disabled={isAdded}
      onClick={onAdd}
    >
      <ClipboardPlus aria-hidden="true" className="size-5" />
      {isAdded ? "Added to checklist" : "Add to field checklist"}
    </button>
  );
}

/** Who may decide, how to sign in, and the steps a report goes through. */
function ReviewAccess({
  reviewer,
  onSignedIn,
  onSignedOut,
}: {
  readonly reviewer: string | null;
  readonly onSignedIn: (id: string) => void;
  readonly onSignedOut: () => void;
}) {
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  async function handleSignIn(event: FormEvent) {
    event.preventDefault();
    setError("");
    setIsBusy(true);
    try {
      onSignedIn(await signIn(key));
      setKey("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Sign-in failed.");
    }
    setIsBusy(false);
  }

  async function handleSignOut() {
    setError("");
    try {
      await signOut();
      onSignedOut();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Sign-out failed.");
    }
  }

  return (
    <aside aria-labelledby="review-access-heading" className="af-card p-6 sm:p-8 print:hidden">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-14">
        <div className="flex gap-4">
          <IconTile drawing={PAGE_DRAWINGS["/verify"]!} tone="text-primary" className="size-12" />
          <div className="min-w-0">
            <h2 id="review-access-heading" className="af-h3">
              {reviewer ? "Signed in as a reviewer" : "Read-only verification dashboard"}
            </h2>
            <p className="mt-2 max-w-[62ch] wrap-anywhere text-muted">
              {reviewer
                ? `Reviewer ID ${reviewer}. Select a pending report to verify or reject it, or change the status filter to record the next repair step for a verified report. Each decision is recorded with your ID, your reason, and the time.`
                : "Anyone can inspect reports here. Only signed-in reviewers can verify or reject them, so approve and reject controls are hidden until you sign in."}
            </p>
          </div>
        </div>
        <div>
          {reviewer ? (
            <button type="button" className="af-button-secondary" onClick={handleSignOut}>
              <LogOut aria-hidden="true" className="size-5" />
              Sign out
            </button>
          ) : (
            <form onSubmit={handleSignIn} className="flex flex-wrap items-end gap-3">
              <label className="af-label min-w-48 flex-1">
                Reviewer access key
                <input
                  type="password"
                  autoComplete="off"
                  required
                  className="af-input"
                  value={key}
                  onChange={(event) => setKey(event.target.value)}
                />
              </label>
              <button type="submit" disabled={isBusy || !key} className="af-button-primary">
                <KeyRound aria-hidden="true" className="size-5" />
                Sign in
              </button>
            </form>
          )}
          {error ? (
            <p role="alert" className="mt-3 font-semibold text-error">
              {error}
            </p>
          ) : null}
        </div>
      </div>
      <div className="af-divider mt-8 border-t pt-7">
        <Lifecycle />
        <p className="mt-6 max-w-[80ch] text-small text-muted">
          A reviewer checks a pending report on site before it counts as verified, and a repair is
          only resolved after a follow-up visit. Reports a reviewer did not accept are rejected.
          These records are not official inspections or City repair records.
        </p>
      </div>
    </aside>
  );
}
