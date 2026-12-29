"use client";

import { type Compose } from "@/hooks/useCompose";
import { CutoutRefiner } from "./canvas/CutoutRefiner";
import { label, quietPill, floatCard, errorBox } from "./ui";
import { Brush, Eraser, X } from "lucide-react";

const TOOLS = [
  { value: "erase", name: "Erase", Icon: Eraser },
  { value: "restore", name: "Bring back", Icon: Brush },
] as const;

const zoomButton =
  "flex h-9 min-w-9 items-center justify-center rounded-full px-2 text-xs font-bold text-zinc-700 transition-colors hover:bg-brand/15 hover:text-zinc-950";

// Manual touch-up of an automatic cutout.
export function CutoutDialog({ compose }: { compose: Compose }) {
  const {
    composeTarget, composeError, setRefining, refineTool, setRefineTool, refineBrush,
    setRefineBrush, savingRefine, refineZoom, setRefineZoom, refineDims, setRefineDims,
    refineViewRef, refinerRef, petOriginalUrl, fitRefineZoom, zoomRefine, applyRefinedCutout,
  } = compose;
  if (!composeTarget || !petOriginalUrl) return null;

  return (
    <div className="fixed inset-0 bg-zinc-900/30 backdrop-blur-md flex items-center justify-center z-50 p-6 animate-fade-in">
      <div className={`${floatCard} w-full max-w-5xl h-[90vh] p-5 flex flex-col gap-3 animate-scale-in`}>
        <div className="flex items-center justify-between gap-4 flex-shrink-0">
          <div>
            <h3 className="font-bold text-zinc-900 text-lg">Touch up the cutout</h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Erase leftover background, or bring back parts of the pet that got cut off
            </p>
          </div>
          <button type="button" onClick={() => setRefining(false)} aria-label="Close" title="Close"
            className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full text-zinc-700 transition-colors hover:bg-brand/15 hover:text-zinc-950">
            <X size={20} strokeWidth={2.25} aria-hidden />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 flex-shrink-0">
          <div role="group" aria-label="Tool" className="flex gap-2">
            {TOOLS.map(({ value, name, Icon }) => (
              <button key={value} type="button" onClick={() => setRefineTool(value)} aria-pressed={refineTool === value}
                className={`${quietPill} h-11 px-5 text-sm ${refineTool === value ? "!border-brand !bg-brand !text-black" : ""}`}>
                <Icon size={17} aria-hidden /> {name}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-1 w-36">
            <label className={label}>
              Brush size: <span className="text-zinc-950">{refineBrush}px</span>
            </label>
            <input type="range" min={5} max={120} value={refineBrush}
              onChange={(e) => setRefineBrush(Number(e.target.value))} className="w-full" />
          </div>

          {/* Zoom */}
          <div className="flex items-center rounded-full border border-brand/25 bg-white p-0.5">
            <button onClick={() => zoomRefine(1 / 1.25)} title="Zoom out"
              className={zoomButton}>
              −
            </button>
            <span className="text-[11px] font-semibold text-zinc-600 w-11 text-center tabular-nums">
              {Math.round(refineZoom * 100)}%
            </span>
            <button onClick={() => zoomRefine(1.25)} title="Zoom in"
              className={zoomButton}>
              +
            </button>
            <button onClick={() => setRefineZoom(fitRefineZoom(refineDims))} title="Fit the whole image in view"
              className={zoomButton}>
              Fit
            </button>
            <button onClick={() => setRefineZoom(1)} title="Actual size"
              className={zoomButton}>
              1:1
            </button>
          </div>

          <button onClick={() => refinerRef.current?.reset()}
            className={`${quietPill} h-11 px-5 text-sm`}>
            Reset
          </button>
        </div>

        <div
          ref={refineViewRef}
          className="flex-1 min-h-0 overflow-auto rounded-2xl bg-black/[0.03] ring-1 ring-black/[0.05] flex p-4"
        >
          <CutoutRefiner
            key={composeTarget.url}
            ref={refinerRef}
            cutoutUrl={composeTarget.url}
            originalUrl={petOriginalUrl}
            brushSize={refineBrush}
            tool={refineTool}
            zoom={refineZoom}
            onReady={(w, h) => {
              setRefineDims({ w, h });
              setRefineZoom(fitRefineZoom({ w, h }));
            }}
          />
        </div>

        {composeError && <p className={`${errorBox} flex-shrink-0`}>{composeError}</p>}

        <div className="flex flex-shrink-0 items-center justify-end gap-2">
          <p className="mr-auto text-[11px] text-zinc-600 max-sm:hidden">Scroll to resize the brush · ⌘/Ctrl + scroll to zoom</p>
          <button onClick={() => setRefining(false)}
            className={`${quietPill} h-12 px-6 text-sm`}>
            Cancel
          </button>
          <button onClick={applyRefinedCutout} disabled={savingRefine}
            className="btn-primary flex h-12 items-center justify-center gap-2 rounded-full px-8 text-sm font-bold text-black disabled:cursor-not-allowed disabled:opacity-50">
            {savingRefine
              ? (<><span className="w-3 h-3 border-2 border-black/25 border-t-black rounded-full animate-spin" />Saving…</>)
              : "Apply"}
          </button>
        </div>
      </div>
    </div>
  );
}
