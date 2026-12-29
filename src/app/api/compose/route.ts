import { NextRequest, NextResponse } from "next/server";
import { getReplicate, withModelUrl } from "@/server/replicate";
import { errorResponse } from "@/server/routeError";
import sharp, { imageSize } from "@/server/sharpConfig";
import { clamp } from "@/lib/geometry";
import { rehostAll } from "@/server/storage";
import { getStyleConfig } from "@/lib/styles";
import { runModel, isTransientModelError } from "@/server/replicateRun";
import {
  getComposeModelConfig,
  buildComposeImageInput,
  extractImageUrl,
  resolveComposeAspectRatio,
  resolveResolution,
  DEFAULT_COMPOSE_MODEL,
  type ModelConfig,
} from "@/lib/models";

// A sharp composite plus a model pass can outlast the platform default,
// and a timeout here throws away work Replicate has already billed for.
export const maxDuration = 300;

export async function POST(req: NextRequest) {
  let replicate: ReturnType<typeof getReplicate>;
  try {
    replicate = getReplicate();
  } catch (err) {
    return errorResponse(err, "Scene compositing");
  }

  const formData = await req.formData();
  const sourceImageUrl = formData.get("sourceImageUrl") as string;
  const backgroundPhoto = formData.get("backgroundPhoto");
  const modelId = (formData.get("model") as string) || DEFAULT_COMPOSE_MODEL;
  const style = getStyleConfig(formData.get("style") as string | null);
  const aspectRatioChoice = (formData.get("aspectRatio") as string) || "auto";
  const resolutionChoice = (formData.get("resolution") as string) || undefined;
  const petX = clamp(parseFloat((formData.get("petX") as string) || "50"), 0, 100);
  const petY = clamp(parseFloat((formData.get("petY") as string) || "65"), 0, 100);
  const petScale = clamp(parseFloat((formData.get("petScale") as string) || "35"), 5, 100);

  if (!sourceImageUrl || !(backgroundPhoto instanceof Blob) || backgroundPhoto.size === 0) {
    return NextResponse.json({ error: "Missing source image or background photo" }, { status: 400 });
  }

  const config = getComposeModelConfig(modelId);
  let uploadedComposite: Awaited<ReturnType<typeof replicate.files.create>> | null = null;

  try {
    const [bgBuffer, petRes] = await Promise.all([
      Buffer.from(await backgroundPhoto.arrayBuffer()),
      fetch(sourceImageUrl),
    ]);
    if (!petRes.ok) throw new Error("Could not load the pet image");
    const petBuffer = Buffer.from(await petRes.arrayBuffer());

    const { width: bgWidth, height: bgHeight } = await imageSize(bgBuffer);

    const petTargetWidth = Math.round(bgWidth * (petScale / 100));
    const { data: resizedPet, info: petInfo } = await sharp(petBuffer)
      .resize({ width: petTargetWidth })
      .toBuffer({ resolveWithObject: true });

    const left = clamp(
      Math.round((bgWidth * petX) / 100 - petInfo.width / 2),
      0,
      Math.max(0, bgWidth - petInfo.width)
    );
    const top = clamp(
      Math.round((bgHeight * petY) / 100 - petInfo.height / 2),
      0,
      Math.max(0, bgHeight - petInfo.height)
    );

    const compositeBuffer = await sharp(bgBuffer)
      .composite([{ input: resizedPet, left, top }])
      .jpeg({ quality: 92 })
      .toBuffer();

    uploadedComposite = await replicate.files.create(
      new Blob([new Uint8Array(compositeBuffer)], { type: "image/jpeg" })
    );

    const prompt = `The second image shows a ${style.subject} in full detail — preserve its exact appearance, colors, features, and ${style.id === "pixar" ? "animation" : "painting"} style. The first image is a rough placement composite showing that character pasted onto a background scene at a specific position and size. Blend the character into the scene naturally at that exact position and size: add matching lighting and shadows, smooth the edges, and correct perspective so it looks like a single cohesive ${style.artwork}. Do not move, resize, or change the pose of the character from where it appears in the first image.${style.id === "pixar" ? " Cinematic quality." : ""}`;

    const runCompose = (cfg: ModelConfig, petUrl: string) => {
      const aspectRatio = resolveComposeAspectRatio(cfg, aspectRatioChoice, bgWidth, bgHeight);
      const resolution = resolveResolution(cfg, resolutionChoice);
      return runModel(replicate, cfg.id, {
        prompt,
        output_format: cfg.outputFormat,
        ...(aspectRatio ? { aspect_ratio: aspectRatio } : {}),
        ...(resolution ? { [cfg.resolutionParam ?? "resolution"]: resolution } : {}),
        ...cfg.extraInput,
        ...buildComposeImageInput(cfg, [uploadedComposite!.urls.get, petUrl]),
      });
    };

    let renderedBy = config.id;
    const output = await withModelUrl(replicate, sourceImageUrl, async (petUrl) => {
      try {
        return await runCompose(config, petUrl);
      } catch (err) {
        if (!isTransientModelError(err)) throw err;
        // Capacity crunches are provider-wide, so the rescue model must come
        // from a different provider than the one that just failed.
        const fallback = getComposeModelConfig(
          config.id === "openai/gpt-image-2" ? "google/nano-banana-pro" : "openai/gpt-image-2"
        );
        console.warn(`${config.id} at capacity — falling back to ${fallback.id}`);
        renderedBy = fallback.id;
        return runCompose(fallback, petUrl);
      }
    });

    const images = await rehostAll([extractImageUrl(output)]);
    return NextResponse.json({ images, model: renderedBy });
  } catch (err) {
    console.error("Compose error:", err);
    return errorResponse(err, config.name);
  } finally {
    if (uploadedComposite) {
      await replicate.files.delete(uploadedComposite.id).catch(() => {});
    }
  }
}
