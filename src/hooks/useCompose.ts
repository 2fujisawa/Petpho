"use client";

import { useState, useRef, useEffect } from "react";
import { DEFAULT_COMPOSE_MODEL, type ModelId } from "@/lib/models";
import { clamp, parseAspectRatio, letterboxRect } from "@/lib/geometry";
import { makeArchiveFile } from "@/lib/browser";
import { usePersistedState } from "@/hooks/usePersistedState";
import { useUnsavedCutouts } from "@/hooks/useUnsavedCutouts";
import { useWheelBrushZoom } from "@/hooks/useWheelBrushZoom";
import { type GeneratedImage } from "@/types/studio";
import { type CutoutRefinerHandle } from "@/components/studio/canvas/CutoutRefiner";

// The pet sits at a fixed default placement until the user drags it.
const DEFAULT_PET_POS = { x: 50, y: 65 };
const DEFAULT_PET_SCALE = 35;

// Scene tab: cutting the pet out, positioning it on a background, and the
// blend call.
export function useCompose({ addImages, onAiResult }: {
  addImages: (images: GeneratedImage[]) => void;
  onAiResult: (error?: string) => void;
}) {
  const [backgroundPhoto, setBackgroundPhoto] = useState<File | null>(null);
  const [backgroundPhotoPreview, setBackgroundPhotoPreview] = useState<string | null>(null);
  const [selectedPremadeBg, setSelectedPremadeBg] = useState<string | null>(null);
  const [bgAspect, setBgAspect] = useState<number | null>(null);
  const [petPos, setPetPos] = useState(DEFAULT_PET_POS);
  const [petScale, setPetScale] = useState(DEFAULT_PET_SCALE);
  // Natural width/height of the pet image — needed to work out the box's height
  // so corner-dragging can scale it without distorting the pet.
  const [petAspect, setPetAspect] = useState(1);
  const draggingPetRef = useRef(false);
  const resizeRef = useRef<{ sx: number; sy: number; ax: number; ay: number; ratio: number } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  // The stage box is shaped to the chosen output ratio, which usually doesn't
  // match the background photo's own ratio — this is the actual rendered
  // rect of the photo *inside* that box (letterboxed, not cropped). Pet
  // placement math is measured against this, not the stage, so 0-100%
  // always means "0-100% of the real photo," matching what the backend
  // composites onto (it uses the photo's full, uncropped pixel dimensions).
  const imageAreaRef = useRef<HTMLDivElement>(null);
  const [composeTarget, setComposeTarget] = useState<GeneratedImage | null>(null);
  const [composeModel, setComposeModel] = useState<ModelId>(DEFAULT_COMPOSE_MODEL);
  const [composeAspectRatio, setComposeAspectRatio] = useState("auto");
  const [composeResolution, setComposeResolution] = useState("2K");
  const [composingSince, setComposingSince] = useState<number | null>(null);
  const composeLoading = composingSince !== null;
  // The finished scene, on show until something about it is changed.
  const [sceneResult, setSceneResult] = useState<GeneratedImage | null>(null);
  const [uploadingPet, setUploadingPet] = useState(false);
  const [composeError, setComposeError] = useState<string | null>(null);
  const [removingBg, setRemovingBg] = useState(false);
  const [refining, setRefining] = useState(false);
  const [refineTool, setRefineTool] = useState<"erase" | "restore">("erase");
  const [refineBrush, setRefineBrush] = useState(40);
  const [savingRefine, setSavingRefine] = useState(false);
  const [refineZoom, setRefineZoom] = useState(1);
  const [refineDims, setRefineDims] = useState<{ w: number; h: number } | null>(null);
  const refineViewRef = useRef<HTMLDivElement>(null);
  const refinerRef = useRef<CutoutRefinerHandle>(null);
  // Set once the pet has been cut out — holds the original so it can be restored.
  const [petOriginalUrl, setPetOriginalUrl] = useState<string | null>(null);
  // Remembers cutouts by source photo URL so a background removal survives
  // switching tabs and away from Compose — reopening the same photo restores
  // the already-removed background instead of asking to redo the work.
  // Persisted: without that a refresh looked like "the removed background
  // didn't stick" even though the file was still sitting in Blob storage.
  const [cutoutCache, setCutoutCache] = usePersistedState<Record<string, string>>("petpho-cutout-cache", {});
  const [unsavedCutouts, setUnsavedCutouts] = useUnsavedCutouts();
  // Every photo whose background has been removed, and its cutout.
  const cutouts = { ...cutoutCache, ...unsavedCutouts };
  const bgFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!backgroundPhotoPreview?.startsWith("blob:")) return;
    return () => URL.revokeObjectURL(backgroundPhotoPreview);
  }, [backgroundPhotoPreview]);

  async function selectPremadeBackground(bg: { id: string; file: string }) {
    const res = await fetch(bg.file);
    const blob = await res.blob();
    const file = new File([blob], `${bg.id}.jpg`, { type: blob.type || "image/jpeg" });
    setSceneResult(null);
    setBackgroundPhoto(file);
    setBackgroundPhotoPreview(bg.file);
    setSelectedPremadeBg(bg.id);
    setBgAspect(null);
    setPetPos(DEFAULT_PET_POS);
    setPetScale(DEFAULT_PET_SCALE);
  }

  // Back to choosing a pet. The background and placement stay, so the next pet
  // can go straight into the same scene.
  function changePet() {
    setComposeTarget(null);
    setPetOriginalUrl(null);
    setRefining(false);
    setComposeError(null);
    setSceneResult(null);
  }

  // A pet from this computer. It has to be stored first: the background remover
  // and the models fetch it by URL.
  async function uploadPet(file: File) {
    if (!file.type.startsWith("image/")) return;
    setUploadingPet(true);
    setComposeError(null);
    try {
      const fd = new FormData();
      fd.append("image", await makeArchiveFile(file));
      const res = await fetch("/api/upload-cutout", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not upload that photo");
      openCompose({ url: data.url, prompt: "Uploaded pet" });
    } catch (err) {
      setComposeError(err instanceof Error ? err.message : "Could not upload that photo");
    } finally {
      setUploadingPet(false);
    }
  }

  // `cutout` null forgets it.
  function rememberCutout(original: string, cutout: string | null) {
    const inline = original.startsWith("data:") || cutout?.startsWith("data:");
    const update = (keep: boolean) => (cutouts: Record<string, string>) => {
      const rest = { ...cutouts };
      delete rest[original];
      return cutout && keep ? { ...rest, [original]: cutout } : rest;
    };
    setCutoutCache(update(!inline));
    setUnsavedCutouts(update(!!inline));
  }

  function openCompose(img: GeneratedImage) {
    const cachedCutout = cutouts[img.url];
    setSceneResult(null);
    setComposeTarget(cachedCutout ? { ...img, url: cachedCutout } : img);
    // The restore target is the *original* photo, never the cutout — pointing
    // it at the cutout made Restore a no-op for cached cutouts.
    setPetOriginalUrl(cachedCutout ? img.url : null);
    setRefining(false);
    setComposeError(null);
  }

  // Cutting the pet out first stops its original background from bleeding into
  // the new scene and fighting the background the user picked.
  async function handleRemoveBackground() {
    if (!composeTarget) return;
    setRemovingBg(true);
    setSceneResult(null);
    setComposeError(null);
    try {
      const res = await fetch("/api/remove-bg", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageUrl: composeTarget.url }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Background removal failed");
      onAiResult();
      setPetOriginalUrl(composeTarget.url);
      rememberCutout(composeTarget.url, data.url);
      setComposeTarget({ ...composeTarget, url: data.url });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Background removal failed";
      setComposeError(message);
      onAiResult(message);
    } finally {
      setRemovingBg(false);
    }
  }

  // Opens the touch-up editor with that brush already in hand.
  function touchUp(tool: "erase" | "restore") {
    setRefineTool(tool);
    setRefining(true);
  }

  // Zoom that makes the whole cutout fit inside the touch-up viewport, so it
  // opens showing the entire pet instead of a crop of its top edge.
  function fitRefineZoom(dims: { w: number; h: number } | null) {
    const el = refineViewRef.current;
    if (!el || !dims) return 1;
    const pad = 32;
    return clamp(
      Math.min((el.clientWidth - pad) / dims.w, (el.clientHeight - pad) / dims.h),
      0.05,
      8
    );
  }

  function zoomRefine(factor: number) {
    setRefineZoom((z) => clamp(z * factor, 0.05, 8));
  }

  // Wheel = brush size, Ctrl/⌘ + wheel = zoom.
  useWheelBrushZoom(refineViewRef, refining, {
    setZoom: setRefineZoom, zoomBounds: [0.05, 8], setBrush: setRefineBrush,
  });

  async function applyRefinedCutout() {
    if (!composeTarget) return;
    const blob = await refinerRef.current?.toBlob();
    if (!blob) return;
    setSavingRefine(true);
    setComposeError(null);
    try {
      const fd = new FormData();
      fd.append("image", blob, "cutout.png");
      const res = await fetch("/api/upload-cutout", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save your touch-ups");
      if (petOriginalUrl) rememberCutout(petOriginalUrl, data.url);
      setComposeTarget({ ...composeTarget, url: data.url });
      setSceneResult(null);
      setRefining(false);
    } catch (err) {
      setComposeError(err instanceof Error ? err.message : "Could not save your touch-ups");
    } finally {
      setSavingRefine(false);
    }
  }

  function restoreBackground() {
    if (!composeTarget || !petOriginalUrl) return;
    setSceneResult(null);
    setComposeTarget({ ...composeTarget, url: petOriginalUrl });
    // Drop the cached cutout too — otherwise reopening this photo in Compose
    // would auto-apply it again, undoing the restore the user just asked for.
    rememberCutout(petOriginalUrl, null);
    setPetOriginalUrl(null);
    setRefining(false);
  }

  // Height of the pet box as a % of stage height. The box is sized by width
  // (petScale), so height follows from the image's own aspect ratio.
  function petBoxHeightPct(rect: DOMRect) {
    const widthPx = (petScale / 100) * rect.width;
    return ((widthPx / petAspect) / rect.height) * 100;
  }

  // Corner drag: the opposite corner stays pinned and the box scales uniformly.
  function startPetResize(e: React.PointerEvent, sx: number, sy: number) {
    e.preventDefault();
    e.stopPropagation();
    const area = imageAreaRef.current;
    if (!area) return;
    const rect = area.getBoundingClientRect();
    const hPct = petBoxHeightPct(rect);
    resizeRef.current = {
      sx,
      sy,
      ax: petPos.x - (sx * petScale) / 2,
      ay: petPos.y - (sy * hPct) / 2,
      ratio: hPct / petScale,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPetResize(e: React.PointerEvent) {
    const r = resizeRef.current;
    const area = imageAreaRef.current;
    if (!r || !area) return;
    const rect = area.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * 100;
    const newW = clamp(Math.abs(px - r.ax), 5, 100);
    const newH = newW * r.ratio;
    setPetScale(Math.round(newW));
    setPetPos({
      x: clamp(r.ax + (r.sx * newW) / 2, 0, 100),
      y: clamp(r.ay + (r.sy * newH) / 2, 0, 100),
    });
  }

  function endPetResize() {
    resizeRef.current = null;
  }

  async function handleCompose() {
    if (!composeTarget || !backgroundPhoto || composeLoading) return;
    setComposingSince(Date.now());
    setSceneResult(null);
    setComposeError(null);
    try {
      const fd = new FormData();
      fd.append("sourceImageUrl", composeTarget.url);
      fd.append("backgroundPhoto", backgroundPhoto);
      fd.append("model", composeModel);
      if (composeTarget.style) fd.append("style", composeTarget.style);
      fd.append("aspectRatio", composeAspectRatio);
      fd.append("resolution", composeResolution);
      fd.append("petX", String(petPos.x));
      fd.append("petY", String(petPos.y));
      fd.append("petScale", String(petScale));
      const res = await fetch("/api/compose", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Compose failed");
      const composedAt = Date.now();
      // History lives in localStorage, which has no room for data URLs.
      const sourceUrl = [composeTarget.url, petOriginalUrl ?? ""].find((url) => /^https?:/.test(url));
      const newImages: GeneratedImage[] = (data.images as string[]).map((url) => ({
        url, prompt: composeTarget.prompt + " (placed in scene)",
        model: data.model as ModelId, style: composeTarget.style,
        sourceUrl, createdAt: composedAt,
      }));
      addImages(newImages);
      onAiResult();
      setSceneResult(newImages[0] ?? null);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Compose failed";
      setComposeError(message);
      onAiResult(message);
    } finally {
      setComposingSince(null);
    }
  }

  // The stage is shaped to the chosen output ratio so you can see the target
  // frame — but the photo itself is never cropped or letterbox-filled to
  // match it. It stays at its own natural size, centered inside that frame,
  // with a dashed border marking how far the final canvas extends beyond it
  // (the model fills that extra area generatively at render time).
  const previewAspect =
    composeAspectRatio !== "auto" ? parseAspectRatio(composeAspectRatio) : bgAspect ?? 16 / 9;

  const imageAreaStyle = letterboxRect(bgAspect, previewAspect);

  function uploadBackground(file: File) {
    setSceneResult(null);
    setBackgroundPhoto(file);
    setBackgroundPhotoPreview(URL.createObjectURL(file));
    setSelectedPremadeBg(null);
    setBgAspect(null);
    setPetPos(DEFAULT_PET_POS);
    setPetScale(DEFAULT_PET_SCALE);
  }

  return {
    backgroundPhoto, backgroundPhotoPreview, selectedPremadeBg,
    setBgAspect, petPos, setPetPos, petScale, setPetAspect, draggingPetRef, stageRef,
    imageAreaRef, composeTarget, composeModel, setComposeModel, composeAspectRatio,
    setComposeAspectRatio, composeResolution, setComposeResolution, composeLoading,
    composingSince, sceneResult, setSceneResult, uploadPet, uploadingPet, changePet,
    composeError, removingBg, refining, setRefining, touchUp, refineTool, setRefineTool, refineBrush,
    setRefineBrush, savingRefine, refineZoom, setRefineZoom, refineDims, setRefineDims,
    refineViewRef, refinerRef, petOriginalUrl, bgFileInputRef, selectPremadeBackground,
    cutouts, rememberCutout, openCompose, handleRemoveBackground, fitRefineZoom, zoomRefine,
    applyRefinedCutout, restoreBackground, startPetResize, onPetResize, endPetResize,
    handleCompose, previewAspect, imageAreaStyle, uploadBackground,
  };
}

export type Compose = ReturnType<typeof useCompose>;
