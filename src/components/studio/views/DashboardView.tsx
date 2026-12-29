"use client";

import Image from "next/image";
import { type Library } from "@/hooks/useLibrary";
import { type Editor } from "@/hooks/useEditor";
import { type Pending } from "@/hooks/useGenerator";
import type { GeneratedImage } from "@/types/studio";
import { ImageCard } from "../ImageCard";
import { PhotoGrid } from "../PhotoGrid";
import { SelectToolbar } from "../ui";
import { LoaderCircle } from "lucide-react";

// Everything ever made, in one grid.
export function DashboardView({ library, editing, pending, hasOriginal, onScene, onOpenImage, onCompare }: {
  library: Library;
  editing: Editor;
  pending: Pending | null;
  onScene: (img: GeneratedImage) => void;
  hasOriginal: (img: GeneratedImage) => boolean;
  onOpenImage: (url: string) => void;
  onCompare: (url: string) => void;
}) {
  const {
    history, brokenImages, selectMode, selectedUrls, markBroken, removeFromHistory, toggleSelected, selectAllVisible,
    bulkDeleteSelected, toggleSelectMode,
  } = library;
  const { openEditor } = editing;

  return (
    <section className="flex-1 overflow-y-auto px-6 py-5 animate-fade-in">
      <h1 className="sr-only">Dashboard</h1>
      {history.length === 0 && !pending ? (
        <div className="flex flex-col items-center justify-center py-32 gap-4">
          <div className="animate-float logo-glow">
            <Image src="/logo.png" alt="Petpho mascot" width={120} height={120} className="w-28 h-28" />
          </div>
          <p className="text-base font-semibold text-zinc-700">No images yet</p>
          <p className="text-sm text-zinc-600">Generate your first pet portrait</p>
        </div>
      ) : (
        <PhotoGrid toolbar={history.length > 0 &&
          <SelectToolbar
            selectMode={selectMode}
            selectedCount={selectedUrls.size}
            onToggle={toggleSelectMode}
            onSelectAll={() => selectAllVisible(history)}
            onDelete={bulkDeleteSelected}
          />
        }>
          {pending && Array.from({ length: pending.count }).map((_, i) => (
            <div key={`making-${i}`} role="status" aria-label="Making a portrait"
              className="skeleton flex items-center justify-center rounded-[20px]"
              style={{ aspectRatio: pending.aspectRatio.replace(":", "/") }}>
              <LoaderCircle size={28} aria-hidden className="animate-spin text-brand" />
            </div>
          ))}
          {history.map((img, i) => (
            <ImageCard
              key={`hist-${img.url}-${i}`}
              img={img}
              index={i}
              isBroken={brokenImages.has(img.url)}
              onBroken={() => markBroken(img.url)}
              onOpen={() => onOpenImage(img.url)}
              onEdit={() => openEditor(img)}
              onScene={() => onScene(img)}
              onRemove={() => removeFromHistory(img.url)}
              onCompare={hasOriginal(img) ? () => onCompare(img.url) : undefined}
              selectMode={selectMode}
              selected={selectedUrls.has(img.url)}
              onToggleSelect={() => toggleSelected(img.url)}
            />
          ))}
        </PhotoGrid>
      )}
    </section>
  );
}
