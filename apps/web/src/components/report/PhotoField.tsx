"use client";

import { m } from "motion/react";
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type ReactNode,
} from "react";
import { MOTION_DURATION_S, MOTION_EASE_ENTER } from "@/components/motion/motion-tokens";
import { cleanPhoto } from "@/lib/photo";
import { photoError, PHOTO_ACCEPT } from "@/lib/report";
import { FieldError } from "./ReportField";

type Props = {
  readonly error?: string;
  readonly onError: (error: string | undefined) => void;
  /** The cleaned photo to send, or null while there is none. */
  readonly onPhotoChange: (photo: Blob | null) => void;
  readonly onPreparing: (isPreparing: boolean) => void;
  readonly children?: ReactNode;
};

type Preview = { url: string; name: string };

const PREVIEW_START_SCALE = 0.96;
const FILE_CLASS =
  "min-h-11 max-w-full text-sm text-ink file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-lg file:border file:border-control file:bg-surface file:px-4 file:font-semibold file:text-ink hover:file:border-ink";

export function PhotoField({ error, onError, onPhotoChange, onPreparing, children }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const latest = useRef(0);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [isPreparing, setIsPreparing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview.url);
    },
    [preview],
  );
  function prepare(isBusy: boolean) {
    setIsPreparing(isBusy);
    onPreparing(isBusy);
  }
  function clear() {
    latest.current += 1; // A photo still being prepared must not come back.
    setPreview(null);
    onPhotoChange(null);
    prepare(false);
  }
  async function choose(file: File | undefined) {
    clear();
    const problem = photoError(file);
    onError(problem);
    if (!file || problem) return;
    const id = latest.current;
    prepare(true);
    try {
      const photo = await cleanPhoto(file);
      if (id !== latest.current) return;
      setPreview({ url: URL.createObjectURL(photo), name: file.name });
      onPhotoChange(photo);
    } catch (reason) {
      if (id !== latest.current) return;
      console.error("Photo could not be prepared", reason);
      onError("This file could not be opened as a photo. Choose another file.");
    }
    prepare(false);
  }
  function chooseFrom(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Lets the same file be chosen again, and keeps the two inputs from both looking filled.
    event.target.value = "";
    // Closing the camera without a photo keeps the current one.
    if (file) void choose(file);
  }
  function remove() {
    clear();
    onError(undefined);
    input.current?.focus();
  }
  // Dropping is a shortcut for pointer users; the file input stays the accessible way in.
  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    void choose(event.dataTransfer.files[0]);
  }
  return (
    <div>
      <label htmlFor="report-photo" className="font-medium text-ink">
        Photo (optional)
      </label>
      <p id="photo-help" className="mt-1 text-sm text-muted">
        Up to 25 MiB. Your device shrinks the photo and removes its location data before sending.
        Only reviewers can open it. Avoid faces, number plates, and other personal information.
      </p>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={drop}
        className={`mt-2 flex flex-col items-start gap-3 rounded-xl border-2 border-dashed p-4 transition-colors duration-150 sm:flex-row sm:flex-wrap sm:items-center ${
          isDragging
            ? "border-accent bg-accent-soft"
            : error
              ? "border-warning bg-surface"
              : "border-control bg-surface"
        }`}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`size-6 shrink-0 transition-transform duration-150 ${isDragging ? "-translate-y-0.5 text-accent" : "text-muted"}`}
        >
          <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3M12 4v11M7.5 8.5 12 4l4.5 4.5" />
        </svg>
        <input
          ref={input}
          id="report-photo"
          type="file"
          accept={PHOTO_ACCEPT}
          onChange={chooseFrom}
          className={FILE_CLASS}
          aria-invalid={Boolean(error)}
          aria-describedby={`photo-help${error ? " report-photo-error" : ""}`}
        />
        {/* On a phone `capture` opens the back camera; elsewhere it is one more file button. */}
        <button
          type="button"
          className="af-button-secondary pointer-fine:hidden"
          onClick={() => camera.current?.click()}
        >
          Take a photo
        </button>
        <input
          ref={camera}
          type="file"
          accept={PHOTO_ACCEPT}
          capture="environment"
          hidden
          data-testid="camera-input"
          onChange={chooseFrom}
        />
        <span aria-hidden="true" className="text-sm text-muted pointer-coarse:hidden">
          or drop a photo here
        </span>
      </div>
      <FieldError id="report-photo-error" error={error} />
      <p role="status" className="text-sm text-muted">
        {isPreparing ? "Preparing the photo…" : ""}
      </p>
      {/* Entrance only: a removed photo leaves at once, so its revoked URL is never shown. */}
      {preview ? (
        <m.figure
          key={preview.url}
          className="mt-3"
          initial={{ opacity: 0, scale: PREVIEW_START_SCALE }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: MOTION_DURATION_S.interactive, ease: MOTION_EASE_ENTER }}
        >
          {/* A local object URL is not compatible with Next's image optimization. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={preview.url}
            alt="Preview of selected photo"
            className="max-h-64 max-w-full rounded-xl object-contain shadow-card"
          />
          <figcaption className="mt-1 text-sm break-all text-muted">{preview.name}</figcaption>
        </m.figure>
      ) : null}
      {preview ? children : null}
      {preview || error ? (
        <button type="button" onClick={remove} className="af-button-secondary mt-2">
          Remove photo
        </button>
      ) : null}
    </div>
  );
}
