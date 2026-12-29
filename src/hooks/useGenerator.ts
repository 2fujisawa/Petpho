"use client";

import { useState, useRef, useEffect } from "react";
import { DEFAULT_MODEL, type ModelId } from "@/lib/models";
import { DEFAULT_STYLE, getStyleConfig, type StyleId } from "@/lib/styles";
import { cancelJobs, generatePortraits, isStored } from "@/lib/api";
import { makeArchiveFile, makeModelInput } from "@/lib/browser";
import { type GeneratedImage } from "@/types/studio";

export type Pending = { count: number; aspectRatio: string; model: ModelId; startedAt: number };

// Create tab: the photo being worked on, its settings, and the generate call.
export function useGenerator({ addImages, onAiResult, onStart, pasteEnabled }: {
  addImages: (images: GeneratedImage[]) => void;
  onAiResult: (error?: string) => void;
  // A new photo or a new generation: whatever was on the stage steps aside.
  onStart: () => void;
  // Only while Create is on screen — elsewhere a paste belongs to something else.
  pasteEnabled: boolean;
}) {
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  // The untouched file, kept alongside the downscaled copy sent to the model so
  // the Originals library archives the real photo at its real size.
  const [photoOriginal, setPhotoOriginal] = useState<File | null>(null);
  // Where the photo came from, when it was picked from the library.
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  // Goes up with every photo picked, so a slow one can't replace a later one.
  const loadRef = useRef(0);
  const [photoZoom, setPhotoZoom] = useState(1);
  const [prompt, setPrompt] = useState("");
  const [aspectRatio, setAspectRatio] = useState("3:4");
  const [numOutputs, setNumOutputs] = useState(1);
  const [model, setModel] = useState<ModelId>(DEFAULT_MODEL);
  const [artStyle, setArtStyle] = useState<StyleId>(DEFAULT_STYLE);
  const [resolution, setResolution] = useState("2K");
  // The generation in flight, as it was when it started: the settings stay
  // editable while it runs.
  const [pending, setPending] = useState<Pending | null>(null);
  const loading = pending !== null;
  // The same generation's AI jobs, so they can be cancelled.
  const runRef = useRef<{ jobs: string[]; cancelled: boolean } | null>(null);
  // The photo behind each portrait made since the page opened, so it can be
  // compared with its original even when that wasn't archived. `preview` is what
  // was on the stage at the time.
  const [madeFrom, setMadeFrom] = useState<Record<string, { photo: string; preview: string | null }>>({});
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File) {
    if (!file.type.startsWith("image/")) return;
    const load = ++loadRef.current;
    setError(null);
    onStart();
    setPhotoZoom(1);
    const input = await makeModelInput(file);
    if (load !== loadRef.current) return;
    if (!input) {
      setError("That photo couldn't be opened. Try another one.");
      return;
    }
    setPhotoUrl(null);
    // Keep what the user actually handed us. The compressed copy is all the
    // model needs, but archiving that instead was storing a 1024px,
    // aspect-padded canvas in place of their real photo.
    setPhotoOriginal(file);
    setPhoto(input);
    setPhotoPreview(URL.createObjectURL(input));
  }

  // Set up a new portrait from a picture that's already in the library.
  async function loadFromLibrary(url: string, zoom = 1) {
    const load = ++loadRef.current;
    setError(null);
    onStart();
    setPhoto(null);
    // Already archived, so there's no original to upload a second time.
    setPhotoOriginal(null);
    setPhotoUrl(url);
    // Straight from its URL, so the frame is never empty while it downloads.
    setPhotoPreview(url);
    setPhotoZoom(zoom);
    const input = await fetch(url)
      .then((r) => (r.ok ? r.blob() : null))
      .then((blob) => blob && makeModelInput(blob))
      .catch(() => null);
    if (load !== loadRef.current) return;
    if (!input) {
      clearPhoto();
      setError("That photo couldn't be loaded. Try again, or add it from your computer.");
      return;
    }
    setPhoto(input);
    setPhotoPreview(URL.createObjectURL(input));
  }

  // Object URLs pin the whole blob in memory until explicitly revoked. These
  // previews get replaced every time a photo is picked, so without this each
  // swap leaked a full-size image for the life of the tab. The cleanup runs
  // with the *previous* value, which is exactly the one going out of scope.
  // Only blob: URLs are ours — premade backgrounds are plain paths.
  useEffect(() => {
    if (!photoPreview?.startsWith("blob:")) return;
    return () => URL.revokeObjectURL(photoPreview);
  }, [photoPreview]);

  // Paste an image straight onto the Create tab. Text pastes are left alone so
  // the prompt box keeps working normally.
  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      if (!pasteEnabled) return;
      const items = Array.from(e.clipboardData?.items ?? []);
      const imageItem = items.find((i) => i.kind === "file" && i.type.startsWith("image/"));
      if (!imageItem) return;
      const file = imageItem.getAsFile();
      if (!file) return;
      e.preventDefault();
      void handleFile(file);
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) void handleFile(file);
  }

  async function handleGenerate() {
    if (!photo || loading) return;
    const run = { jobs: [] as string[], cancelled: false };
    runRef.current = run;
    setPending({ count: numOutputs, aspectRatio, model, startedAt: Date.now() });
    onStart();
    setError(null);
    try {
      const formData = new FormData();
      formData.append("photo", photo);
      formData.append("photoZoom", String(Math.round(photoZoom * 100)));
      if (photoOriginal) {
        formData.append("originalPhoto", await makeArchiveFile(photoOriginal));
      }
      formData.append("prompt", prompt.trim());
      formData.append("aspectRatio", aspectRatio);
      formData.append("numOutputs", String(numOutputs));
      formData.append("model", model);
      formData.append("style", artStyle);
      formData.append("resolution", resolution);

      if (run.cancelled) return;
      const data = await generatePortraits(formData, (id) => {
        run.jobs.push(id);
        // A job can still start just after Cancel was pressed.
        if (run.cancelled) void cancelJobs([id]);
      });
      if (run.cancelled) return;

      const now = Date.now();
      // A library photo is already stored; what came back for it is only the
      // smaller copy made for the model.
      const uploadUrl = photoUrl && isStored(photoUrl) ? photoUrl : (data.uploadUrl ?? undefined);
      const newImages: GeneratedImage[] = data.images.map((url, i) => ({
        url,
        prompt: prompt || `${getStyleConfig(artStyle).name} style`,
        // What actually rendered it, which isn't the picked model after a fallback.
        model: data.models[i],
        style: artStyle,
        createdAt: now,
        uploadUrl,
      }));
      const source = { photo: URL.createObjectURL(photo), preview: photoPreview };
      setMadeFrom((prev) => ({ ...prev, ...Object.fromEntries(newImages.map((img) => [img.url, source])) }));
      addImages(newImages);
      onAiResult(data.shortfall);
    } catch (err) {
      if (run.cancelled) return;
      const message = err instanceof Error ? err.message : "Something went wrong";
      setError(message);
      onAiResult(message);
    } finally {
      // After a cancel, a newer generation may own these by now.
      if (runRef.current === run) {
        runRef.current = null;
        setPending(null);
      }
    }
  }

  function cancelGeneration() {
    const run = runRef.current;
    if (!run) return;
    run.cancelled = true;
    runRef.current = null;
    setPending(null);
    void cancelJobs(run.jobs);
  }

  // Both change the frame the next portrait is set up in, so bring that back
  // into view. With a finished portrait on the stage (`viewed`), the change is
  // meant for that pet: set the frame up with its photo, or with the portrait
  // itself if the photo wasn't kept.
  function chooseShape(ratio: string, viewed: GeneratedImage | null) {
    setAspectRatio(ratio);
    if (needsLoading(viewed)) void loadFromLibrary(sourceOf(viewed));
    else onStart();
  }
  function choosePetSize(zoom: number, viewed: GeneratedImage | null) {
    if (needsLoading(viewed)) return void loadFromLibrary(sourceOf(viewed), zoom);
    setPhotoZoom(zoom);
    onStart();
  }

  // Not while something is being made, which owns the frame until it's done.
  function needsLoading(viewed: GeneratedImage | null): viewed is GeneratedImage {
    if (!viewed || loading) return false;
    return !madeFromCurrentPhoto(viewed) && sourceOf(viewed) !== photoUrl;
  }

  // The picture a new version of this portrait should start from.
  function sourceOf(img: GeneratedImage): string {
    return img.uploadUrl ?? madeFrom[img.url]?.photo ?? img.url;
  }

  function madeFromCurrentPhoto(img: GeneratedImage): boolean {
    return photoPreview !== null && madeFrom[img.url]?.preview === photoPreview;
  }

  // What a picture was made from: the pet photo, or for an edit or a scene the
  // picture it changed. Null if there's no copy left to show.
  function photoFor(img: GeneratedImage): string | null {
    return img.sourceUrl ?? madeFrom[img.url]?.photo ?? img.uploadUrl ?? null;
  }

  function clearPhoto() {
    loadRef.current++;
    setPhotoUrl(null);
    setPhoto(null);
    setPhotoOriginal(null);
    setPhotoPreview(null);
    setPhotoZoom(1);
  }

  return {
    photo, photoPreview, photoZoom, choosePetSize, prompt, setPrompt, aspectRatio, chooseShape,
    numOutputs, setNumOutputs, model, setModel, artStyle, setArtStyle,
    resolution, setResolution, pending, loading, error, setError, dragging, setDragging,
    fileInputRef, handleFile, loadFromLibrary, handleDrop, handleGenerate, cancelGeneration, photoFor,
    clearPhoto,
  };
}

export type Generator = ReturnType<typeof useGenerator>;
