"use client";

import { useState } from "react";
import { EDIT_MODELS, getEditModelConfig } from "@/lib/models";
import { ASPECT_RATIOS } from "@/lib/geometry";
import { type Library } from "@/hooks/useLibrary";
import { type Editor } from "@/hooks/useEditor";
import { InpaintCanvas } from "../canvas/InpaintCanvas";
import { ModelLogo } from "../ModelLogo";
import { PromptBox } from "../PromptBox";
import { ResultStrip } from "../ResultStrip";
import { SidePanel, type PanelToggle } from "../SidePanel";
import { RoundAction } from "../Stage";
import { RatioIcon, RoundChoice, Segmented, errorBox, floatCard, label, quietPill } from "../ui";
import { Brush, Eraser, LayoutGrid, Move, Scan, Sparkles, Trash2 } from "lucide-react";

// Output tiers the server upscales to (see RESOLUTION_PX in /api/inpaint).
const EDITOR_RESOLUTIONS = ["1K", "2K", "4K"];

// Brush over part of a photo and describe the change, or extend its canvas. The
// photos to choose from sit in a row underneath, or all at once behind "Show all".
export function EditorView({ editing, library, panel }: {
  editing: Editor;
  library: Library;
  panel: PanelToggle;
}) {
  const {
    editor, setEditor, setEditModel, editJobs, setEditorImgAspect, setEditorPhotoPos,
    editorPhotoScale, editorStageRef, draggingPhotoRef, brushSize, setBrushSize,
    setBrushTool, canvasZoom, setCanvasZoom, inpaintCanvasRef, editorViewRef,
    handleApplyInpaint, openEditor, editorPreviewAspect, editorPhotoW, editorPhotoH,
    editorPlaceable, editorTool, editorAreaStyle, clampPhotoPos, startPhotoResize,
    onPhotoResize, endPhotoResize, editorStageWidth, dismissJob,
  } = editing;
  const { history, brokenImages } = library;
  const [showAll, setShowAll] = useState(false);
  if (!editor) return null;
  const openUrl = editor.sourceImage.url;

  function pick(url: string) {
    setShowAll(false);
    const img = history.find((x) => x.url === url);
    if (img && url !== openUrl) openEditor(img);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto animate-fade-in lg:flex-row lg:overflow-hidden">

      {/* Center: canvas, with the photos underneath */}
      <div className="flex h-[68vh] min-w-0 flex-shrink-0 flex-col max-lg:pb-7 lg:h-auto lg:flex-1"
        onKeyDown={(e) => { if (e.key === "Escape") setShowAll(false); }}>
        <div className="flex-1 min-h-0 relative overflow-hidden flex flex-col">
        {/* Single scroll container for both axes. m-auto (not
            justify-center) keeps the card centred while it fits, without
            clipping an edge out of reach once zoomed past the viewport. */}
        <section ref={editorViewRef} className="flex-1 overflow-auto p-4 sm:p-6 flex [container-type:size]">
          <div className={`${floatCard} p-4 m-auto flex-shrink-0`}>
            <div
              ref={editorStageRef}
              className="relative select-none"
              style={{
                aspectRatio: `${editorPreviewAspect}`,
                width: editorStageWidth,
              }}
              onPointerMove={(e) => {
                if (!draggingPhotoRef.current || !editorStageRef.current) return;
                const rect = editorStageRef.current.getBoundingClientRect();
                const x = ((e.clientX - rect.left) / rect.width) * 100;
                const y = ((e.clientY - rect.top) / rect.height) * 100;
                setEditorPhotoPos(clampPhotoPos(x, y, editorPhotoW, editorPhotoH));
              }}
              onPointerUp={() => { draggingPhotoRef.current = false; }}
              onPointerLeave={() => { draggingPhotoRef.current = false; }}
            >
              {editor.aspectRatio !== "original" && (
                <div className="absolute inset-0 rounded-2xl border-2 border-dashed border-brand/60 pointer-events-none">
                  <span className="absolute top-2 left-2 text-[10px] font-semibold bg-brand text-black px-2 py-0.5 rounded-full">
                    {editor.aspectRatio} canvas
                  </span>
                </div>
              )}
              <div
                className={`absolute ${editorTool === "move" ? "ring-2 ring-brand cursor-move" : ""}`}
                style={{ ...editorAreaStyle, touchAction: "none" }}
                onPointerDown={(e) => {
                  if (editorTool !== "move") return;
                  draggingPhotoRef.current = true;
                  e.preventDefault();
                }}
              >
                <InpaintCanvas
                  key={editor.sourceImage.url}
                  ref={inpaintCanvasRef}
                  imageUrl={editor.sourceImage.url}
                  brushSize={brushSize}
                  tool={editorTool === "eraser" ? "eraser" : "brush"}
                  interactive={editorTool !== "move"}
                  onImageLoad={(w, h) => setEditorImgAspect(w / h)}
                />
                {editorTool === "move" && (
                  <>
                    {([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([sx, sy]) => (
                      <div
                        key={`${sx}${sy}`}
                        onPointerDown={(e) => startPhotoResize(e, sx, sy)}
                        onPointerMove={onPhotoResize}
                        onPointerUp={endPhotoResize}
                        className="absolute w-3 h-3 bg-white border-2 border-brand rounded-sm"
                        style={{
                          left: sx < 0 ? -6 : undefined,
                          right: sx > 0 ? -6 : undefined,
                          top: sy < 0 ? -6 : undefined,
                          bottom: sy > 0 ? -6 : undefined,
                          cursor: sx === sy ? "nwse-resize" : "nesw-resize",
                          touchAction: "none",
                        }}
                      />
                    ))}
                    <span className="absolute -top-6 left-1/2 -translate-x-1/2 text-[10px] font-semibold bg-brand text-black px-2 py-0.5 rounded-full whitespace-nowrap">
                      {Math.round(editorPhotoScale)}%
                    </span>
                  </>
                )}
              </div>

              {editorTool === "move" && (
                <div className="absolute -bottom-[34px] left-1/2 -translate-x-1/2 text-[11px] text-zinc-600 font-medium pointer-events-none whitespace-nowrap">
                  Drag to move · pull a corner to resize
                </div>
              )}
            </div>
          </div>
        </section>
        {/* Laid over the canvas rather than replacing it, so looking through the
            photos doesn't lose what's been brushed. */}
        {showAll && (
          <section aria-label="All photos" className="absolute inset-0 z-20 overflow-y-auto bg-white/95 p-6 animate-fade-in">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-4">
              {history.filter((img) => !brokenImages.has(img.url)).map((img, i) => (
                <button type="button" key={img.url} onClick={() => pick(img.url)}
                  aria-label={`Edit photo ${i + 1}`} aria-pressed={img.url === openUrl} title={img.prompt || "Untitled"}
                  className={`aspect-square overflow-hidden rounded-2xl shadow-md transition-all duration-200 ${
                    img.url === openUrl ? "ring-[3px] ring-brand" : "hover:-translate-y-0.5 hover:ring-2 hover:ring-brand/50"
                  }`}>
                  <img src={img.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          </section>
        )}
        </div>
        <div className="flex flex-shrink-0 items-center justify-center gap-5 px-6 pb-5">
          <ResultStrip library={library} viewing={openUrl} editJobs={editJobs} onView={pick} onDismissJob={dismissJob} />
          <div className="flex-shrink-0">
            <RoundAction name="Show all" Icon={LayoutGrid} pressed={showAll} onClick={() => setShowAll((v) => !v)} />
          </div>
        </div>
      </div>

      <SidePanel name="Edit settings" panel={panel} footer={
        <>
          {editor.error && <p role="alert" className={errorBox}>{editor.error}</p>}
          <PromptBox id="edit-prompt" title="What to change" value={editor.editPrompt} placeholder="Describe what to put in the brushed area…"
            onChange={(update) => setEditor((ed) => ed && { ...ed, editPrompt: update(ed.editPrompt) })}
            onSubmit={handleApplyInpaint}
            onError={(error) => setEditor((ed) => ed && { ...ed, error })} />
          <button type="button" onClick={handleApplyInpaint} disabled={!editor.editPrompt.trim()}
            title={editor.editPrompt.trim() ? "Runs in the background, so you can start another edit right away" : "Describe the change first"}
            className="btn-primary flex h-[52px] w-full items-center justify-center gap-2 rounded-full text-sm font-bold text-black disabled:cursor-not-allowed disabled:animate-none disabled:opacity-50">
            <Sparkles size={18} aria-hidden /> Apply Edit
          </button>
        </>
      }>
        <RoundChoice title="Tool" value={editorTool} onChange={setBrushTool}
          aside={
            <button type="button" onClick={() => inpaintCanvasRef.current?.clear()} title="Remove all your brushing"
              className={`${quietPill} h-8 px-3.5 text-xs`}>
              <Trash2 size={13} aria-hidden /> Clear
            </button>
          }
          options={[
            { value: "brush", name: "Brush", hint: "Paint over what you want to change", icon: <Brush size={20} strokeWidth={1.75} /> },
            { value: "eraser", name: "Eraser", hint: "Rub out some of your brushing", icon: <Eraser size={20} strokeWidth={1.75} /> },
            {
              value: "move", name: "Move & Scale", icon: <Move size={20} strokeWidth={1.75} />, disabled: !editorPlaceable,
              hint: editorPlaceable ? "Drag and resize the photo inside the new shape" : "Pick a new shape first, so there is room to move in",
            },
          ]} />

        <div className="grid grid-cols-2 gap-5 pb-1">
          <label className={`${label} flex flex-col gap-3`}>
            <span>Brush size: <span className="text-zinc-950">{brushSize}px</span></span>
            <input type="range" min={5} max={120} value={brushSize} onChange={(e) => setBrushSize(Number(e.target.value))} className="w-full" />
          </label>
          <label className={`${label} flex flex-col gap-3`}>
            <span>Zoom: <span className="text-zinc-950">{Math.round(canvasZoom * 100)}%</span></span>
            <input type="range" min={50} max={300} step={10} value={canvasZoom * 100} onChange={(e) => setCanvasZoom(Number(e.target.value) / 100)} className="w-full" />
          </label>
        </div>

        <RoundChoice title="AI model" value={editor.model}
          onChange={(id) => {
            setEditModel(id);
            setEditor((ed) => ed && { ...ed, model: id });
          }}
          options={EDIT_MODELS.map((m) => ({
            value: m.id, name: m.name, hint: `${m.provider} — ${m.description}`, icon: <ModelLogo id={m.id} />,
          }))} />
        <p className="-mt-1 text-[11px] leading-snug text-zinc-600">
          {getEditModelConfig(editor.model).usesMask
            ? "Repaints only what you brush. Best for touch-ups and removals."
            : "Better at adding new things, but redraws the whole image. Your brushing is only a hint."}
        </p>

        <RoundChoice title="Shape" value={editor.aspectRatio}
          onChange={(aspectRatio) => setEditor((ed) => ed && { ...ed, aspectRatio })}
          options={[
            { value: "original", name: "Original", hint: "Keep the photo's shape", icon: <Scan size={20} strokeWidth={1.75} /> },
            ...ASPECT_RATIOS.map((r) => ({ value: r, name: r, icon: <RatioIcon ratio={r} /> })),
          ]} />
        {editor.aspectRatio !== "original" && (
          <p className="-mt-1 text-[11px] leading-snug text-zinc-600">The dashed frame is the new shape. The AI fills in the extra space.</p>
        )}
        <Segmented title="Resolution" value={editor.resolution}
          onChange={(resolution) => setEditor((ed) => ed && { ...ed, resolution })}
          options={[
            { value: "original", name: "Original" },
            ...EDITOR_RESOLUTIONS.map((r) => ({ value: r, name: r, hint: `Upscales the result to ${r} after editing` })),
          ]} />
      </SidePanel>
    </div>
  );
}
