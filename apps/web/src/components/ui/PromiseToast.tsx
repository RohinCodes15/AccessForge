"use client";

/**
 * usePromiseToast is adapted from KokonutUI "Promise Toast" v1.0.0 (MIT), https://kokonutui.com.
 * Changes: one toast at a time, no undo, stacking, swipe or counted work; only good news leaves by
 * itself; Retry calls back to the caller so it re-runs its own checks. The look is our own.
 */

import { Check, CircleAlert, LoaderCircle, X, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

/** Long enough to read twice. The page itself always says the same, so nothing is lost. */
const SUCCESS_MS = 7000;

type Status = "loading" | "success" | "error";
/** A title, or a title and a second line. */
export type ToastLines = string | readonly [string, string];

export type ToastOptions<T> = {
  readonly loading: string;
  readonly success: ToastLines | ((value: T) => ToastLines);
  readonly error: ToastLines | ((error: unknown) => ToastLines);
  /** Offered after a failure. */
  readonly onRetry?: () => void;
};

type ToastState = {
  readonly id: number;
  readonly status: Status;
  readonly title: string;
  readonly body: string;
  readonly onRetry?: () => void;
};

function lines<V>(source: ToastLines | ((value: V) => ToastLines), value: V): [string, string] {
  const resolved = typeof source === "function" ? source(value) : source;
  return typeof resolved === "string" ? [resolved, ""] : [resolved[0], resolved[1]];
}

/** `show` runs the work and keeps the toast in step with it; the work's own result is returned. */
export function usePromiseToast() {
  const [toast, setToast] = useState<ToastState | null>(null);
  const nextId = useRef(1);
  const show = useCallback(async <T,>(task: () => Promise<T>, options: ToastOptions<T>) => {
    const id = nextId.current++;
    setToast({ id, status: "loading", title: options.loading, body: "" });
    // Only the newest toast may change what is shown.
    const settle = (patch: Omit<ToastState, "id">) =>
      setToast((current) => (current?.id === id ? { id, ...patch } : current));
    try {
      const value = await task();
      const [title, body] = lines(options.success, value);
      settle({ status: "success", title, body });
      return value;
    } catch (error: unknown) {
      const [title, body] = lines(options.error, error);
      settle({ status: "error", title, body, onRetry: options.onRetry });
      throw error;
    }
  }, []);
  const dismiss = useCallback(() => setToast(null), []);
  return { toast, show, dismiss };
}

export type PromiseToaster = ReturnType<typeof usePromiseToast>;

export function Toaster({ toaster }: { readonly toaster: PromiseToaster }) {
  const { toast, dismiss } = toaster;
  const hasSucceeded = toast?.status === "success";
  useEffect(() => {
    if (!hasSucceeded) return;
    const timer = setTimeout(dismiss, SUCCESS_MS);
    return () => clearTimeout(timer);
  }, [hasSucceeded, dismiss]);
  return (
    <section
      aria-label="Notifications"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-end sm:left-auto sm:w-104"
    >
      {toast ? (
        <div
          key={toast.id}
          className="af-glass af-toast pointer-events-auto flex w-full items-center gap-3.5 rounded-card p-3.5 pr-2.5 text-ink"
          onKeyDown={(event) => {
            if (event.key === "Escape") dismiss();
          }}
        >
          <StatusMark key={toast.status} status={toast.status} />
          <div className="min-w-0 flex-1">
            <p className="font-bold">{toast.title}</p>
            {toast.body ? <p className="text-small text-muted">{toast.body}</p> : null}
          </div>
          {toast.status === "error" && toast.onRetry ? (
            <button
              type="button"
              onClick={toast.onRetry}
              className="af-button-secondary min-h-11 px-4 text-small"
            >
              Retry
            </button>
          ) : null}
          {toast.status === "loading" ? null : (
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={dismiss}
              className="af-icon-button size-11 shrink-0 bg-transparent shadow-none"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          )}
        </div>
      ) : null}
    </section>
  );
}

const MARKS: Record<Status, { readonly Mark: LucideIcon; readonly className: string }> = {
  loading: { Mark: LoaderCircle, className: "bg-ink/10 text-ink" },
  success: { Mark: Check, className: "bg-success text-canvas" },
  error: { Mark: CircleAlert, className: "bg-blocked text-canvas" },
};

/** What is going on, as a mark that springs in whenever it changes. The title says the same. */
function StatusMark({ status }: { readonly status: Status }) {
  const { Mark, className } = MARKS[status];
  return (
    <span
      aria-hidden="true"
      className={`af-spring-in flex size-10 shrink-0 items-center justify-center rounded-full ${className}`}
    >
      <Mark
        className={`size-5 ${status === "loading" ? "animate-spin" : ""}`}
        strokeWidth={status === "loading" ? 2.5 : 3}
      />
    </span>
  );
}
