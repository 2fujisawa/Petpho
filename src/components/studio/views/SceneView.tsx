"use client";

import { useState, type ReactNode } from "react";
import {
  ArrowLeftRight, Brush, Check, Download, Eraser, ImagePlus, LoaderCircle, Mountain, Move, Scan, Scissors, Undo2,
} from "lucide-react";
import { type Compose } from "@/hooks/useCompose";
import { type Library } from "@/hooks/useLibrary";
import { downloadImage } from "@/lib/browser";
import { ASPECT_RATIOS, clamp } from "@/lib/geometry";
import { COMPOSE_MODELS, getComposeModelConfig } from "@/lib/models";
import { PREMADE_BACKGROUNDS } from "@/lib/premadeBackgrounds";
import { ModelLogo } from "../ModelLogo";
import { PetPicker } from "../PetPicker";
import { SidePanel, type PanelToggle } from "../SidePanel";
import { ModelBadge, NotSavedBadge, Pane, RoundAction, Working, picture } from "../Stage";
import { RatioIcon, RoundChoice, Segmented, checkerboard, errorBox, label, quietPill } from "../ui";

// The buttons under the picture.
const petAction = `${quietPill} h-14 px-5 text-sm max-xl:px-4 max-sm:h-11 max-sm:text-[13px]`;
const petIcon = "max-sm:hidden lg:max-xl:hidden";

// Scene tab: pick a pet, take its background off, choose a new one, drag the
// pet into position, and blend the two.
export function SceneView({ compose, library, onOpenImage, banner, panel }: {
  compose: Compose;
  library: Library;
  onOpenImage: (url: string) => void;
  banner: ReactNode;
  panel: PanelToggle;
}) {
  const {
    backgroundPhoto, backgroundPhotoPreview, selectedPremadeBg, setBgAspect, petPos, setPetPos,
    petScale, setPetAspect, draggingPetRef, stageRef, imageAreaRef, composeTarget, composeModel,
    setComposeModel, composeAspectRatio, setComposeAspectRatio, composeResolution,
    setComposeResolution, composeLoading, composingSince, sceneResult, setSceneResult,
    composeError, removingBg, touchUp, petOriginalUrl, bgFileInputRef,
    selectPremadeBackground, changePet, handleRemoveBackground, restoreBackground,
    startPetResize, onPetResize, endPetResize, handleCompose, previewAspect, imageAreaStyle,
    uploadBackground,
  } = compose;
  const [lostOriginal, setLostOriginal] = useState<string | null>(null);

  if (!composeTarget) {
    return (
      <div className="flex min-w-0 flex-1 flex-col">
        <h1 className="sr-only">Scene</h1>
        {banner}
        <PetPicker compose={compose} library={library} />
      </div>
    );
  }

  const { supportedResolutions, resolutionParam } = getComposeModelConfig(composeModel);
  // Touching up and restoring both need the original, which may have expired.
  const canTouchUp = petOriginalUrl !== null && petOriginalUrl !== lostOriginal;
  const ownBackground = backgroundPhotoPreview !== null && !selectedPremadeBg;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto animate-fade-in lg:flex-row lg:overflow-hidden">
      <h1 className="sr-only">Scene</h1>
      <div className="flex min-w-0 flex-shrink-0 flex-col lg:flex-1">
        {banner}
        <section aria-label="Scene" className="flex h-[56vh] min-h-0 flex-col gap-4 p-5 pb-9 sm:h-[62vh] lg:h-auto lg:flex-1 lg:px-9 lg:pb-5">
          {petOriginalUrl && (
            <img src={petOriginalUrl} alt="" hidden onLoad={() => setLostOriginal(null)} onError={() => setLostOriginal(petOriginalUrl)} />
          )}
          {sceneResult ? (
            <>
              <Pane title={
                <>
                  {sceneResult.model && <ModelBadge id={sceneResult.model} />}
                  <NotSavedBadge url={sceneResult.url} />
                </>
              }>
                <img src={sceneResult.url} alt="Finished scene" title="Click to enlarge"
                  onClick={() => onOpenImage(sceneResult.url)} className={`${picture} cursor-zoom-in`} />
              </Pane>
              <div className="flex justify-center gap-1 animate-fade-up">
                <RoundAction name="Download" Icon={Download} onClick={() => downloadImage(sceneResult.url)} />
                <RoundAction name="Adjust" Icon={Move} onClick={() => setSceneResult(null)} />
                {canTouchUp && (
                  <>
                    <RoundAction name="Erase more" Icon={Eraser} onClick={() => touchUp("erase")} />
                    <RoundAction name="Bring back" Icon={Brush} onClick={() => touchUp("restore")} />
                  </>
                )}
                <RoundAction name="Change pet" Icon={ArrowLeftRight} onClick={changePet} />
              </div>
            </>
          ) : backgroundPhotoPreview ? (
            <div className="relative min-h-0 flex-1">
            <div className="absolute inset-0 flex items-center justify-center animate-scale-in [container-type:size]">
              <div
                ref={stageRef}
                className="relative select-none"
                style={{
                  aspectRatio: `${previewAspect}`,
                  // The largest box of this shape that fits the stage.
                  width: `min(100cqw, 100cqh * ${previewAspect})`,
                }}
              >
                {/* Target-frame guide — the photo is never cropped/stretched to
                    this; it just marks how far the final canvas extends beyond
                    the photo once the model reframes it at render time. */}
                {composeAspectRatio !== "auto" && (
                  <div className="absolute inset-0 rounded-2xl border-2 border-dashed border-brand/60 pointer-events-none">
                    <span className="absolute top-2 left-2 text-[10px] font-semibold bg-brand text-black px-2 py-0.5 rounded-full">
                      {composeAspectRatio} frame
                    </span>
                  </div>
                )}
                <div
                  ref={imageAreaRef}
                  className="absolute rounded-2xl overflow-hidden ring-1 ring-black/[0.1] shadow-2xl shadow-black/25"
                  style={imageAreaStyle}
                >
                  <img
                    src={backgroundPhotoPreview}
                    alt="Background"
                    className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                    onLoad={(e) => {
                      const img = e.currentTarget;
                      setBgAspect(img.naturalWidth / img.naturalHeight);
                    }}
                  />
                  <div
                    className="absolute ring-2 ring-brand/70 rounded-lg"
                    style={{
                      left: `${petPos.x}%`,
                      top: `${petPos.y}%`,
                      width: `${petScale}%`,
                      transform: "translate(-50%, -50%)",
                      touchAction: "none",
                    }}
                  >
                    <img
                      src={composeTarget.url}
                      alt="Pet"
                      draggable={false}
                      onLoad={(e) => {
                        const img = e.currentTarget;
                        if (img.naturalHeight) setPetAspect(img.naturalWidth / img.naturalHeight);
                      }}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        e.currentTarget.setPointerCapture(e.pointerId);
                        draggingPetRef.current = true;
                      }}
                      onPointerMove={(e) => {
                        if (!draggingPetRef.current || !imageAreaRef.current) return;
                        const rect = imageAreaRef.current.getBoundingClientRect();
                        const xPct = ((e.clientX - rect.left) / rect.width) * 100;
                        const yPct = ((e.clientY - rect.top) / rect.height) * 100;
                        setPetPos({
                          x: clamp(xPct, 0, 100),
                          y: clamp(yPct, 0, 100),
                        });
                      }}
                      onPointerUp={() => { draggingPetRef.current = false; }}
                      className="w-full h-auto block cursor-grab active:cursor-grabbing drop-shadow-2xl rounded-lg"
                      style={{ touchAction: "none" }}
                    />

                    {/* Corner handles — drag to scale, opposite corner stays put */}
                    {([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([sx, sy]) => (
                      <span
                        key={`${sx}:${sy}`}
                        onPointerDown={(e) => startPetResize(e, sx, sy)}
                        onPointerMove={onPetResize}
                        onPointerUp={endPetResize}
                        onPointerCancel={endPetResize}
                        className="absolute w-3 h-3 bg-white border-2 border-brand rounded-[3px] shadow-sm hover:scale-125 transition-transform"
                        style={{
                          left: sx < 0 ? 0 : "100%",
                          top: sy < 0 ? 0 : "100%",
                          transform: "translate(-50%, -50%)",
                          cursor: sx * sy > 0 ? "nwse-resize" : "nesw-resize",
                          touchAction: "none",
                        }}
                      />
                    ))}

                    <span className="absolute -top-7 left-1/2 -translate-x-1/2 text-[10px] font-semibold bg-brand text-black px-2 py-0.5 rounded-full pointer-events-none whitespace-nowrap">
                      {petScale}%
                    </span>
                  </div>
                  <div className="absolute bottom-3 left-1/2 -translate-x-1/2 text-[11px] bg-black/60 backdrop-blur-sm text-white/80 px-3 py-1 rounded-full font-medium pointer-events-none whitespace-nowrap">
                    Drag to move · pull a corner to resize
                  </div>
                  {removingBg && <Working title="Removing the background" />}
                  {composingSince !== null && <Working title="Placing your pet" since={composingSince} />}
                </div>
              </div>
            </div>
            </div>
          ) : (
            <Pane title={petOriginalUrl ? "Background removed. Now pick a new one" : "Your pet"}>
              <img src={composeTarget.url} alt="Pet" className={picture} style={petOriginalUrl ? checkerboard(22) : undefined} />
              {removingBg && <Working title="Removing the background" />}
            </Pane>
          )}
          {!sceneResult && (
            <div className={`flex flex-shrink-0 items-center justify-center gap-2.5 ${canTouchUp ? "max-sm:grid max-sm:grid-cols-2 max-sm:gap-2" : ""}`}>
              <button type="button" onClick={changePet} disabled={composeLoading || removingBg} aria-label="Change pet" title="Change pet" className={petAction}>
                <ArrowLeftRight size={18} aria-hidden className={canTouchUp ? petIcon : ""} /> <span className={canTouchUp ? "" : "max-sm:hidden"}>Change pet</span>
              </button>
              {petOriginalUrl ? canTouchUp && (
                <>
                  <button type="button" onClick={() => touchUp("erase")} disabled={composeLoading} title="Rub out background that was left behind" className={petAction}>
                    <Eraser size={18} aria-hidden className={petIcon} /> Erase more
                  </button>
                  <button type="button" onClick={() => touchUp("restore")} disabled={composeLoading} title="Paint back parts of the pet that got cut off" className={petAction}>
                    <Brush size={18} aria-hidden className={petIcon} /> Bring back
                  </button>
                  <button type="button" onClick={restoreBackground} disabled={composeLoading} title="Put the original background back" className={petAction}>
                    <Undo2 size={18} aria-hidden className={petIcon} /> Undo removal
                  </button>
                </>
              ) : (
                <button type="button" onClick={handleRemoveBackground} disabled={removingBg || composeLoading}
                  title="Cut the pet out so its old background doesn't clash with the new scene"
                  className="btn-primary inline-flex h-14 items-center justify-center gap-2.5 whitespace-nowrap rounded-full px-6 text-sm font-bold text-black disabled:cursor-not-allowed disabled:opacity-50 max-sm:h-11 sm:px-9 sm:text-base">
                  {removingBg
                    ? <><LoaderCircle size={20} aria-hidden className="animate-spin" /> Removing…</>
                    : <><Scissors size={20} aria-hidden /> Remove background</>}
                </button>
              )}
            </div>
          )}
        </section>
      </div>

      <SidePanel name="Scene settings" panel={panel} roomy footer={
        <>
          {composeError && <p role="alert" className={errorBox}>{composeError}</p>}
          <button type="button" onClick={handleCompose} disabled={composeLoading || removingBg || !backgroundPhoto}
            title={backgroundPhoto ? undefined : "Pick a background first"}
            className="btn-primary flex h-[52px] w-full items-center justify-center gap-2 rounded-full text-sm font-bold text-black disabled:cursor-not-allowed disabled:animate-none disabled:opacity-50">
            {composeLoading
              ? <><LoaderCircle size={18} aria-hidden className="animate-spin" /> Placing…</>
              : <><Mountain size={18} aria-hidden /> Place in scene</>}
          </button>
        </>
      }>
        {/* Takes whatever height the other settings leave. */}
        <div className="flex flex-col gap-2.5 lg:min-h-[260px] lg:flex-1 lg:basis-0">
          <span className={label}>New background</span>
          <div className="min-h-0 overflow-y-auto p-0.5 max-lg:max-h-[232px]">
            <div className="grid grid-cols-4 gap-2">
              <button type="button" onClick={() => bgFileInputRef.current?.click()} title="Upload your own background" aria-label="Upload a background"
                className={`relative flex aspect-square items-center justify-center overflow-hidden rounded-xl transition-colors ${
                  ownBackground ? "ring-[3px] ring-brand" : "border-2 border-dashed border-brand/50 text-zinc-800 hover:border-brand hover:bg-brand/10"
                }`}>
                {ownBackground
                  ? <img src={backgroundPhotoPreview} alt="" className="h-full w-full object-cover" />
                  : <ImagePlus size={20} strokeWidth={1.75} aria-hidden />}
              </button>
              {PREMADE_BACKGROUNDS.map((bg) => {
                const active = selectedPremadeBg === bg.id;
                return (
                  <button key={bg.id} type="button" onClick={() => selectPremadeBackground(bg)} title={bg.name} aria-label={bg.name} aria-pressed={active}
                    className={`relative aspect-square overflow-hidden rounded-xl transition-shadow ${active ? "ring-[3px] ring-brand" : "hover:ring-2 hover:ring-brand/50"}`}>
                    <img src={bg.file} alt="" loading="lazy" className="h-full w-full object-cover" />
                    {active && (
                      <span className="absolute bottom-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-brand text-black animate-scale-in">
                        <Check size={12} strokeWidth={3} aria-hidden />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          <input ref={bgFileInputRef} type="file" accept="image/*" className="hidden"
            onChange={(e) => { const file = e.target.files?.[0]; if (file) uploadBackground(file); e.target.value = ""; }} />
        </div>

        <RoundChoice title="AI model" value={composeModel}
          onChange={(id) => {
            setComposeModel(id);
            // Keep the resolution on something this model actually offers.
            const opts = getComposeModelConfig(id).supportedResolutions;
            if (opts && !opts.includes(composeResolution)) setComposeResolution(opts[0]);
          }}
          options={COMPOSE_MODELS.map((m) => ({
            value: m.id, name: m.name, hint: `${m.provider} — ${m.description}`, icon: <ModelLogo id={m.id} />,
          }))} />
        {supportedResolutions && (
          <Segmented title={resolutionParam === "quality" ? "Quality" : "Resolution"}
            value={supportedResolutions.includes(composeResolution) ? composeResolution : supportedResolutions[0]}
            onChange={setComposeResolution}
            options={supportedResolutions.map((r) => ({ value: r, name: r }))} />
        )}
        <RoundChoice title="Shape" value={composeAspectRatio}
          onChange={(ratio) => { setComposeAspectRatio(ratio); setSceneResult(null); }}
          options={[
            { value: "auto", name: "Auto", hint: "Match the background photo's shape", icon: <Scan size={20} strokeWidth={1.75} /> },
            ...ASPECT_RATIOS.map((r) => ({ value: r, name: r, icon: <RatioIcon ratio={r} /> })),
          ]} />
        {composeAspectRatio !== "auto" && (
          <p className="text-[11px] leading-snug text-zinc-600">
            The dashed frame is the finished shape. Your background isn’t cropped: the AI fills in the rest.
          </p>
        )}
      </SidePanel>
    </div>
  );
}
