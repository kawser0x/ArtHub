"use client";
import { useRef } from "react";
import { ArtworkImage, type Artwork } from "./Gallery";

export default function ArtworkViewer({ item }: { item: Artwork }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <div className="shop-viewer">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label="Enlarge artwork"
        onClick={() => dialog.current?.showModal()}
      >
        <ArtworkImage item={item} />
        <span>⤢ &nbsp; Enlarge</span>
      </button>
      <dialog ref={dialog} aria-label={item.title}>
        <div>
          <strong>{item.title}</strong>
          <button
            className="ah-button"
            aria-label="Close preview"
            onClick={() => dialog.current?.close()}
          >
            Close ×
          </button>
        </div>
        <ArtworkImage item={item} />
      </dialog>
    </div>
  );
}
