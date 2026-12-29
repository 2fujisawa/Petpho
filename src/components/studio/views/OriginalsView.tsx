"use client";

import Image from "next/image";
import { downloadImage, formatDate } from "@/lib/browser";
import { type Library } from "@/hooks/useLibrary";
import { PhotoGrid } from "../PhotoGrid";
import { overlayChip, SelectToolbar } from "../ui";

// The uploaded pet photos, ready to reuse.
export function OriginalsView({ library, onReuse }: {
  library: Library;
  onReuse: (url: string) => void;
}) {
  const {
    selectMode, selectedUrls, originalPhotos,
    toggleSelected, selectAllVisible, bulkDeleteSelectedOriginals, toggleSelectMode,
  } = library;

  return (
    <section className="flex-1 overflow-y-auto px-6 py-5 animate-fade-in">
      <h1 className="sr-only">Original photos</h1>
      {originalPhotos.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-32 gap-4">
          <div className="animate-float logo-glow">
            <Image src="/logo.png" alt="Petpho mascot" width={120} height={120} className="w-28 h-28" />
          </div>
          <p className="text-base font-semibold text-zinc-700">No original photos yet</p>
          <p className="text-sm text-zinc-600">Upload a pet photo on Create and it&apos;ll show up here</p>
        </div>
      ) : (
        <PhotoGrid toolbar={
          <SelectToolbar
            selectMode={selectMode}
            selectedCount={selectedUrls.size}
            onToggle={toggleSelectMode}
            onSelectAll={() => selectAllVisible(originalPhotos)}
            onDelete={bulkDeleteSelectedOriginals}
          />
        }>
          {originalPhotos.map((photo, i) => {
            const selected = selectedUrls.has(photo.url);
            return (
              <div key={`orig-${photo.url}`}
                className="gradient-card card-glow rounded-[20px] p-1.5 break-inside-avoid animate-fade-up"
                style={{ animationDelay: `${Math.min(i * 35, 350)}ms` }}>
              <div
                className={`group relative rounded-[13px] overflow-hidden bg-white cursor-pointer transition-opacity duration-150 ${
                  selectMode && !selected ? "opacity-60" : ""
                } ${selected ? "ring-2 ring-brand" : ""}`}
                onClick={() => {
                  if (selectMode) { toggleSelected(photo.url); return; }
                  onReuse(photo.url);
                }}>
                <img src={photo.url} alt="Original upload" loading="lazy" decoding="async" className="w-full h-auto object-cover" />
                {selectMode && (
                  <div className={`absolute top-2 right-2 z-10 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${
                    selected ? "bg-brand border-brand" : "bg-white/70 border-white backdrop-blur-sm"
                  }`}>
                    {selected && <span className="text-black text-[10px] leading-none">✓</span>}
                  </div>
                )}
                {!selectMode && (
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col justify-end p-3">
                    <div className="flex gap-1.5 flex-wrap items-center">
                      <span className="text-xs font-semibold text-black bg-brand px-2.5 py-1 rounded-full">
                        ↻ Use this photo
                      </span>
                      <button
                        onClick={(e) => { e.stopPropagation(); downloadImage(photo.url); }}
                        title="Download the original at full size"
                        className={`text-xs w-6 h-6 flex items-center justify-center rounded-full ${overlayChip}`}>
                        ↓
                      </button>
                    </div>
                  </div>
                )}
                {formatDate(photo.createdAt) && (
                  <div className="absolute bottom-2 right-2 pointer-events-none">
                    <span className="text-[10px] bg-black/60 text-white/90 px-2 py-0.5 rounded-full font-medium">
                      {formatDate(photo.createdAt)}
                    </span>
                  </div>
                )}
              </div>
              </div>
            );
          })}
        </PhotoGrid>
      )}
    </section>
  );
}
