import { describe, expect, it } from "vitest";
import {
  COMPOSE_MODELS, EDIT_MODELS, MODELS,
  buildImageInput, extractImageUrl, getComposeModelConfig, getModelConfig,
  resolveComposeAspectRatio, resolveResolution,
} from "@/lib/models";

const gpt = getComposeModelConfig("openai/gpt-image-2");
const nano = getComposeModelConfig("google/nano-banana-pro");

describe("model catalog", () => {
  it("offers each model only in the workflows it supports", () => {
    expect(MODELS.some((m) => m.usesMask)).toBe(false);
    expect(EDIT_MODELS.filter((m) => m.usesMask)).toHaveLength(1);
    expect(COMPOSE_MODELS.every((m) => m.imageIsArray)).toBe(true);
  });

  it("shapes the image input per provider", () => {
    expect(buildImageInput(getModelConfig("black-forest-labs/flux-kontext-pro"), "u")).toEqual({ input_image: "u" });
    expect(buildImageInput(nano, "u")).toEqual({ image_input: ["u"] });
  });

  it("drops a resolution the model doesn't offer", () => {
    expect(resolveResolution(nano, "2K")).toBe("2K");
    expect(resolveResolution(gpt, "2K")).toBeUndefined();
  });
});

describe("resolveComposeAspectRatio", () => {
  it("passes a supported ratio through", () => {
    expect(resolveComposeAspectRatio(gpt, "16:9", 1, 1)).toBe("16:9");
  });

  it("snaps an unsupported ratio to the closest one", () => {
    expect(resolveComposeAspectRatio(gpt, "21:9", 1, 1)).toBe("16:9");
  });

  it("matches the background on auto", () => {
    expect(resolveComposeAspectRatio(nano, "auto", 1920, 1080)).toBe("match_input_image");
    expect(resolveComposeAspectRatio(gpt, "auto", 1920, 1080)).toBe("16:9");
  });
});

describe("extractImageUrl", () => {
  it("reads both output shapes", () => {
    expect(extractImageUrl("u")).toBe("u");
    expect(extractImageUrl(["u", "v"])).toBe("u");
  });

  it.each([null, undefined, "", []])("rejects an empty result: %j", (output) => {
    expect(() => extractImageUrl(output)).toThrow(/no image/);
  });
});
