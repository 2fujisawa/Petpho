"use client";

import { Clapperboard, Droplets, ImagePlus, LoaderCircle, Palette, Sparkles, X, type LucideIcon } from "lucide-react";
import { type Generator } from "@/hooks/useGenerator";
import type { GeneratedImage } from "@/types/studio";
import { ASPECT_RATIOS } from "@/lib/geometry";
import { MODELS, getModelConfig } from "@/lib/models";
import { STYLES, getStyleConfig, type StyleId } from "@/lib/styles";
import { Elapsed } from "./Elapsed";
import { ModelLogo } from "./ModelLogo";
import { PromptBox } from "./PromptBox";
import { SidePanel, type PanelToggle } from "./SidePanel";
import { RatioIcon, RoundChoice, Segmented, errorBox, label } from "./ui";

const STYLE_ICONS: Record<StyleId, LucideIcon> = {
  pixar: Clapperboard,
  watercolor: Droplets,
  "oil-painting": Palette,
};

// Everything needed to make a portrait, docked to the side of the stage.
export function CreatePanel({ generator, viewed, onGenerate, panel }: {
  generator: Generator;
  // The finished portrait on the stage, which Shape and Pet size then act on.
  viewed: GeneratedImage | null;
  onGenerate: () => void;
  panel: PanelToggle;
}) {
  const {
    photo, photoPreview, photoZoom, choosePetSize, prompt, setPrompt, aspectRatio, chooseShape,
    numOutputs, setNumOutputs, model, setModel, artStyle, setArtStyle, resolution, setResolution,
    pending, cancelGeneration, error, setError, fileInputRef, handleFile, clearPhoto,
  } = generator;
  const { supportedResolutions, resolutionParam } = getModelConfig(model);

  return (
    <SidePanel name="Portrait settings" panel={panel} footer={
      <>
        {error && <div role="alert" className={errorBox}>{error}</div>}
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => fileInputRef.current?.click()}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-full p-1 pr-4 text-left text-sm font-semibold text-zinc-800 transition-colors hover:bg-brand/10">
            {photoPreview ? (
              <img key={photoPreview} src={photoPreview} alt="Uploaded pet" className="h-11 w-11 rounded-full object-cover ring-2 ring-brand animate-scale-in" />
            ) : (
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand/15">
                <ImagePlus size={19} strokeWidth={1.75} aria-hidden />
              </span>
            )}
            {photoPreview ? "Change photo" : "Add pet photo"}
          </button>
          {photoPreview && (
            <button type="button" onClick={clearPhoto} aria-label="Remove photo" title="Remove photo"
              className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-600 transition-colors hover:bg-brand/15 hover:text-zinc-950">
              <X size={17} aria-hidden />
            </button>
          )}
          <input ref={fileInputRef} type="file" accept="image/*" className="hidden"
            onChange={(e) => { const file = e.target.files?.[0]; if (file) void handleFile(file); e.target.value = ""; }} />
        </div>
        <div className="flex gap-2">
        <button type="button" onClick={onGenerate} disabled={pending !== null || !photo}
          title={photo ? "Generate (⌘ + Enter)" : "Add a pet photo first"}
          className="btn-primary flex h-[52px] min-w-0 flex-1 items-center justify-center gap-2 rounded-full text-sm font-bold text-black disabled:cursor-not-allowed disabled:animate-none disabled:opacity-50">
          {pending ? (
            <>
              <LoaderCircle size={18} aria-hidden className="animate-spin" />
              <span>Generating… <Elapsed since={pending.startedAt} /></span>
            </>
          ) : (
            <><Sparkles size={18} aria-hidden /> Generate</>
          )}
        </button>
        {pending && (
          <button type="button" onClick={cancelGeneration}
            className="h-[52px] flex-shrink-0 rounded-full border border-brand/40 bg-white px-5 text-sm font-bold text-zinc-900 transition-colors animate-scale-in hover:border-zinc-900 hover:bg-zinc-900 hover:text-white">
            Cancel
          </button>
        )}
        </div>
      </>
    }>
      <RoundChoice title="Art style" value={artStyle} onChange={setArtStyle}
        options={STYLES.map((s) => {
          const Icon = STYLE_ICONS[s.id];
          return { value: s.id, name: s.name, hint: s.description, icon: <Icon size={21} strokeWidth={1.75} /> };
        })} />
      <RoundChoice title="AI model" value={model}
        onChange={(id) => {
          setModel(id);
          // Keep the resolution on something this model actually offers.
          const opts = getModelConfig(id).supportedResolutions;
          if (opts && !opts.includes(resolution)) setResolution(opts[0]);
        }}
        options={MODELS.map((m) => ({
          value: m.id, name: m.name, hint: `${m.provider} — ${m.description}`, icon: <ModelLogo id={m.id} />,
        }))} />
      {supportedResolutions && (
        <div className="animate-fade-in">
          <Segmented title={resolutionParam === "quality" ? "Quality" : "Resolution"}
            value={supportedResolutions.includes(resolution) ? resolution : supportedResolutions[0]}
            onChange={setResolution}
            options={supportedResolutions.map((r) => ({ value: r, name: r }))} />
        </div>
      )}
      <RoundChoice title="Shape" value={aspectRatio} onChange={(ratio) => chooseShape(ratio, viewed)}
        options={ASPECT_RATIOS.map((r) => ({ value: r, name: r, icon: <RatioIcon ratio={r} /> }))} />
      <RoundChoice inline title="How many" value={numOutputs} onChange={setNumOutputs}
        options={[1, 2, 3, 4].map((n) => ({ value: n, name: String(n) }))} />

      <PromptBox id="scene" title="Scene (optional)" value={prompt} onChange={setPrompt} onSubmit={onGenerate} onError={setError}
        placeholder={`Describe your ${getStyleConfig(artStyle).name} scene…`} />

      {(photoPreview || viewed) && (
        <label className={`${label} flex flex-col gap-3 pb-1 animate-fade-in`}>
          <span>Pet size in the frame: <span className="text-zinc-950">{Math.round(photoZoom * 100)}%</span></span>
          <input type="range" min={20} max={100} value={photoZoom * 100}
            onChange={(e) => choosePetSize(Number(e.target.value) / 100, viewed)} className="w-full" />
        </label>
      )}
    </SidePanel>
  );
}
