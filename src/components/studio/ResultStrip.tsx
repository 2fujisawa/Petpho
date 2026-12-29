"use client";

import { useEffect, useRef } from "react";
import { ImageOff, LoaderCircle, Plus } from "lucide-react";
import { getEditModelConfig, getModelName } from "@/lib/models";
import type { Library } from "@/hooks/useLibrary";
import type { EditJob } from "@/types/studio";

const tile = "relative h-16 w-16 flex-shrink-0 overflow-hidden rounded-xl transition-all duration-200";

// The row under the stage on Create and Edit: what's still being made, then
// everything made so far, newest first. Click one to put it on the stage.
export function ResultStrip({ library, viewing, editJobs, onView, onDismissJob, setup }: {
  library: Library;
  viewing: string | null;
  editJobs: EditJob[];
  onView: (url: string) => void;
  onDismissJob: (job: EditJob) => void;
  // Create only: the way back from a finished portrait to the one being set up
  // or made.
  setup?: { photo: string | null; making: number; onShow: () => void };
}) {
  const { history: images, brokenImages, markBroken } = library;
  const making = setup?.making ?? 0;
  const settingUp = !images.some((img) => img.url === viewing);
  const rowRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (activeRef.current) activeRef.current.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    else rowRef.current?.scrollTo({ left: 0, behavior: "smooth" });
  }, [viewing, making]);

  return (
    <div ref={rowRef} role="group" aria-label="Your portraits"
      className="flex min-w-0 max-w-full gap-3 overflow-x-auto p-1.5 animate-fade-up">
      {setup && making === 0 && (
        <button type="button" onClick={setup.onShow} aria-label="New portrait" title="New portrait" aria-pressed={settingUp}
          className={`${tile} flex items-center justify-center bg-white text-zinc-900 ${
            settingUp ? "ring-[3px] ring-brand" : "ring-2 ring-brand/40 hover:-translate-y-0.5 hover:ring-brand"
          }`}>
          {setup.photo && <img src={setup.photo} alt="" className="absolute inset-0 h-full w-full object-cover opacity-50" />}
          <Plus size={24} strokeWidth={2.25} aria-hidden className="relative" />
        </button>
      )}
      {Array.from({ length: making }).map((_, i) => (
        <button type="button" key={`making-${i}`} onClick={setup?.onShow} aria-label="Show the portrait being made"
          className={`${tile} skeleton flex items-center justify-center animate-scale-in ${settingUp ? "ring-2 ring-brand" : ""}`}>
          <LoaderCircle size={20} aria-hidden className="animate-spin text-brand" />
        </button>
      ))}
      {/* Edits finish in the background and land here, so show them on the
          way too, or leaving the editor makes them look lost. */}
      {editJobs.map((job) => (
        <button type="button" key={job.id} onClick={() => onDismissJob(job)}
          title={job.error ? `${job.error} Click to dismiss.` : `Editing with ${getEditModelConfig(job.model).name}…`}
          aria-label={job.error ? "Edit failed. Dismiss" : "Editing"}
          className={`${tile} ${job.error ? "ring-2 ring-red-500" : "cursor-default"}`}>
          <img src={job.thumbnailUrl} alt="" className="h-full w-full object-cover opacity-40" />
          <span className="absolute inset-0 flex items-center justify-center">
            {job.error
              ? <span className="text-xl font-bold leading-none text-red-600">!</span>
              : <LoaderCircle size={20} aria-hidden className="animate-spin text-brand" />}
          </span>
        </button>
      ))}
      {images.map((img, i) => {
        const active = img.url === viewing;
        return (
          <button type="button" key={img.url} ref={active ? activeRef : undefined} onClick={() => onView(img.url)}
            aria-label={`Portrait ${i + 1} of ${images.length}`} aria-pressed={active}
            title={(img.model && getModelName(img.model)) ?? undefined}
            className={`${tile} shadow-md animate-scale-in ${
              active ? "ring-[3px] ring-brand" : "hover:-translate-y-0.5 hover:ring-2 hover:ring-brand/50"
            }`}>
            {brokenImages.has(img.url)
              ? <span className="flex h-full items-center justify-center bg-zinc-100 text-zinc-500"><ImageOff size={18} aria-hidden /></span>
              : <img src={img.url} alt="" loading="lazy" onError={() => markBroken(img.url)} className="h-full w-full object-cover" />}
          </button>
        );
      })}
    </div>
  );
}
