"use client";

import { useState, useRef } from "react";
import { DEFAULT_EDIT_MODEL, type ModelId } from "@/lib/models";
import { clamp, parseAspectRatio, letterboxSizePct, letterboxRect } from "@/lib/geometry";
import { useWheelBrushZoom } from "@/hooks/useWheelBrushZoom";
import { type GeneratedImage, type EditorState, type EditJob } from "@/types/studio";
import { type InpaintCanvasHandle } from "@/components/studio/canvas/InpaintCanvas";

// Inpaint editor: the open photo, brush and canvas placement, and the edits
// running in the background.
export function useEditor({ addImages, onAiResult, visible }: {
  addImages: (images: GeneratedImage[]) => void;
  onAiResult: (error?: string) => void;
  // False while Place in Scene covers the editor and its canvas is unmounted.
  visible: boolean;
}) {
  const [editor, setEditor] = useState<EditorState | null>(null);
  // Sticky across photos, so switching what you're editing keeps the model you
  // picked rather than snapping back to the default every time.
  const [editModel, setEditModel] = useState<ModelId>(DEFAULT_EDIT_MODEL);
  // Edits currently running (or that failed) — see EditJob above.
  const [editJobs, setEditJobs] = useState<EditJob[]>([]);
  // Natural aspect ratio of the photo currently in the editor — used to size
  // the Output Size guide frame around it (mirrors bgAspect in Compose).
  const [editorImgAspect, setEditorImgAspect] = useState<number | null>(null);
  // Cleared during render (not an effect) when the source photo changes, so
  // the guide frame never briefly shows the previous photo's shape — this is
  // React's own recommended pattern for resetting state when a prop changes.
  const [editorAspectForUrl, setEditorAspectForUrl] = useState<string | undefined>(undefined);
  if (editor && editor.sourceImage.url !== editorAspectForUrl) {
    setEditorAspectForUrl(editor.sourceImage.url);
    setEditorImgAspect(null);
  }
  // Where the photo sits inside an expanded output canvas, and how big it is
  // there (100 = as large as it can be without cropping). Only meaningful once
  // Output Size differs from the photo's own shape.
  const [editorPhotoPos, setEditorPhotoPos] = useState({ x: 50, y: 50 });
  const [editorPhotoScale, setEditorPhotoScale] = useState(100);
  // Reset placement whenever the photo or the target shape changes — the old
  // numbers describe a canvas that no longer exists. Render-time reset, same
  // pattern as above.
  const placementKey = editor ? `${editor.sourceImage.url}|${editor.aspectRatio}` : "";
  const [placementKeyState, setPlacementKeyState] = useState("");
  if (editor && placementKey !== placementKeyState) {
    setPlacementKeyState(placementKey);
    setEditorPhotoPos({ x: 50, y: 50 });
    setEditorPhotoScale(100);
  }
  const editorStageRef = useRef<HTMLDivElement>(null);
  const draggingPhotoRef = useRef(false);
  const photoResizeRef = useRef<{ sx: number; sy: number; ax: number; ay: number; ratio: number } | null>(null);
  const [brushSize, setBrushSize] = useState(30);
  const [brushTool, setBrushTool] = useState<"brush" | "eraser" | "move">("brush");
  const [canvasZoom, setCanvasZoom] = useState(1);
  const inpaintCanvasRef = useRef<InpaintCanvasHandle>(null);
  const editorViewRef = useRef<HTMLElement>(null);

  // Fire-and-forget by design: everything the request needs is captured into
  // `snapshot` up front, so the call runs entirely independent of `editor`
  // afterward. That's what makes it safe to fire several of these back to
  // back — switch model, switch photo, switch tabs entirely — each one keeps
  // running and lands in history on its own; none of them block or cancel
  // another. The result never yanks the screen back to the editor either, it
  // just shows up where the rest of the photos are.
  async function handleApplyInpaint() {
    if (!editor || !editor.editPrompt.trim()) return;
    const maskDataUrl = inpaintCanvasRef.current?.getMaskDataUrl();
    if (!maskDataUrl) return;

    const snapshot = {
      sourceUrl: editor.sourceImage.url,
      maskDataUrl,
      prompt: editor.editPrompt,
      aspectRatio: editor.aspectRatio,
      resolution: editor.resolution,
      model: editor.model,
      style: editor.sourceImage.style,
      photoX: editorPhotoPos.x,
      photoY: editorPhotoPos.y,
      photoScale: editorPhotoScale,
    };

    const job: EditJob = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      thumbnailUrl: snapshot.sourceUrl,
      model: snapshot.model,
    };
    setEditJobs((jobs) => [job, ...jobs]);
    // Clear the prompt so a second click can't resend the same text by
    // accident — the brush strokes are left alone, since reusing the same
    // masked region with a different model is exactly the point.
    setEditor((e) => e && e.sourceImage.url === snapshot.sourceUrl ? { ...e, editPrompt: "" } : e);

    try {
      const res = await fetch("/api/inpaint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageUrl: snapshot.sourceUrl, maskDataUrl: snapshot.maskDataUrl, prompt: snapshot.prompt,
          aspectRatio: snapshot.aspectRatio === "original" ? undefined : snapshot.aspectRatio,
          resolution: snapshot.resolution === "original" ? undefined : snapshot.resolution,
          photoX: snapshot.photoX,
          photoY: snapshot.photoY,
          photoScale: snapshot.photoScale,
          model: snapshot.model,
          style: snapshot.style,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Inpaint failed");
      const now = Date.now();
      const newImages: GeneratedImage[] = (data.images as string[]).map((url) => ({
        url, prompt: snapshot.prompt, model: snapshot.model, style: snapshot.style, sourceUrl: snapshot.sourceUrl,
        createdAt: now,
        editSettings: {
          aspectRatio: snapshot.aspectRatio, resolution: snapshot.resolution, model: snapshot.model,
        },
      }));
      addImages(newImages);
      onAiResult();
      setEditJobs((jobs) => jobs.filter((j) => j.id !== job.id));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Something went wrong";
      setEditJobs((jobs) => jobs.map((j) => (j.id === job.id ? { ...j, error: msg } : j)));
      onAiResult(msg);
    }
  }

  function openEditor(img: GeneratedImage) {
    // A photo the editor itself produced remembers the ratio/resolution/model
    // it was made with, so picking it back up starts from where that edit
    // left off rather than the (possibly unrelated) current defaults.
    const settings = img.editSettings;
    setEditor({
      sourceImage: img, editPrompt: "",
      model: settings?.model ?? editModel,
      aspectRatio: settings?.aspectRatio ?? "original",
      resolution: settings?.resolution ?? "original",
      error: null,
    });
    if (settings?.model) setEditModel(settings.model);
  }

  useWheelBrushZoom(editorViewRef, !!editor && visible, {
    setZoom: setCanvasZoom, zoomBounds: [0.5, 3], setBrush: setBrushSize,
  });

  // Same idea for the editor's Output Size: the canvas is shown at its own
  // natural size inside a dashed frame shaped like the chosen outpaint ratio.
  const editorPreviewAspect =
    editor && editor.aspectRatio !== "original" ? parseAspectRatio(editor.aspectRatio) : editorImgAspect ?? 1;

  // Size the photo would occupy if simply centred and uncropped — the 100%
  // reference that editorPhotoScale is a fraction of.
  const editorFit = letterboxSizePct(editorImgAspect, editorPreviewAspect);
  const editorPhotoW = editorFit.w * (editorPhotoScale / 100);
  const editorPhotoH = editorFit.h * (editorPhotoScale / 100);
  const editorPlaceable = !!editor && editor.aspectRatio !== "original";
  // Move only means something when there's spare canvas around the photo, so
  // it quietly falls back to the brush if Output Size returns to Original.
  const editorTool = brushTool === "move" && !editorPlaceable ? "brush" : brushTool;

  const editorAreaStyle: React.CSSProperties = editorPlaceable
    ? {
        left: `${editorPhotoPos.x - editorPhotoW / 2}%`,
        top: `${editorPhotoPos.y - editorPhotoH / 2}%`,
        width: `${editorPhotoW}%`,
        height: `${editorPhotoH}%`,
      }
    : letterboxRect(editorImgAspect, editorPreviewAspect);

  // Keep the photo fully inside the canvas — anything outside would be cropped
  // away, which is exactly what this whole preview promises never happens.
  function clampPhotoPos(x: number, y: number, w: number, h: number) {
    return {
      x: clamp(x, w / 2, 100 - w / 2),
      y: clamp(y, h / 2, 100 - h / 2),
    };
  }

  function startPhotoResize(e: React.PointerEvent, sx: number, sy: number) {
    e.preventDefault();
    e.stopPropagation();
    photoResizeRef.current = {
      sx,
      sy,
      // The opposite corner stays pinned while dragging.
      ax: editorPhotoPos.x - (sx * editorPhotoW) / 2,
      ay: editorPhotoPos.y - (sy * editorPhotoH) / 2,
      ratio: editorPhotoH / editorPhotoW,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPhotoResize(e: React.PointerEvent) {
    const r = photoResizeRef.current;
    const stage = editorStageRef.current;
    if (!r || !stage) return;
    const rect = stage.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * 100;
    const newW = clamp(Math.abs(px - r.ax), editorFit.w * 0.2, editorFit.w);
    const newH = newW * r.ratio;
    setEditorPhotoScale(clamp((newW / editorFit.w) * 100, 20, 100));
    setEditorPhotoPos(
      clampPhotoPos(r.ax + (r.sx * newW) / 2, r.ay + (r.sy * newH) / 2, newW, newH)
    );
  }

  function endPhotoResize() {
    photoResizeRef.current = null;
  }

  // Zoom drives real layout width (not a CSS transform) so the scroll parent
  // actually grows with it and you get true horizontal *and* vertical
  // scrolling to reach every part of a zoomed-in canvas — a transform leaves
  // layout size untouched, so the overflow is unreachable.
  // cqw/cqh are the scroll parent's size, less the card's padding and the hint
  // under it. A "%" would collapse to 0: this box's ancestor shrinks to fit.
  const editorStageWidth = `calc(min(640px, 100cqw - 32px, (100cqh - 68px) * ${editorPreviewAspect}) * ${canvasZoom})`;

  function dismissJob(job: EditJob) {
    if (job.error) setEditJobs((jobs) => jobs.filter((j) => j.id !== job.id));
  }

  return {
    editor, setEditor, setEditModel, editJobs, setEditorImgAspect, setEditorPhotoPos,
    editorPhotoScale, editorStageRef, draggingPhotoRef, brushSize, setBrushSize,
    setBrushTool, canvasZoom, setCanvasZoom, inpaintCanvasRef, editorViewRef,
    handleApplyInpaint, openEditor, editorPreviewAspect, editorPhotoW, editorPhotoH,
    editorPlaceable, editorTool, editorAreaStyle, clampPhotoPos, startPhotoResize,
    onPhotoResize, endPhotoResize, editorStageWidth, dismissJob,
  };
}

export type Editor = ReturnType<typeof useEditor>;
