"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import { Columns2, Download, X, type LucideIcon } from "lucide-react";
import { isStored } from "@/lib/api";
import { downloadImage } from "@/lib/browser";
import { getModelName, type ModelId } from "@/lib/models";
import { Elapsed } from "./Elapsed";
import { ModelLogo } from "./ModelLogo";

// The pieces the Create and Scene stages are built from.

export const picture = "gradient-card max-h-[calc(100cqh-48px)] max-w-[100cqw] rounded-[20px] p-1.5 shadow-[0_10px_30px_rgba(160,80,10,0.14)] animate-scale-in";
// Height a Pane's caption takes, gap included.
export const CAPTION = 48;

// A caption, then a picture that takes whatever room is left without being
// cropped. Two of them side by side when comparing.
export function Pane({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div className="relative min-h-0 min-w-0 flex-1">
      <figure className="absolute inset-0 flex flex-col items-center justify-center gap-3 [container-type:size]">
        <figcaption className="flex h-9 flex-shrink-0 items-center gap-2 whitespace-nowrap text-xs font-semibold text-zinc-700">{title}</figcaption>
        {children}
      </figure>
    </div>
  );
}

export function ModelBadge({ id }: { id: ModelId }) {
  const name = getModelName(id);
  if (!name) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-brand/30 bg-white px-2.5 py-1 text-[11px] text-zinc-900">
      <ModelLogo id={id} size={13} /> {name}
    </span>
  );
}

// Archiving failed: say so while the image can still be saved.
export function NotSavedBadge({ url, className = "" }: { url: string; className?: string }) {
  if (isStored(url)) return null;
  return (
    <span className={className}>
      <button type="button" onClick={() => downloadImage(url)}
        title="This image couldn't be archived and expires in about an hour. Click to download it."
        className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-[11px] text-amber-950">
        <Download size={12} aria-hidden /> Not saved
      </button>
    </span>
  );
}

// Takes the picture it sits on off the stage.
export function CloseButton({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={name} title={name}
      className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white text-zinc-900 shadow-[0_4px_16px_rgba(0,0,0,0.25)] transition-colors hover:bg-zinc-900 hover:text-white">
      <X size={20} strokeWidth={2.25} aria-hidden />
    </button>
  );
}

// The button that brings in the original, on the stage and in the full-screen view.
export const comparePill = (pressed: boolean) =>
  `flex items-center justify-center gap-2 rounded-full font-bold shadow-[0_4px_16px_rgba(160,80,10,0.3)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-zinc-900 ${
    pressed ? "bg-zinc-900 text-white hover:bg-zinc-700" : "bg-brand text-black hover:bg-[#ff9335]"
  }`;

// Sits in the line above the picture, so it never covers it. Drops its label
// where that line is short.
export function CompareButton({ pressed, onClick }: { pressed: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label="Compare" aria-pressed={pressed}
      title={pressed ? "Hide the original" : "See the original next to it"}
      className={`${comparePill(pressed)} h-9 px-2.5 text-[13px] @min-[420px]:px-4`}>
      {pressed ? <X size={17} strokeWidth={2.25} aria-hidden /> : <Columns2 size={17} strokeWidth={2.25} aria-hidden />}
      <span className="hidden @min-[420px]:inline">Compare</span>
    </button>
  );
}

// `pressed` is for the ones that switch something on and off.
export function RoundAction({ name, Icon, onClick, pressed }: {
  name: string;
  Icon: LucideIcon;
  onClick: () => void;
  pressed?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} aria-pressed={pressed}
      className="group flex w-[72px] flex-col items-center gap-1.5 text-[11px] font-semibold text-zinc-700 hover:text-zinc-950">
      <span className={`flex h-11 w-11 items-center justify-center rounded-full shadow-[0_8px_20px_rgba(246,126,18,0.3)] transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-translate-y-0.5 group-hover:scale-105 ${
        pressed ? "bg-zinc-900 text-white" : "bg-brand text-black"
      }`}>
        <Icon size={18} strokeWidth={1.75} aria-hidden />
      </span>
      {name}
    </button>
  );
}

// Laid over a picture while the AI works on it.
export function Working({ title, since, onCancel }: { title: string; since?: number; onCancel?: () => void }) {
  return (
    <div role="status" className="making absolute inset-0 flex flex-col items-center justify-center gap-3 p-3 text-center animate-fade-in">
      <Image src="/logo.png" alt="" width={112} height={112} className="h-[clamp(40px,22cqh,112px)] w-auto animate-float" />
      <span className="text-base font-bold text-zinc-950">{title}…</span>
      <span className="h-1.5 w-2/3 max-w-52 overflow-hidden rounded-full bg-white">
        <span className="working-bar block h-full w-2/5 rounded-full bg-brand" />
      </span>
      {since !== undefined && <span className="text-xs font-semibold text-zinc-800"><Elapsed since={since} /></span>}
      {onCancel && (
        <button type="button" onClick={onCancel}
          className="mt-1 inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-5 text-sm font-bold text-zinc-900 shadow-[0_4px_16px_rgba(160,80,10,0.2)] transition-colors hover:bg-zinc-900 hover:text-white">
          <X size={16} strokeWidth={2.25} aria-hidden /> Cancel
        </button>
      )}
    </div>
  );
}
