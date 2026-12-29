"use client";

import { Download, ImageOff, ImageIcon, PawPrint, Pencil } from "lucide-react";
import { isStored } from "@/lib/api";
import { downloadImage, formatDate } from "@/lib/browser";
import { getModelName } from "@/lib/models";
import type { GeneratedImage } from "@/types/studio";
import { ModelLogo } from "./ModelLogo";
import { overlayChip } from "./ui";

export function ImageCard({
  img, index, onOpen, onEdit, onScene, onRemove, onCompare, isBroken, onBroken,
  selectMode = false, selected = false, onToggleSelect,
}: {
  img: GeneratedImage;
  index: number;
  onOpen: () => void;
  onEdit: () => void;
  onScene: () => void;
  onRemove: () => void;
  // Left out when there is no original to compare with.
  onCompare?: () => void;
  isBroken: boolean;
  onBroken: () => void;
  selectMode?: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
}) {
  // Unknown for pictures recovered from storage, which keeps only the image.
  const modelName = img.model ? getModelName(img.model) : null;
  const date = formatDate(img.createdAt);

  return (
    <div className={`gradient-card self-start rounded-[20px] p-1.5 break-inside-avoid animate-fade-up ${isBroken ? "" : "card-glow"}`} style={{ animationDelay: `${Math.min(index * 35, 350)}ms` }}>
      <div
        className={`group relative rounded-[13px] overflow-hidden bg-white cursor-pointer transition-opacity duration-150 ${selectMode && !selected ? "opacity-60" : ""} ${selected ? "ring-2 ring-brand" : ""}`}
        onClick={() => {
          if (selectMode) { onToggleSelect?.(); return; }
          if (!isBroken) onOpen();
        }}
      >
        {selectMode && (
          <div className={`absolute top-2 right-2 z-10 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${
            selected ? "bg-brand border-brand" : "bg-white/70 border-white backdrop-blur-sm"
          }`}>
            {selected && <span className="text-black text-[10px] leading-none">✓</span>}
          </div>
        )}
        {isBroken ? (
          <div className="aspect-square flex flex-col items-center justify-center gap-2 p-4">
            <ImageOff size={26} strokeWidth={1.5} aria-hidden className="text-zinc-400" />
            <p className="text-xs text-zinc-500 font-medium">Expired</p>
            {!selectMode && (
              <button onClick={(e) => { e.stopPropagation(); onRemove(); }}
                className="text-xs bg-red-500/10 hover:bg-red-500/20 text-red-700 px-3 py-1 rounded-full transition-colors font-medium mt-1">
                Remove
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-hidden">
              {/* Plain <img>: these are user-generated remote files, so the
                  Next image optimizer has nothing to add. width/height reserve a
                  3:4 slot, the usual shape, so the page keeps its height as
                  photos load while scrolling. */}
              <img src={img.url} alt={img.prompt} width={768} height={1024}
                className="w-full h-auto object-cover transition-transform duration-500 ease-out group-hover:scale-[1.05]"
                loading={index === 0 ? "eager" : "lazy"} decoding="async" onError={onBroken} />
            </div>
            {/* Hover overlay */}
            {!selectMode && (
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col justify-end p-3 gap-2">
                <p className="text-xs text-white/90 line-clamp-2 font-medium leading-relaxed translate-y-2 group-hover:translate-y-0 transition-transform duration-300">
                  {img.prompt}
                </p>
                <div className="flex gap-1.5 flex-wrap translate-y-2 group-hover:translate-y-0 transition-transform duration-300 delay-[40ms]">
                  <button onClick={(e) => { e.stopPropagation(); onEdit(); }}
                    className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full font-semibold ${overlayChip}`}>
                    <Pencil size={12} aria-hidden /> Edit
                  </button>
                  <button onClick={(e) => { e.stopPropagation(); onScene(); }}
                    className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full font-semibold ${overlayChip}`}>
                    <ImageIcon size={12} aria-hidden /> Scene
                  </button>
                  {onCompare && (
                    <button onClick={(e) => { e.stopPropagation(); onCompare(); }}
                      className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full font-semibold ${overlayChip}`}>
                      <PawPrint size={12} aria-hidden /> Original
                    </button>
                  )}
                  <button onClick={(e) => { e.stopPropagation(); downloadImage(img.url); }} aria-label="Download"
                    className={`text-xs w-6 h-6 flex items-center justify-center rounded-full ${overlayChip}`}>
                    <Download size={12} aria-hidden />
                  </button>
                </div>
              </div>
            )}
            {/* Archiving failed: say so while the image can still be saved. */}
            {!isStored(img.url) && !selectMode && (
              <button onClick={(e) => { e.stopPropagation(); downloadImage(img.url); }}
                title="This image couldn't be archived and expires in about an hour. Click to download it."
                className="absolute top-2 right-2 z-10 inline-flex items-center gap-1 text-[11px] font-semibold bg-amber-400 text-amber-950 px-2.5 py-1 rounded-full">
                <Download size={12} aria-hidden /> Not saved
              </button>
            )}
            {/* Badges */}
            <div className="absolute top-2 left-2 right-2 flex justify-between items-start pointer-events-none">
              {img.sourceUrl && !selectMode && (
                <span className="text-[10px] bg-black/60 text-white/90 px-2 py-0.5 rounded-full font-semibold opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                  Edited
                </span>
              )}
            </div>
          </>
        )}
      </div>
      {(modelName || date) && (
        <div className="flex h-6 items-end justify-between gap-2 px-1 text-[11px] leading-4 text-zinc-600">
          <span className="flex min-w-0 items-center gap-1 font-medium text-zinc-800" title={modelName ?? undefined}>
            {img.model && modelName && <><ModelLogo id={img.model} size={12} /><span className="truncate">{modelName}</span></>}
          </span>
          <span className="flex-shrink-0">{date}</span>
        </div>
      )}
    </div>
  );
}
