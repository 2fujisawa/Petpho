import { NextRequest, NextResponse } from "next/server";
import { getReplicate } from "@/lib/replicate";
import { errorResponse } from "@/lib/routeError";
import {
  getModelConfig,
  buildImageInput,
  extractImageUrl,
  resolveResolution,
  DEFAULT_MODEL,
  COMPOSE_MODELS,
  getComposeModelConfig,
  buildComposeImageInput,
  type ModelConfig,
} from "@/lib/models";
import { getStyleConfig, buildStylePrompt, buildStyleBackgroundPrompt } from "@/lib/styles";
import { rehostAll, rehostBuffer } from "@/lib/storage";
import { runModel, isTransientModelError } from "@/lib/replicateRun";

// Retry/backoff lives in runModel — this used to match only on "429", which
// never fires for the capacity failure providers actually send back
// ("ModelRateLimitError … E003"), so the retry was effectively dead code.
function runOne(
  replicate: ReturnType<typeof getReplicate>,
  prompt: string,
  dataUrl: string,
  aspectRatio: string,
  modelId: string,
  resolutionChoice: string | undefined
): Promise<unknown> {
  const config = getModelConfig(modelId);
  // Omitted entirely for models with no resolution control, so we never send
  // a param they'd reject.
  const resolution = resolveResolution(config, resolutionChoice);

  return runModel(replicate, modelId, {
    prompt,
    aspect_ratio: aspectRatio,
    output_format: config.outputFormat,
    ...(resolution ? { [config.resolutionParam ?? "resolution"]: resolution } : {}),
    ...config.extraInput,
    ...buildImageInput(config, dataUrl),
  });
}

// When a provider is at capacity (E003 etc.) even after runModel's retries,
// rerun the job once on a model from a *different* provider — capacity crunches
// are provider-wide, so retrying a sibling model from the same provider
// (nano-banana for nano-banana-pro) would just fail the same way.
function fallbackModelId(primaryId: string): string {
  return primaryId === "openai/gpt-image-2"
    ? "black-forest-labs/flux-kontext-pro"
    : "openai/gpt-image-2";
}

// Runs `count` renders, and re-runs *only the ones that failed* on the fallback
// model. Settling each render on its own is the point: a single capacity blip
// used to reject the whole batch, so at 4 outputs one failure threw away three
// finished images and paid a second provider to redo all four.
async function runBatch(
  count: number,
  primary: () => Promise<unknown>,
  fallback: () => Promise<unknown>,
  names: { primary: string; fallback: string }
): Promise<unknown[]> {
  const settled = await Promise.allSettled(Array.from({ length: count }, primary));
  const done = settled.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  const failures = settled.flatMap((r) => (r.status === "rejected" ? [r.reason] : []));
  if (failures.length === 0) return done;

  // Anything that isn't a capacity problem fails identically on a retry, so
  // surface it rather than paying for a second round to learn the same thing.
  const permanent = failures.find((err) => !isTransientModelError(err));
  if (permanent) throw permanent;

  console.warn(
    `${names.primary} at capacity for ${failures.length}/${count} output(s) — retrying those on ${names.fallback}`
  );
  const retried = await Promise.allSettled(Array.from({ length: failures.length }, fallback));
  const rescued = retried.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  const retryErrors = retried.flatMap((r) => (r.status === "rejected" ? [r.reason] : []));

  // Everything failed both ways: there is nothing to return, so report why.
  if (done.length === 0 && rescued.length === 0) {
    throw retryErrors[0] ?? failures[0];
  }
  if (rescued.length < failures.length) {
    console.warn(
      `${names.fallback} could only rescue ${rescued.length}/${failures.length} — returning ${done.length + rescued.length} of ${count} requested images`
    );
  }
  return [...done, ...rescued];
}

// A 4-output run plus a provider fallback round can outlast the platform default,
// and a timeout here throws away work Replicate has already billed for.
export const maxDuration = 300;

// Backstops, not the real budget: the client already downscales the model input
// to 1024px and compresses the archive copy (see makeArchiveFile), so anything
// arriving near these sizes did not come from the studio UI.
const MAX_MODEL_INPUT_BYTES = 8 * 1024 * 1024;
const MAX_ARCHIVE_BYTES = 12 * 1024 * 1024;

export async function POST(req: NextRequest) {
  // Fails here, before the upload is read or any model runs, when the
  // deployment has no usable Replicate token.
  let replicate: ReturnType<typeof getReplicate>;
  try {
    replicate = getReplicate();
  } catch (err) {
    return errorResponse(err, "Image generation");
  }

  const formData = await req.formData();
  const file = formData.get("photo");
  const prompt = formData.get("prompt");
  const aspectRatio = (formData.get("aspectRatio") as string) || "3:4";
  // A blank or non-numeric value used to yield NaN, which made Array.from
  // produce an empty run list — a 200 response with zero images and no error.
  const requestedOutputs = Number.parseInt(String(formData.get("numOutputs") ?? "1"), 10);
  const numOutputs = Number.isFinite(requestedOutputs)
    ? Math.min(Math.max(requestedOutputs, 1), 4)
    : 1;
  const modelId = (formData.get("model") as string) || DEFAULT_MODEL;
  const style = getStyleConfig(formData.get("style") as string | null);
  const resolution = (formData.get("resolution") as string) || undefined;
  const backgroundPhoto = formData.get("backgroundPhoto");

  if (!file || !(file instanceof Blob)) {
    return NextResponse.json({ error: "No photo provided" }, { status: 400 });
  }
  if (file.size > MAX_MODEL_INPUT_BYTES) {
    return NextResponse.json({ error: "Photo must be under 8 MB" }, { status: 400 });
  }

  const mimeType = file.type || "image/jpeg";
  const buffer = Buffer.from(await file.arrayBuffer());

  // What gets kept in the Originals library. The `photo` field has already been
  // downscaled and padded onto an aspect-ratio canvas for the model, so archive
  // the untouched upload when the client sends it and only fall back otherwise.
  const originalPhoto = formData.get("originalPhoto");
  const hasOriginal =
    originalPhoto instanceof Blob &&
    originalPhoto.size > 0 &&
    originalPhoto.size <= MAX_ARCHIVE_BYTES;
  const archiveBuffer = hasOriginal
    ? Buffer.from(await (originalPhoto as Blob).arrayBuffer())
    : buffer;
  const archiveType = hasOriginal ? (originalPhoto as Blob).type || "image/jpeg" : mimeType;

  const promptText = buildStylePrompt(style, prompt ? String(prompt) : "");

  let uploadedFile: Awaited<ReturnType<typeof replicate.files.create>> | null = null;
  let uploadedBackground: Awaited<ReturnType<typeof replicate.files.create>> | null = null;

  try {
    const [uploadedFileResult, uploadUrl] = await Promise.all([
      replicate.files.create(new Blob([buffer], { type: mimeType })),
      // Genuine full-size reference photos go in originals/. Without one, all
      // we have is the padded canvas built for the model — still worth keeping,
      // but it isn't the user's photo, so it stays out of the Originals tab.
      rehostBuffer(archiveBuffer, archiveType, hasOriginal ? "originals" : "uploads"),
    ]);
    uploadedFile = uploadedFileResult;
    const imageUrl = uploadedFile.urls.get;

    // Two-image flow: pet photo + uploaded background image
    if (backgroundPhoto instanceof Blob && backgroundPhoto.size > 0) {
      const bgBuffer = Buffer.from(await backgroundPhoto.arrayBuffer());
      uploadedBackground = await replicate.files.create(
        new Blob([bgBuffer], { type: backgroundPhoto.type || "image/jpeg" })
      );

      const bgPrompt = buildStyleBackgroundPrompt(style);

      // Honor the user's model choice when it can take two images; Flux
      // Kontext is single-image only, so it falls back to Nano Banana Pro.
      const bgPrimary =
        COMPOSE_MODELS.find((m) => m.id === modelId) ??
        getComposeModelConfig("google/nano-banana-pro");
      const bgFallback = getComposeModelConfig(
        bgPrimary.id === "openai/gpt-image-2" ? "google/nano-banana-pro" : "openai/gpt-image-2"
      );

      const runBg = (config: ModelConfig) => {
        const res = resolveResolution(config, resolution);
        return runModel(replicate, config.id, {
          prompt: bgPrompt,
          aspect_ratio: aspectRatio,
          output_format: config.outputFormat,
          ...(res ? { [config.resolutionParam ?? "resolution"]: res } : {}),
          ...config.extraInput,
          ...buildComposeImageInput(config, [imageUrl, uploadedBackground!.urls.get]),
        });
      };

      const outputs = await runBatch(
        numOutputs,
        () => runBg(bgPrimary),
        () => runBg(bgFallback),
        { primary: bgPrimary.id, fallback: bgFallback.id }
      );
      const images = await rehostAll(outputs.map(extractImageUrl));
      return NextResponse.json({ images, uploadUrl });
    }

    // Normal single-image flow
    const fb = fallbackModelId(modelId);
    const outputs = await runBatch(
      numOutputs,
      () => runOne(replicate, promptText, imageUrl, aspectRatio, modelId, resolution),
      () => runOne(replicate, promptText, imageUrl, aspectRatio, fb, resolution),
      { primary: modelId, fallback: fb }
    );
    const images = await rehostAll(outputs.map(extractImageUrl));

    return NextResponse.json({ images, uploadUrl });
  } catch (err) {
    console.error("Replicate error:", err);
    return errorResponse(err, getModelConfig(modelId).name);
  } finally {
    await Promise.all([
      uploadedFile && replicate.files.delete(uploadedFile.id).catch(() => {}),
      uploadedBackground && replicate.files.delete(uploadedBackground.id).catch(() => {}),
    ]);
  }
}
