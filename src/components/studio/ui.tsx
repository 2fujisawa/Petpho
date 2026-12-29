"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { LayoutGrid } from "lucide-react";
import { parseAspectRatio } from "@/lib/geometry";

// ── Shared class strings ─────────────────────────────────────────────────
// One place for the recurring visual treatments so a tweak lands everywhere.
export const label = "text-xs font-semibold text-zinc-600";
export const floatCard =
  "gradient-card rounded-2xl shadow-[0_10px_30px_rgba(160,80,10,0.12)]";
// A tray of options where the chosen one is a raised white tile.
const segmented =
  "flex items-center gap-1 rounded-xl border border-black/[0.06] bg-white/70 p-1 shadow-sm backdrop-blur-sm";
const segment = (active: boolean) =>
  `rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-200 whitespace-nowrap ${
    active ? "bg-white text-zinc-900 shadow-sm ring-1 ring-black/[0.05]" : "text-zinc-600 hover:text-zinc-900"
  }`;
// Everything that floats over a thumbnail shares one neutral treatment — the
// badges aren't colour-coded by model any more.
export const overlayChip =
  "bg-white/15 hover:bg-white/30 backdrop-blur-sm text-white transition-colors";
export const errorBox =
  "text-xs text-red-700 bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2 animate-fade-in";

// The pill beside a main button.
export const quietPill =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full border border-brand/40 bg-white font-bold text-zinc-900 shadow-[0_4px_16px_rgba(160,80,10,0.1)] transition-colors hover:border-brand hover:bg-brand/15 disabled:cursor-not-allowed disabled:opacity-50";

// Transparency backdrop shown behind a cutout.
export function checkerboard(size: number): CSSProperties {
  const half = size / 2;
  const c = "#e4e4e7";
  return {
    backgroundImage: [
      `linear-gradient(45deg,${c} 25%,transparent 25%)`,
      `linear-gradient(-45deg,${c} 25%,transparent 25%)`,
      `linear-gradient(45deg,transparent 75%,${c} 75%)`,
      `linear-gradient(-45deg,transparent 75%,${c} 75%)`,
    ].join(","),
    backgroundSize: `${size}px ${size}px`,
    backgroundPosition: `0 0,0 ${half}px,${half}px -${half}px,-${half}px 0`,
  };
}

// ── Choices ────────────────────────────────────────────────────────

// One choice out of a few, with a highlight that slides to the chosen one.
export function Segmented<T extends string | number>({ title, value, options, onChange }: {
  title: string;
  value: T;
  options: { value: T; name: string; hint?: string }[];
  onChange: (value: T) => void;
}) {
  const index = options.findIndex((o) => o.value === value);
  return (
    <div role="group" aria-label={title} className="flex min-w-0 flex-col gap-2">
      <span className={label}>{title}</span>
      <div className="rounded-full border border-brand/25 bg-white p-1">
        <div className="relative grid" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
          {index >= 0 && (
            <span aria-hidden
              className="absolute inset-y-0 left-0 rounded-full bg-brand transition-transform duration-300 ease-[cubic-bezier(0.34,1.4,0.64,1)]"
              style={{ width: `${100 / options.length}%`, transform: `translateX(${index * 100}%)` }} />
          )}
          {options.map((o) => (
            <button key={o.value} type="button" onClick={() => onChange(o.value)} title={o.hint}
              aria-pressed={o.value === value}
              className={`relative flex min-h-9 items-center justify-center rounded-full px-1 text-xs font-semibold capitalize transition-colors ${
                o.value === value ? "text-black" : "text-zinc-600 hover:text-zinc-950"
              }`}>
              {o.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// The same choice as a row of round buttons: a picture with its name under it,
// or just the name when it's short enough to go inside.
export function RoundChoice<T extends string | number>({ title, value, options, onChange, inline, aside }: {
  title: string;
  // Sits at the far end of the title's line.
  aside?: ReactNode;
  // Title beside the buttons instead of above them.
  inline?: boolean;
  value: T;
  options: { value: T; name: string; hint?: string; icon?: ReactNode; disabled?: boolean }[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={title} className={inline ? "flex items-center justify-between gap-4" : "flex flex-col gap-2.5"}>
      {aside
        ? <div className="flex items-center justify-between"><span className={label}>{title}</span>{aside}</div>
        : <span className={label}>{title}</span>}
      <div className={`grid ${inline ? "gap-3" : ""}`} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map((o) => {
          const active = o.value === value;
          return (
            <button key={o.value} type="button" onClick={() => onChange(o.value)} title={o.hint} aria-pressed={active} disabled={o.disabled}
              className={`group flex flex-col items-center gap-2 text-center text-[11px] font-semibold leading-tight tracking-tight disabled:cursor-not-allowed disabled:opacity-40 ${
                active ? "text-zinc-950" : "text-zinc-600 hover:text-zinc-950"
              }`}>
              <span className={`flex items-center justify-center rounded-full transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
                o.icon ? "h-12 w-12" : "h-10 w-10 text-sm"
              } ${
                active
                  ? "scale-110 bg-brand text-black shadow-[0_8px_20px_rgba(246,126,18,0.4)]"
                  : "border border-brand/30 bg-white text-zinc-700 shadow-sm group-enabled:group-hover:-translate-y-0.5 group-enabled:group-hover:bg-brand/15"
              }`}>
                {o.icon ?? o.name}
              </span>
              {o.icon && o.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// A small outline in the proportions of the ratio it stands for.
export function RatioIcon({ ratio }: { ratio: string }) {
  const aspect = parseAspectRatio(ratio);
  return (
    <span aria-hidden className="block rounded-[3px] border-[1.75px] border-current"
      style={aspect > 1 ? { width: 20, height: 20 / aspect } : { width: 20 * aspect, height: 20 }} />
  );
}

// Sizes a .shape-frame to the largest box of this shape that fits its
// container, less any room taken by a caption.
export const frameShape = (aspect: number, caption = 0) =>
  ({ "--aspect": aspect, "--caption": `${caption}px` }) as CSSProperties;

// ── Gallery toolbar pieces ───────────────────────────────────────────────

const MIN_COLUMNS = 2;
const MAX_COLUMNS = 8;

export function GridSizeSlider({ columns, onChange }: { columns: number; onChange: (n: number) => void }) {
  // The handle follows the pointer freely; the grid changes at whole numbers.
  const [position, setPosition] = useState(columns);

  function moveTo(next: number) {
    const clamped = Math.min(MAX_COLUMNS, Math.max(MIN_COLUMNS, next));
    setPosition(clamped);
    if (Math.round(clamped) !== columns) onChange(Math.round(clamped));
  }

  return (
    <div className="flex items-center gap-2 h-10 bg-white/70 backdrop-blur-sm rounded-xl border border-black/[0.06] pl-3 pr-2 shadow-sm flex-shrink-0" title="Adjust how many photos show per row">
      <LayoutGrid size={14} aria-hidden className="text-zinc-500" />
      <input type="range" aria-label="Photos per row" min={MIN_COLUMNS} max={MAX_COLUMNS} step="any" value={position}
        aria-valuetext={String(columns)}
        onChange={(e) => moveTo(Number(e.target.value))}
        onKeyDown={(e) => {
          const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
          if (!step) return;
          e.preventDefault();
          moveTo(columns + step);
        }}
        className="w-32" />
      <span className="text-[11px] text-zinc-500 font-semibold w-4 text-center">{columns}</span>
    </div>
  );
}

export function SelectToolbar({
  selectMode, selectedCount, onToggle, onSelectAll, onDelete,
}: {
  selectMode: boolean;
  selectedCount: number;
  onToggle: () => void;
  onSelectAll: () => void;
  onDelete: () => void;
}) {
  if (!selectMode) {
    return (
      <button onClick={onToggle}
        className="h-10 rounded-xl border border-black/[0.06] bg-white/70 px-4 text-xs font-semibold text-zinc-700 shadow-sm backdrop-blur-sm transition-colors hover:bg-white hover:text-zinc-900 flex-shrink-0">
        Select
      </button>
    );
  }
  return (
    <div className={`${segmented} flex-shrink-0`}>
      <span className="px-2 text-xs text-zinc-600 font-medium whitespace-nowrap">{selectedCount} selected</span>
      <button onClick={onSelectAll}
        className={segment(true)}>
        Select all
      </button>
      <button onClick={onDelete} disabled={selectedCount === 0}
        className="text-xs px-3 py-1.5 rounded-lg font-semibold transition-all duration-200 bg-red-600 text-white hover:bg-red-500 disabled:opacity-40 disabled:cursor-not-allowed">
        Delete{selectedCount > 0 ? ` (${selectedCount})` : ""}
      </button>
      <button onClick={onToggle}
        className={segment(false)}>
        Cancel
      </button>
    </div>
  );
}
