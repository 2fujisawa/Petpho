"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ImageOff, LayoutGrid } from "lucide-react";
import { type Library } from "@/hooks/useLibrary";
import { type Generator } from "@/hooks/useGenerator";
import { type Editor } from "@/hooks/useEditor";
import { parseAspectRatio } from "@/lib/geometry";
import { CreatePanel } from "../CreatePanel";
import { ResultStrip } from "../ResultStrip";
import type { PanelToggle } from "../SidePanel";
import { CAPTION, CloseButton, CompareButton, ModelBadge, NotSavedBadge, Pane, RoundAction, Working, picture } from "../Stage";
import { UploadCard } from "../UploadCard";
import { frameShape } from "../ui";

// Landing tab: the photo, then the portrait made from it, everything made so far
// underneath, and the settings on the right. A photo can be dropped anywhere.
export function CreateView({ generator, library, editing, onOpenImage, onBrowseOriginals, onDashboard,
  arrowKeys, banner, panel }: {
  generator: Generator;
  library: Library;
  editing: Editor;
  onOpenImage: (url: string) => void;
  onBrowseOriginals: () => void;
  onDashboard: () => void;
  // Off while something on top of the page is using them.
  arrowKeys: boolean;
  // Sits over the stage only, so the panel keeps the full height of the page.
  banner: ReactNode;
  panel: PanelToggle;
}) {
  const {
    photo, photoPreview, photoZoom, aspectRatio, pending, dragging, setDragging, handleDrop,
    handleGenerate, cancelGeneration, photoFor, clearPhoto,
  } = generator;
  const { history, viewing, setViewing, brokenImages, markBroken, removeFromHistory } = library;
  const { editJobs, dismissJob } = editing;
  const pageRef = useRef<HTMLDivElement>(null);
  const [compare, setCompare] = useState(false);

  const index = history.findIndex((img) => img.url === viewing);
  const result = index === -1 ? null : history[index];
  const before = result ? photoFor(result) : photoPreview;
  const comparing = compare && result !== null && before !== null;

  // A batch keeps the shape it was started with, whatever is picked meanwhile.
  const aspect = parseAspectRatio(pending?.aspectRatio ?? aspectRatio);

  function step(delta: number) {
    if (history.length === 0) return;
    const next = index === -1 ? 0 : (index + delta + history.length) % history.length;
    setViewing(history[next].url);
  }

  useEffect(() => {
    if (!arrowKeys) return;
    function onKey(e: KeyboardEvent) {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      // Typing and sliders have their own use for the arrows.
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select")) return;
      step(e.key === "ArrowLeft" ? -1 : 1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function generate() {
    if (!photo || pending) return;
    // On small screens the settings sit below the stage: go back up to it.
    pageRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    setCompare(false);
    void handleGenerate();
  }

  return (
    <div
      ref={pageRef}
      className="flex min-h-0 flex-1 flex-col overflow-y-auto animate-fade-in lg:flex-row lg:overflow-hidden"
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false); }}
      onDrop={handleDrop}
    >
      <h1 className="sr-only">Create a portrait</h1>

      <div className="flex min-w-0 flex-shrink-0 flex-col lg:flex-1">
        {banner}
        <section aria-label="Portrait"
          className={`flex h-[56vh] min-h-0 flex-col gap-4 p-5 pb-9 transition-shadow sm:h-[62vh] lg:h-auto lg:flex-1 lg:px-9 lg:pb-5 ${
            dragging ? "ring-4 ring-inset ring-brand/40" : ""
          }`}>
          {!before && !result && !pending ? (
            <UploadCard generator={generator} onBrowseOriginals={onBrowseOriginals} />
          ) : (
            <div className={`grid min-h-0 flex-1 gap-3 sm:gap-5 ${comparing ? "grid-cols-2" : "grid-cols-1"}`}>
              {comparing && before && (
                <Pane title={result?.sourceUrl ? "Before" : "Original"}>
                  <img key={before} src={before} alt="Before" className={picture} />
                </Pane>
              )}

              {result ? (
                <Pane title={
                  <>
                    {result.model && <span className={comparing ? "@max-[200px]:hidden" : ""}><ModelBadge id={result.model} /></span>}
                    {history.length > 1 && (
                      <span className="hidden font-medium text-zinc-600 @min-[340px]:inline">{index + 1} of {history.length}</span>
                    )}
                    <NotSavedBadge url={result.url} className="@max-[270px]:hidden" />
                    {before && !brokenImages.has(result.url) && (
                      <CompareButton pressed={compare} onClick={() => setCompare((v) => !v)} />
                    )}
                  </>
                }>
                  {brokenImages.has(result.url) ? (
                    <div className="flex flex-col items-center gap-3 text-sm text-zinc-600">
                      <ImageOff size={28} strokeWidth={1.5} aria-hidden />
                      This image won’t load.
                      <button type="button" onClick={() => removeFromHistory(result.url)}
                        className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100">
                        Remove
                      </button>
                    </div>
                  ) : (
                    <div className="relative">
                      <img key={result.url} src={result.url} alt={result.prompt || "Portrait"} title="Click to enlarge"
                        onClick={() => onOpenImage(result.url)} onError={() => markBroken(result.url)}
                        className={`${picture} cursor-zoom-in`} />
                      {!comparing && <CloseButton name="Close this portrait" onClick={() => setViewing(null)} />}
                    </div>
                  )}
                </Pane>
              ) : (
                // One frame from photo to portrait. Until there's a result it
                // shows the photo as it will be sent: this shape, pet this big.
                <Pane title={pending ? <ModelBadge id={pending.model} /> : "Your photo"}>
                  <div className={`shape-frame gradient-card relative rounded-[20px] p-1.5 animate-scale-in ${
                    pending ? "animate-glow-pulse" : "shadow-[0_10px_30px_rgba(160,80,10,0.14)]"
                  }`} style={frameShape(aspect, CAPTION)}>
                    <div className="relative flex h-full items-center justify-center overflow-hidden rounded-[13px]">
                      {before && (
                        <img src={before} alt="Your pet"
                          className={`object-contain transition-[width,height,filter] duration-300 ${pending ? "blur-md" : ""}`}
                          style={{ width: `${photoZoom * 100}%`, height: `${photoZoom * 100}%` }} />
                      )}
                      {pending && (
                        <Working since={pending.startedAt}
                          title={`Making ${pending.count === 1 ? "your portrait" : `${pending.count} portraits`}`}
                          onCancel={cancelGeneration} />
                      )}
                    </div>
                    {!pending && <CloseButton name="Take this photo out" onClick={clearPhoto} />}
                  </div>
                </Pane>
              )}
            </div>
          )}

          {(history.length > 0 || pending || editJobs.length > 0) && (
            <div className="flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-5">
              <ResultStrip
                library={library}
                viewing={result?.url ?? null}
                editJobs={editJobs}
                onView={setViewing}
                onDismissJob={dismissJob}
                setup={{ photo: photoPreview, making: pending?.count ?? 0, onShow: () => setViewing(null) }}
              />
              {/* Phones only have room for this under a finished portrait. */}
              <div className={`flex-shrink-0 animate-fade-up ${result ? "flex" : "hidden sm:flex"}`}>
                <RoundAction name="Dashboard" Icon={LayoutGrid} onClick={onDashboard} />
              </div>
            </div>
          )}
        </section>
      </div>

      <CreatePanel generator={generator} viewed={result} onGenerate={generate} panel={panel} />
    </div>
  );
}
