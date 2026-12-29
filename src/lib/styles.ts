// Art styles the generator can render a pet in. Every model in MODELS can
// produce any of these — a style is purely a prompt recipe, not a different
// Replicate model, so adding one here is all it takes to offer it in the UI.
export type StyleId = "pixar" | "watercolor" | "oil-painting";

type StyleConfig = {
  id: StyleId;
  name: string;
  description: string;
  // Leading style declaration, e.g. "Disney Pixar 3D animated style".
  prefix: string;
  // Trailing quality/texture descriptors appended after the user's scene.
  details: string;
  // How scene prompts name the pet, and the finished piece it belongs to.
  subject: string;
  artwork: string;
};

export const STYLES: StyleConfig[] = [
  {
    id: "pixar",
    name: "Pixar 3D",
    description: "Big-eyed 3D animated movie character",
    prefix: "Disney Pixar 3D animated style",
    details:
      "big expressive eyes, smooth 3D render, cinematic lighting, vibrant colors, cute and charming, Pixar movie quality",
    subject: "Pixar 3D animated character",
    artwork: "Pixar movie still",
  },
  {
    id: "watercolor",
    name: "Watercolor",
    description: "Soft translucent washes on textured paper",
    prefix: "Soft watercolor painting style",
    details:
      "delicate translucent washes of color, loose expressive brushstrokes, gentle color bleeds and blooms, textured watercolor paper with white showing through, charming hand-painted feel, fine-art watercolor quality",
    subject: "watercolor-painted pet",
    artwork: "watercolor painting",
  },
  {
    id: "oil-painting",
    name: "Oil Painting",
    description: "Rich classical brushwork on canvas",
    prefix: "Classical oil painting style",
    details:
      "rich impasto brushstrokes, visible canvas texture, warm layered colors, dramatic painterly lighting, expressive brushwork, museum-quality fine-art oil portrait",
    subject: "oil-painted pet",
    artwork: "classical oil painting",
  },
];

export const DEFAULT_STYLE: StyleId = "pixar";

export function getStyleConfig(id: string | null | undefined): StyleConfig {
  return STYLES.find((s) => s.id === id) ?? STYLES[0];
}

// Prompt for the single-image flow: the user's scene description slots in
// between the style declaration and its quality descriptors.
export function buildStylePrompt(style: StyleConfig, userPrompt: string): string {
  const scene = userPrompt.trim();
  return scene
    ? `${style.prefix}, ${scene}, ${style.details}`
    : `Transform into ${style.prefix}, ${style.details}`;
}

// Prompt for growing a picture past its edges.
export function buildExtendPrompt(style: StyleConfig): string {
  return (
    "Seamlessly extend and continue the existing background scene outward to fill the " +
    "empty area, matching its colours, lighting, textures and perspective exactly. " +
    "Pure background continuation only — do not add any new subject, object, character, " +
    "text, pattern, frame or decoration. " +
    `${style.prefix}, ${style.details}.`
  );
}
