"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Camera, ClipboardPaste, ImagePlus, PawPrint, Plus, type LucideIcon } from "lucide-react";
import { type Generator } from "@/hooks/useGenerator";
import { parseAspectRatio } from "@/lib/geometry";
import { frameShape } from "./ui";

// One of the round buttons above the main one, counted up from it.
function DialItem({ name, Icon, place, open, onClick }: {
  name: string;
  Icon: LucideIcon;
  place: number;
  open: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick}
      className={`dial-item absolute left-1/2 flex h-12 w-12 items-center justify-center rounded-full bg-brand text-black shadow-[0_8px_22px_rgba(246,126,18,0.35)] hover:brightness-110 ${open ? "is-open" : ""}`}
      style={{ bottom: `calc(100% + ${16 + place * 60}px)`, transitionDelay: open ? `${place * 40}ms` : "0ms" }}>
      <Icon size={21} strokeWidth={1.75} aria-hidden />
      <span className="absolute left-full ml-3 whitespace-nowrap text-xs font-semibold text-zinc-800">{name}</span>
    </button>
  );
}

// The empty stage, in the shape the portrait will be. Click it, drop on it, or
// open the round button for the other ways to bring a photo in.
export function UploadCard({ generator, onBrowseOriginals }: { generator: Generator; onBrowseOriginals: () => void }) {
  const { aspectRatio, dragging, fileInputRef, handleFile, setError } = generator;
  const [open, setOpen] = useState(false);
  const cameraRef = useRef<HTMLInputElement>(null);
  const dialRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const onPointer = (e: PointerEvent) => { if (!dialRef.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  async function pasteFromClipboard() {
    try {
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find((t) => t.startsWith("image/"));
        if (type) return handleFile(new File([await item.getType(type)], "pasted-photo", { type }));
      }
      setError("There's no picture on your clipboard. Copy one first.");
    } catch {
      setError("The browser didn't allow reading the clipboard. Press ⌘V or Ctrl+V instead.");
    }
  }

  return (
    <div className="relative min-h-0 flex-1">
      <div className="absolute inset-0 flex items-center justify-center [container-type:size]">
        <div className={`shape-frame relative flex min-h-60 min-w-52 flex-col items-center justify-center gap-4 rounded-[32px] border-2 border-dashed p-4 text-center animate-scale-in ${
          dragging ? "border-brand bg-white" : "border-brand/40 bg-white/70 hover:border-brand hover:bg-white"
        }`} style={frameShape(parseAspectRatio(aspectRatio))}>
          <button type="button" aria-label="Choose a pet photo" onClick={() => fileInputRef.current?.click()}
            className="absolute inset-0 rounded-[30px]" />
          <div className={`pointer-events-none flex flex-col items-center gap-3 transition-opacity duration-200 ${open ? "opacity-0" : ""}`}>
            <span className="animate-float logo-glow">
              <Image src="/logo.png" alt="" width={128} height={128} className="h-[clamp(56px,20cqh,128px)] w-auto" priority />
            </span>
            <span className="text-lg font-bold leading-tight text-zinc-900">{dragging ? "Drop it here" : "Add a pet photo"}</span>
            <span className="text-sm text-zinc-600">Click, drop or paste</span>
          </div>

          <div ref={dialRef} className="relative">
            {/* Nearest the button first. */}
            <div inert={!open} onClick={() => setOpen(false)}>
              <DialItem name="Upload" Icon={ImagePlus} place={0} open={open} onClick={() => fileInputRef.current?.click()} />
              <DialItem name="Originals" Icon={PawPrint} place={1} open={open} onClick={onBrowseOriginals} />
              <DialItem name="Paste" Icon={ClipboardPaste} place={2} open={open} onClick={pasteFromClipboard} />
              {/* Only a phone or tablet has a camera to hand over to. */}
              <div className="hidden pointer-coarse:block">
                <DialItem name="Camera" Icon={Camera} place={3} open={open} onClick={() => cameraRef.current?.click()} />
              </div>
            </div>
            <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
              aria-label={open ? "Close" : "More ways to add a photo"}
              className="flex h-16 w-16 items-center justify-center rounded-full bg-brand text-black shadow-[0_10px_30px_rgba(246,126,18,0.4)] transition-[box-shadow,filter] hover:shadow-[0_12px_36px_rgba(246,126,18,0.55)] hover:brightness-105">
              <Plus size={28} strokeWidth={2.25} aria-hidden
                className={`transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${open ? "rotate-[135deg]" : ""}`} />
            </button>
          </div>
        </div>
      </div>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden"
        onChange={(e) => { const file = e.target.files?.[0]; if (file) handleFile(file); e.target.value = ""; }} />
    </div>
  );
}
