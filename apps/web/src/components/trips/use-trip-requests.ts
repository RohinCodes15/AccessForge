import { useEffect, useRef, useState } from "react";
import { tripRequest, type PageMeta } from "@/lib/trips-api";

type Read<T> = { readonly data?: T; readonly meta?: PageMeta; readonly error?: string };

/** Loads one address of the trip service, and again on `reload`. */
export function useRead<T>(path: string) {
  const [result, setResult] = useState<Read<T>>({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    tripRequest<T>(path, { signal: controller.signal })
      .then((loaded) => {
        if (!controller.signal.aborted) setResult(loaded);
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) setResult({ error: error.message });
      });
    return () => controller.abort();
  }, [path, attempt]);
  return {
    ...result,
    reload: () => {
      setResult({});
      setAttempt((count) => count + 1);
    },
  };
}

/** Runs one write at a time and keeps its error. */
export function useWrite() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The request failed. Please try again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { busy, error, run };
}
