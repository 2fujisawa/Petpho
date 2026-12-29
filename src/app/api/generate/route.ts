import { after, NextRequest, NextResponse } from "next/server";
import { getReplicate } from "@/server/replicate";
import { errorResponse } from "@/server/routeError";
import {
  getModelConfig,
  buildImageInput,
  extractImageUrl,
  resolveComposeAspectRatio,
  resolveResolution,
  DEFAULT_MODEL,
  type ModelId,
} from "@/lib/models";
import { getStyleConfig, buildExtendPrompt, buildStylePrompt } from "@/lib/styles";
import { CREDIT_MESSAGES } from "@/lib/credits";
import type { GenerateMessage } from "@/types/studio";
import { padToShape, shrinkIntoFrame } from "@/server/frame";
import { imageSize } from "@/server/sharpConfig";
import { rehostAll, rehostBuffer } from "@/server/storage";
import { describeModelError, isOutOfCredit, isTransientModelError, runModel } from "@/server/replicateRun";

// One render. Retry and backoff live in runModel.
function runOne(
  replicate: ReturnType<typeof getReplicate>,
  prompt: string,
  dataUrl: string,
  aspectRatio: string,
  modelId: string,
  resolutionChoice: string | undefined,
  onStart: (id: string) => void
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
  }, { onStart });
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
): Promise<{ output: unknown; model: string }[]> {
  const settled = await Promise.allSettled(Array.from({ length: count }, primary));
  const done = settled.flatMap((r) =>
    r.status === "fulfilled" ? [{ output: r.value, model: names.primary }] : []
  );
  const failures = settled.flatMap((r) => (r.status === "rejected" ? [r.reason] : []));
  if (failures.length === 0) return done;

  // Anything that isn't a capacity problem fails identically on a retry, so
  // surface it rather than paying for a second round to learn the same thing.
  const permanent = failures.find((err) => !isTransientModelError(err));
  // Unless credit ran out part-way: the finished ones are already paid for.
  if (permanent && done.length > 0 && isOutOfCredit(permanent)) return done;
  if (permanent) throw permanent;

  console.warn(
    `${names.primary} at capacity for ${failures.length}/${count} output(s) — retrying those on ${names.fallback}`
  );
  const retried = await Promise.allSettled(Array.from({ length: failures.length }, fallback));
  const rescued = retried.flatMap((r) =>
    r.status === "fulfilled" ? [{ output: r.value, model: names.fallback }] : []
  );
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

// Paints only inside its mask, which no other model here can promise.
const EXTEND_MODEL = "black-forest-labs/flux-fill-pro";

// Says "keep the size" for a zoomed-out pet. Asking for the final framing in one
// go doesn't work: the models zoom straight back in on the pet.
const KEEP_FRAMING =
  ". Keep the framing of the input photo exactly: the same pose, with the whole pet at the same size and position. Do not zoom in or crop.";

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
  const requestedRatio = String(formData.get("aspectRatio") ?? "");
  const aspectRatio = /^\d+:\d+$/.test(requestedRatio) ? requestedRatio : "3:4";
  // Pet size in the frame, in %. Anything missing or odd means full size.
  const requestedZoom = Math.round(Number(formData.get("photoZoom")));
  const zoom = requestedZoom >= 10 && requestedZoom < 100 ? requestedZoom : 100;
  // A blank or non-numeric value used to yield NaN, which made Array.from
  // produce an empty run list — a 200 response with zero images and no error.
  const requestedOutputs = Number.parseInt(String(formData.get("numOutputs") ?? "1"), 10);
  const numOutputs = Number.isFinite(requestedOutputs)
    ? Math.min(Math.max(requestedOutputs, 1), 4)
    : 1;
  const modelId = getModelConfig((formData.get("model") as string) || DEFAULT_MODEL).id;
  const style = getStyleConfig(formData.get("style") as string | null);
  const resolution = (formData.get("resolution") as string) || undefined;

  if (!file || !(file instanceof Blob)) {
    return NextResponse.json({ error: "No photo provided" }, { status: 400 });
  }
  if (file.size > MAX_MODEL_INPUT_BYTES) {
    return NextResponse.json({ error: "Photo must be under 8 MB" }, { status: 400 });
  }

  const mimeType = file.type || "image/jpeg";
  const buffer = Buffer.from(await file.arrayBuffer());

  // What gets kept in the Originals library. The `photo` field has already been
  // downscaled for the model, so archive the untouched upload when the client
  // sends it and only fall back otherwise.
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

  async function generate(send: (message: GenerateMessage) => void) {
    const onStart = (job: string) => send({ job });
    let ranOut = false;
    const noteCredit = (err: unknown) => {
      ranOut ||= isOutOfCredit(err);
      throw err;
    };
    // Every temp upload we make, so the finally block can clean all of them up.
    const uploads: Awaited<ReturnType<typeof replicate.files.create>>[] = [];
    const upload = async (body: Buffer, type: string) => {
      const uploaded = await replicate.files.create(new Blob([new Uint8Array(body)], { type }));
      uploads.push(uploaded);
      return uploaded.urls.get;
    };

    // Second step for a zoomed-out pet: shrink the finished portrait to the size
    // picked, then paint only the empty space around it.
    async function extend(portraitUrl: string, photoSize: { width: number; height: number }) {
      const res = await fetch(portraitUrl);
      if (!res.ok) throw new Error("Could not read the finished portrait");
      const { canvas, mask } = await shrinkIntoFrame(
        Buffer.from(await res.arrayBuffer()), photoSize, aspectRatio, zoom
      );
      return runModel(replicate, EXTEND_MODEL, {
        image: await upload(canvas, "image/jpeg"),
        mask: await upload(mask, "image/png"),
        prompt:
          "If part of the animal is cut off at the edge of the existing picture, complete its body naturally. " +
          buildExtendPrompt(style),
        output_format: "jpg",
      }, { onStart });
    }

    try {
      const zoomedOut = zoom < 100;
      const photoSize = await imageSize(buffer);
      const [imageUrl, uploadUrl] = await Promise.all([
        zoomedOut
          ? upload(buffer, mimeType)
          : padToShape(buffer, aspectRatio).then((padded) => upload(padded, "image/jpeg")),
        // Genuine full-size reference photos go in originals/. Without one, all
        // we have is the small copy made for the model — still worth keeping, but
        // it isn't the user's own file, so it stays out of the Originals tab.
        rehostBuffer(archiveBuffer, archiveType, hasOriginal ? "originals" : "uploads"),
      ]);

      // A zoomed-out portrait is first made in the photo's own shape.
      const shapeFor = (id: string) =>
        zoomedOut
          ? resolveComposeAspectRatio(getModelConfig(id), "auto", photoSize.width, photoSize.height) ?? "match_input_image"
          : aspectRatio;
      const render = (id: string) => () =>
        runOne(replicate, promptText + (zoomedOut ? KEEP_FRAMING : ""), imageUrl, shapeFor(id), id, resolution, onStart).catch(noteCredit);

      const fb = fallbackModelId(modelId);
      const outputs = await runBatch(numOutputs, render(modelId), render(fb), { primary: modelId, fallback: fb });
      let finished = outputs.map((o) => ({ url: extractImageUrl(o.output), model: o.model as ModelId }));

      if (zoomedOut) {
        // One that fails shouldn't take the others with it.
        const extended = await Promise.allSettled(
          finished.map(async ({ url, model }) => ({ url: extractImageUrl(await extend(url, photoSize).catch(noteCredit)), model }))
        );
        finished = extended.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
        const failure = extended.find((r) => r.status === "rejected");
        if (failure && finished.length === 0) throw failure.reason;
      }

      const images = await rehostAll(finished.map((f) => f.url));
      send({
        images, models: finished.map((f) => f.model), uploadUrl,
        shortfall: ranOut ? CREDIT_MESSAGES.out : undefined,
      });
    } catch (err) {
      console.error("Replicate error:", err);
      send({ error: describeModelError(err, getModelConfig(modelId).name) });
    } finally {
      await Promise.all(uploads.map((f) => replicate.files.delete(f.id).catch(() => {})));
    }
  }

  // One JSON message per line: the ID of each AI job as it starts, so the studio
  // can cancel it, then the images or an error.
  const encoder = new TextEncoder();
  let connected = true;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const work = generate((message) => {
        if (connected) controller.enqueue(encoder.encode(`${JSON.stringify(message)}\n`));
      }).finally(() => {
        if (connected) controller.close();
      });
      // Finish and archive the images even if the page is closed or refreshed
      // meanwhile; they turn up in the gallery next time it loads.
      after(() => work);
    },
    cancel() {
      connected = false;
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store, no-transform" },
  });
}
