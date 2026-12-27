import { verificationDisplay, verificationState } from "./barriers";
import type {
  Barrier,
  BarrierFilter,
  BarrierType,
  EvidenceProvenance,
  PhotoSize,
  Severity,
} from "./barriers";
import type { PhotoSuggestion } from "./photo-model";
import type { ReportDraft } from "./report";

// Fields from FastAPI's ReportView and Envelope; no identity fields.
export type Report = {
  readonly evidence: readonly EvidenceProvenance[];
  readonly id: string;
  readonly type: BarrierType;
  // null: hidden from the public until a reviewer confirms the report.
  readonly description: string | null;
  readonly severity: Severity;
  readonly state?: unknown;
  readonly location: { readonly longitude: number; readonly latitude: number };
  readonly created_at: string;
  /** Its size only. Missing or null without a photo, and for anyone but a reviewer. */
  readonly photo?: PhotoSize | null;
};
type Envelope<T> = { data: T; meta: { page: number; limit: number; total: number } };
const PHOTO_PATH = "/photo";
export const PAGE_SIZE = 20;
export const HIDDEN_DESCRIPTION =
  "Description hidden until a reviewer confirms this report, to keep unchecked text private.";
const REQUEST_TIMEOUT_MS = 15_000;
const UPLOAD_TIMEOUT_MS = 60_000;
// Not deployed, too large, or not a readable photo: the report itself can still be sent without it.
const PHOTO_REFUSED = [404, 405, 413, 422];

async function request<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Envelope<T>> {
  let response: Response;
  try {
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
    response = await fetch(`/api/reports${path}`, { ...options, signal, cache: "no-store" });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new Error("Cannot reach the reports service. Please try again.");
  }
  if (!response.ok) {
    if (path === PHOTO_PATH && PHOTO_REFUSED.includes(response.status))
      throw new Error(
        "The service could not take this photo report. Remove the photo to send the report without it.",
      );
    if (response.status === 404) throw new Error("Report not found.");
    if (response.status === 429)
      throw new Error("Too many submissions. Wait a minute before trying again.");
    throw new Error("The reports service could not complete this request. Please try again.");
  }
  try {
    return await response.json();
  } catch {
    throw new Error("The reports service returned an unreadable response. Please try again.");
  }
}

export function fetchReports(
  filter: BarrierFilter,
  page: number,
  signal: AbortSignal,
  credentials: RequestCredentials = "same-origin",
) {
  const query = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
  if (filter.type !== "all") query.set("type", filter.type);
  if (filter.state !== "all") query.set("state", filter.state);
  return request<Report[]>(`?${query}`, { signal, credentials });
}
// Aggregate counts only (FastAPI ReportSummary); no report text or location.
export type ReportSummary = {
  readonly total: number;
  readonly by_state: Readonly<Record<string, number>>;
  readonly by_type: Readonly<Record<string, number>>;
  readonly first_report_at: string | null;
  readonly last_report_at: string | null;
};
export function fetchSummary(signal: AbortSignal) {
  return request<ReportSummary>("/summary", { signal });
}
// ReportView.id is a UUID; only report IDs belong in public tracking links.
export function isReportId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}

export function reportStatusLabel(state: unknown): string {
  return verificationState(state) === "unknown"
    ? "Status unavailable"
    : verificationDisplay(state).label;
}

export function fetchReport(id: string, signal: AbortSignal) {
  return request<Report>(`/${encodeURIComponent(id)}`, { signal });
}
export function submitReport(draft: ReportDraft, severity: number) {
  return request<Report>("", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: draft.type,
      description: draft.description.trim(),
      severity,
      location: { longitude: Number(draft.longitude), latitude: Number(draft.latitude) },
    }),
  });
}
/** Sends an already cleaned photo with the report; only reviewers can open it. */
export function submitPhotoReport(
  draft: ReportDraft,
  severity: number,
  photo: Blob,
  suggestion: PhotoSuggestion | null,
) {
  // shortcut: the API requires a suggestion, so without one this repeats the reporter's own choice
  // at confidence 0, which the model never returns. Send nothing once the API makes it optional.
  const suggested = suggestion ?? { type: draft.type, severity, confidence: 0 };
  const body = new FormData();
  body.set("photo", photo, "photo.jpg");
  body.set("type", draft.type);
  body.set("description", draft.description.trim());
  body.set("severity", String(severity));
  body.set("longitude", draft.longitude.trim());
  body.set("latitude", draft.latitude.trim());
  body.set("suggested_type", suggested.type);
  body.set("suggested_severity", String(suggested.severity));
  body.set("suggested_confidence", String(suggested.confidence));
  return request<Report>(PHOTO_PATH, { method: "POST", body }, UPLOAD_TIMEOUT_MS);
}
export function reportBarrier(report: Report): Barrier {
  return {
    id: report.id,
    name: `Report ${report.id}`,
    type: report.type,
    description: report.description ?? HIDDEN_DESCRIPTION,
    severity: report.severity,
    state: verificationState(report.state),
    source: "community_report",
    dataKind: "report",
    evidence: report.evidence ?? [],
    location: { lng: report.location.longitude, lat: report.location.latitude },
    locationDescription: `${report.location.latitude}, ${report.location.longitude}`,
    reportedOn: report.created_at,
    photo: report.photo ?? undefined,
  };
}
