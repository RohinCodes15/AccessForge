import { useEffect, useState } from "react";

/** The latest answer for `key`, so an old city or trip never shows as the current one. */
type Loaded<T> = { readonly key: string; readonly data?: T; readonly error?: string };

export function useLoaded<T>(
  key: string,
  load: (signal: AbortSignal) => Promise<T>,
): Partial<Loaded<T>> {
  const [result, setResult] = useState<Loaded<T> | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ key, data });
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setResult({
          key,
          error: reason instanceof Error ? reason.message : "The service did not answer.",
        });
      });
    return () => controller.abort();
    // `key` names everything `load` depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return result?.key === key ? result : {};
}
