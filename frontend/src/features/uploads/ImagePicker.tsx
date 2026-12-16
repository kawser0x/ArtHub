"use client";
import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import AppButton from "../../components/ui/AppButton";
import StatusBadge from "../../components/ui/StatusBadge";
import {
  uploadImage,
  validateImage,
  type Purpose,
  type Upload,
} from "./uploadImage";
import "./uploads.css";

type Props = {
  purpose: Purpose;
  name?: string;
  onChange?: (value: Upload | null, pending: boolean) => void;
};

// The parent form can read the hidden ID again after a failed save.
export default function ImagePicker({
  purpose,
  name = "uploadId",
  onChange,
}: Props) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const [saved, setSaved] = useState<Upload | null>(null);
  const [selection, setSelection] = useState<{
    file: File;
    url: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(false);
  const [ready, setReady] = useState(false);
  const [broken, setBroken] = useState(false);
  const [dragging, setDragging] = useState(false);
  const title = purpose === "avatar" ? "Avatar" : "Artwork";
  const preview = selection?.url ?? saved?.url;
  useEffect(
    () => () => {
      if (selection) URL.revokeObjectURL(selection.url);
    },
    [selection],
  );
  useEffect(() => () => request.current?.abort(), []);

  function choose(file?: File) {
    if (!file || busy) return;
    const problem = validateImage(file);
    if (problem) {
      setError(problem);
      return;
    }
    setReady(false);
    setRetry(false);
    setBroken(false);
    setError("");
    setSelection({ file, url: URL.createObjectURL(file) });
    onChange?.(null, true);
  }
  function clear() {
    setSelection(null);
    setError("");
    setRetry(false);
    setBroken(false);
    if (!selection) setSaved(null);
    onChange?.(selection ? saved : null, false);
  }
  async function send() {
    if (!selection || !ready || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    try {
      const result = await uploadImage(
        selection.file,
        purpose,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setSaved(result);
      setSelection(null);
      setRetry(false);
      onChange?.(result, false);
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(
        err instanceof Error &&
          !(err instanceof TypeError) &&
          !(err instanceof DOMException)
          ? err.message
          : "Couldn’t reach the upload service. Please retry.",
      );
      setRetry(true);
    } finally {
      request.current = null;
      setBusy(false);
    }
  }

  return (
    <fieldset className="image-picker" disabled={busy} aria-busy={busy}>
      <legend>{title} image</legend>
      <p id={id}>JPEG, PNG or WebP · Up to 5 MiB and 24 megapixels</p>
      <div
        className="image-drop"
        data-dragging={dragging}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (event.dataTransfer.files.length === 1)
            choose(event.dataTransfer.files[0]);
          else setError("Choose one image at a time.");
        }}
      >
        {preview && !broken ? (
          <Image
            key={preview}
            unoptimized
            width={280}
            height={180}
            className={purpose === "avatar" ? "avatar-preview" : "art-preview"}
            alt={title + " preview"}
            src={preview}
            onLoad={(event) => {
              if (!selection) return;
              const image = event.currentTarget;
              if (image.naturalWidth * image.naturalHeight > 24000000) {
                setError("Choose an image up to 24 megapixels.");
                setBroken(true);
                return;
              }
              setReady(true);
            }}
            onError={() => {
              setBroken(true);
              setError(
                selection
                  ? "Can’t preview this file. Choose a valid image."
                  : "Hosted preview unavailable. Your upload is saved.",
              );
            }}
          />
        ) : (
          <svg
            aria-hidden="true"
            viewBox="0 0 32 32"
            width="38"
            height="38"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
          >
            <rect x="3" y="4" width="26" height="24" rx="4" />
            <circle cx="11" cy="12" r="3" />
            <path d="m4 24 7-6 4 3 7-8 7 8" />
          </svg>
        )}
        {selection && <span>{selection.file.name}</span>}
        <input
          ref={input}
          type="file"
          hidden
          accept="image/jpeg,image/png,image/webp"
          aria-label={title + " file"}
          aria-describedby={id}
          onChange={(event) => {
            choose(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <AppButton
          type="button"
          variant="secondary"
          isDisabled={busy}
          onPress={() => input.current?.click()}
        >
          {preview ? "Choose another" : "Choose image"}
        </AppButton>
        {!preview && <span>or drop an image here</span>}
      </div>
      {error && <p role="alert">{error}</p>}
      {saved && !selection && (
        <>
          <input type="hidden" name={name} value={saved.uploadId} />
          <div role="status">
            <StatusBadge status="success" label="Uploaded" />{" "}
            <a href={saved.url} target="_blank" rel="noreferrer">
              Open image ↗
            </a>
          </div>
        </>
      )}
      {selection && <p>Uploading makes this image public on imgBB.</p>}
      {preview && (
        <div className="flex flex-wrap gap-2">
          {selection && (
            <AppButton
              type="button"
              isDisabled={!ready || busy}
              busyLabel={busy ? "Uploading…" : undefined}
              onPress={send}
            >
              {retry ? "Retry upload" : "Upload image"}
            </AppButton>
          )}
          <AppButton
            type="button"
            variant="quiet"
            isDisabled={busy}
            onPress={clear}
          >
            {selection && saved ? "Keep previous image" : "Clear"}
          </AppButton>
        </div>
      )}
    </fieldset>
  );
}
