"use client";

import { useCallback, useEffect, useState } from "react";
import { Columns2, X } from "lucide-react";
import type { GeneratedImage } from "@/types/studio";
import { comparePill } from "./Stage";

// Full-screen preview with arrow-key navigation through the gallery, and the
// original alongside when asked for.
export function Lightbox({
  url, images, originalOf, startWithOriginal, onChange,
}: {
  url: string;
  images: GeneratedImage[];
  originalOf: (img: GeneratedImage) => string | null;
  startWithOriginal: boolean;
  onChange: (url: string | null) => void;
}) {
  // Stays on while moving between images.
  const [showOriginal, setShowOriginal] = useState(startWithOriginal);
  const index = images.findIndex((img) => img.url === url);
  const original = index === -1 ? null : originalOf(images[index]);
  const sideBySide = showOriginal && original !== null;

  const navigate = useCallback((delta: number) => {
    if (index === -1) return;
    const next = images[index + delta];
    if (next) onChange(next.url);
  }, [index, images, onChange]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onChange(null);
      else if (e.key === "ArrowLeft") navigate(-1);
      else if (e.key === "ArrowRight") navigate(1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate, onChange]);

  return (
    <div role="dialog" aria-modal="true" aria-label="Image preview" className="fixed inset-0 bg-white/85 backdrop-blur-xl flex z-50 animate-fade-in"
      onClick={() => onChange(null)}>
      <button aria-label="Close" className="absolute top-4 right-4 text-zinc-600 hover:text-zinc-950 text-2xl bg-white shadow-md hover:shadow-lg w-10 h-10 rounded-full flex items-center justify-center transition-all z-10"
        onClick={() => onChange(null)}>
        ✕
      </button>

      <button
        aria-label="Previous image"
        onClick={(e) => { e.stopPropagation(); navigate(-1); }}
        disabled={index <= 0}
        className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-600 hover:text-zinc-950 text-2xl bg-white shadow-md hover:shadow-lg disabled:opacity-0 disabled:pointer-events-none w-10 h-10 rounded-full flex items-center justify-center transition-all z-10"
      >
        ‹
      </button>

      <div className="flex min-w-0 flex-1 flex-col items-center gap-5 px-8 py-8 sm:px-16">
        <div className="flex min-h-0 w-full flex-1 items-center justify-center gap-6">
          {sideBySide && (
            <img key={original} src={original} alt="Original"
              className="max-h-full min-w-0 max-w-[calc(50%-12px)] rounded-2xl object-contain shadow-2xl animate-scale-in"
              onClick={(e) => e.stopPropagation()} />
          )}
          <img src={url} alt="Preview"
            className={`max-h-full min-w-0 rounded-2xl object-contain shadow-2xl animate-scale-in ${sideBySide ? "max-w-[calc(50%-12px)]" : "max-w-full"}`}
            onClick={(e) => e.stopPropagation()} />
        </div>
        {original && (
          <button type="button" aria-pressed={showOriginal} onClick={(e) => { e.stopPropagation(); setShowOriginal((v) => !v); }}
            title={showOriginal ? "Hide the original" : "See the original next to it"}
            className={`${comparePill(showOriginal)} h-12 flex-shrink-0 px-6 text-sm`}>
            {showOriginal ? <X size={19} strokeWidth={2.25} aria-hidden /> : <Columns2 size={19} strokeWidth={2.25} aria-hidden />}
            Original
          </button>
        )}
      </div>

      <button
        aria-label="Next image"
        onClick={(e) => { e.stopPropagation(); navigate(1); }}
        disabled={index === -1 || index >= images.length - 1}
        className="absolute right-[6.5rem] top-1/2 -translate-y-1/2 text-zinc-600 hover:text-zinc-950 text-2xl bg-white shadow-md hover:shadow-lg disabled:opacity-0 disabled:pointer-events-none w-10 h-10 rounded-full flex items-center justify-center transition-all z-10"
      >
        ›
      </button>

      {images.length > 0 && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-24 flex-shrink-0 h-full overflow-y-auto flex flex-col gap-2 p-3 pt-16"
        >
          {images.map((img, i) => (
            <button key={`${img.url}-${i}`} onClick={() => onChange(img.url)}
              className={`relative rounded-lg overflow-hidden aspect-square flex-shrink-0 ring-2 transition-all duration-150 ${
                img.url === url
                  ? "ring-brand scale-[1.03]"
                  : "ring-transparent opacity-60 hover:opacity-100 hover:ring-black/20"
              }`}>
              <img src={img.url} alt="" className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
