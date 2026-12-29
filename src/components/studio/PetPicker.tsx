"use client";

import { useRef, useState } from "react";
import { LoaderCircle, Plus, Scissors, X } from "lucide-react";
import { type Compose } from "@/hooks/useCompose";
import { type Library } from "@/hooks/useLibrary";
import { isStored } from "@/lib/api";
import { checkerboard, errorBox } from "./ui";

// First step of a scene: which pet goes in it.
export function PetPicker({ compose, library }: { compose: Compose; library: Library }) {
  const { cutouts, rememberCutout, openCompose, uploadPet, uploadingPet, composeError } = compose;
  const { history, brokenImages, markBroken } = library;
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Cutouts of pets the gallery doesn't have: uploaded ones, and portraits that
  // expired before they could be stored.
  const inGallery = new Set(history.map((img) => img.url));
  const loose = Object.keys(cutouts)
    .filter((url) => !inGallery.has(url) && (!isStored(url) || url.includes("/petpho/cutouts/")))
    .reverse()
    .map((url) => ({ url, prompt: "Pet" }));
  const portraits = history.filter((img) => cutouts[img.url] || !brokenImages.has(img.url));
  const pets = [
    ...loose.map((img, i) => ({ img, name: `Use cutout ${i + 1}`, loose: true })),
    ...portraits.map((img, i) => ({ img, name: `Use portrait ${i + 1}`, loose: false })),
  ].filter(({ img }) => !brokenImages.has(cutouts[img.url]));

  return (
    <section aria-label="Pick a pet" className="min-h-0 flex-1 overflow-y-auto px-6 py-6 animate-fade-in"
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false); }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const file = e.dataTransfer.files[0];
        if (file && !uploadingPet) void uploadPet(file);
      }}>
      <h2 className="mb-5 text-lg font-bold text-zinc-900">Pick a pet to place in a scene</h2>
      {composeError && <p role="alert" className={`${errorBox} mb-4`}>{composeError}</p>}

      <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-4">
        <button type="button" onClick={() => fileRef.current?.click()} disabled={uploadingPet}
          className={`flex aspect-square flex-col items-center justify-center gap-3 rounded-[20px] border-2 border-dashed text-sm font-semibold text-zinc-800 transition-colors ${
            dragging ? "border-brand bg-white" : "border-brand/50 bg-white/70 hover:border-brand hover:bg-white"
          }`}>
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand text-black shadow-[0_8px_22px_rgba(246,126,18,0.35)]">
            {uploadingPet
              ? <LoaderCircle size={24} aria-hidden className="animate-spin" />
              : <Plus size={26} strokeWidth={2.25} aria-hidden />}
          </span>
          {uploadingPet ? "Uploading…" : "Upload a pet"}
        </button>
        {pets.map(({ img, name, loose }, i) => {
          const cutout = cutouts[img.url];
          return (
            <div key={img.url} className="relative aspect-square animate-fade-up" style={{ animationDelay: `${Math.min(i * 30, 300)}ms` }}>
              <button type="button" onClick={() => openCompose(img)} aria-label={name} title={cutout && "Background removed"}
                className="gradient-card card-glow relative h-full w-full overflow-hidden rounded-[20px] p-1.5">
                <img src={cutout ?? img.url} alt="" loading="lazy" onError={() => markBroken(cutout ?? img.url)}
                  className={`h-full w-full rounded-[13px] ${cutout ? "object-contain" : "object-cover"}`}
                  style={cutout ? checkerboard(18) : undefined} />
                {cutout && (
                  <span className="absolute inset-x-0 bottom-3 mx-auto flex w-fit items-center gap-1 whitespace-nowrap rounded-full bg-brand px-2.5 py-1 text-[11px] font-semibold text-black">
                    <Scissors size={12} aria-hidden /> No background
                  </span>
                )}
              </button>
              {loose && (
                <button type="button" onClick={() => rememberCutout(img.url, null)} aria-label={`Remove cutout ${i + 1}`} title="Remove this cutout"
                  className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-white text-zinc-900 shadow-[0_4px_16px_rgba(0,0,0,0.25)] transition-colors hover:bg-zinc-900 hover:text-white">
                  <X size={16} strokeWidth={2.25} aria-hidden />
                </button>
              )}
            </div>
          );
        })}
      </div>
      <input ref={fileRef} type="file" accept="image/*" className="hidden"
        onChange={(e) => { const file = e.target.files?.[0]; if (file) void uploadPet(file); e.target.value = ""; }} />
    </section>
  );
}
