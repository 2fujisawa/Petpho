import type { ModelId } from "@/lib/models";
import type { StyleId } from "@/lib/styles";

export type StudioTab = "generate" | "dashboard" | "history" | "scene" | "originals";

export type GeneratedImage = {
  url: string;
  prompt: string;
  // Absent on items recovered from Blob storage on another device — storage
  // holds the pixels but not the metadata the browser that made them kept.
  model?: ModelId;
  // Carried through edits and scenes so a watercolor stays a watercolor.
  style?: StyleId;
  sourceUrl?: string;
  uploadUrl?: string;
  createdAt?: number;
  // Present only on results produced by the inpaint editor — lets reopening
  // this image restore the ratio/resolution/model it was made with, instead
  // of falling back to whatever the editor currently defaults to.
  editSettings?: { aspectRatio: string; resolution: string; model: ModelId };
};

export type EditorState = {
  sourceImage: GeneratedImage;
  editPrompt: string;
  model: ModelId;
  aspectRatio: string; // "original" or e.g. "16:9" — non-original outpaints the canvas
  resolution: string; // "original" or e.g. "2K" — non-original upscales the result
  error: string | null;
};

// One in-flight (or failed) "Apply Edit" call. Tracked outside EditorState so
// firing another edit — even against a different photo or model — never has
// to wait on this one, and switching away from the editor doesn't lose track
// of it: it keeps running and lands in history regardless.
export type EditJob = {
  id: string;
  thumbnailUrl: string;
  model: ModelId;
  error?: string;
};

// A problem with this deployment's environment configuration, surfaced by
// /api/status so the studio can warn before any work is attempted.
// Carries no secret — only which key is wrong and how to fix it.
export type ConfigIssue = {
  key: string;
  feature: string;
  problem: "missing" | "malformed" | "rejected";
  message: string;
};

// What /api/generate sends back, one per line. `shortfall` says why there are
// fewer images than asked for, when credit ran out part-way.
export type GenerateResult = { images: string[]; models: ModelId[]; uploadUrl: string | null; shortfall?: string };
export type GenerateMessage = { job: string } | { error: string } | GenerateResult;
