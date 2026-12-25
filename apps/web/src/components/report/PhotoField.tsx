"use client";

import { Camera, ImagePlus, Trash2 } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type ReactNode,
} from "react";
import type { BarrierType } from "@/lib/barriers";
import { cleanPhoto } from "@/lib/photo";
import { photoError, PHOTO_ACCEPT } from "@/lib/report";
import { FieldError } from "./ReportField";
import { Viewfinder } from "./Viewfinder";

type Props = {
  readonly error?: string;
  /** The kind of barrier the empty camera points at. */
  readonly aim: BarrierType | null;
  readonly onError: (error: string | undefined) => void;
  /** The cleaned photo to send, or null while there is none. */
  readonly onPhotoChange: (photo: Blob | null) => void;
  readonly onPreparing: (isPreparing: boolean) => void;
  /** What can be done with the photo, right after its own buttons. */
  readonly children?: ReactNode;
};

type Preview = { url: string; name: string };

export function PhotoField({ error, aim, onError, onPhotoChange, onPreparing, children }: Props) {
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
    <div className="min-w-0">
      <label id="photo-label" htmlFor="report-photo" className="af-h3">
        Photo (optional)
      </label>
      <Viewfinder
        aim={aim}
        isClosing={isDragging || isPreparing}
        photo={preview ? <Photo key={preview.url} url={preview.url} /> : null}
        // Lower once there is a photo on wide screens, so the labels under it stay in view.
        className={`mt-4 aspect-[4/5] w-full sm:aspect-[4/3] lg:aspect-[4/5] ${
          preview ? "lg:max-h-[max(9rem,calc(100dvh-36rem))]" : "lg:max-h-[calc(100dvh-20rem)]"
        }`}
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={(event) => {
          // Also fires when the pointer passes onto something inside the frame.
          if (!event.currentTarget.contains(event.relatedTarget as Node | null))
            setIsDragging(false);
        }}
        onDrop={drop}
      >
        {isPreparing ? <span aria-hidden="true" className="af-scan absolute inset-0" /> : null}
        {preview ? null : (
          <p
            role="status"
            className="absolute inset-x-0 bottom-0 bg-linear-to-t from-abyss from-30% to-transparent px-10 pt-24 pb-12 text-center text-small font-semibold text-ink"
          >
            {isPreparing
              ? "Preparing the photo…"
              : isDragging
                ? "Drop the photo here"
                : "Show the barrier and some of the street around it."}
          </p>
        )}
      </Viewfinder>
      <FieldError id="report-photo-error" error={error} />
      <div className="mt-4 flex flex-wrap items-center gap-3 max-sm:gap-2 max-sm:[&>.af-button-secondary]:px-4 max-sm:[&>.af-button-secondary]:text-small">
        {/* On a phone `capture` opens the back camera; elsewhere it is one more file button. */}
        <button
          type="button"
          className="af-button-secondary pointer-fine:hidden"
          onClick={() => camera.current?.click()}
        >
          <Camera aria-hidden="true" className="size-5" />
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
        <span className="af-button-secondary has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-3 has-[:focus-visible]:outline-accent">
          <ImagePlus aria-hidden="true" className="size-5" />
          <span id="photo-action">{preview ? "Choose another" : "Choose a photo"}</span>
          {/* Unseen over the button drawn for it, so the click lands on the input itself. */}
          <input
            ref={input}
            id="report-photo"
            type="file"
            accept={PHOTO_ACCEPT}
            onChange={chooseFrom}
            className="absolute inset-0 size-full cursor-pointer opacity-0 file:cursor-pointer"
            aria-labelledby="photo-label photo-action"
            aria-invalid={Boolean(error)}
            aria-describedby={`photo-help${error ? " report-photo-error" : ""}`}
          />
        </span>
        {preview || error ? (
          <button type="button" onClick={remove} className="af-button-secondary">
            <Trash2 aria-hidden="true" className="size-5" />
            Remove photo
          </button>
        ) : (
          <span aria-hidden="true" className="text-small text-muted pointer-coarse:hidden">
            or drop one on the picture
          </span>
        )}
      </div>
      {preview ? children : null}
      {preview ? <p className="mt-3 text-small break-all text-muted">{preview.name}</p> : null}
      {preview ? (
        <p id="photo-suggest-help" className="mt-3 max-w-[60ch] text-small text-muted">
          The image model knows only missing curb ramps, broken surfaces and obstructions, and is
          often wrong, most of all on severity. Nothing is filled in until you confirm it.
        </p>
      ) : null}
      <p id="photo-help" className="mt-3 max-w-[60ch] text-small text-muted">
        Up to 25 MiB. An image model on your device suggests the barrier type and severity; the
        first photo downloads it, about 13 MB. Your device shrinks the photo and removes its
        location data before sending. Only reviewers can open it. Avoid faces, number plates and
        other personal information.
      </p>
    </div>
  );
}

/** The photo in the frame, in full, over a blurred copy of itself. The flash goes off once. */
function Photo({ url }: { readonly url: string }) {
  return (
    <div className="absolute inset-0 bg-abyss">
      {/* A local object URL is not compatible with Next's image optimization. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt=""
        className="absolute inset-0 size-full scale-110 object-cover opacity-45 blur-xl"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt="Preview of selected photo"
        className="absolute inset-0 size-full object-contain"
      />
      <span aria-hidden="true" className="af-flash absolute inset-0 bg-ink" />
    </div>
  );
}
