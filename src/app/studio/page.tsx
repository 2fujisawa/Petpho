"use client";

import { useEffect, useState } from "react";
import { Artboard } from "@/components/Artboard";
import { ConfigBanner } from "@/components/studio/ConfigBanner";
import { CreateView } from "@/components/studio/views/CreateView";
import { CutoutDialog } from "@/components/studio/CutoutDialog";
import { DashboardView } from "@/components/studio/views/DashboardView";
import { EditorView } from "@/components/studio/views/EditorView";
import { Lightbox } from "@/components/studio/Lightbox";
import { OriginalsView } from "@/components/studio/views/OriginalsView";
import { SceneView } from "@/components/studio/views/SceneView";
import { Sidebar } from "@/components/studio/Sidebar";
import { useCompose } from "@/hooks/useCompose";
import { useEditor } from "@/hooks/useEditor";
import { useGenerator } from "@/hooks/useGenerator";
import { useLibrary } from "@/hooks/useLibrary";
import { creditStateOf, type CreditState } from "@/lib/credits";
import type { ConfigIssue, StudioTab } from "@/types/studio";

// The studio shell. State lives in one hook per workflow, held here rather than
// in the views so that switching tabs never loses a photo, prompt or edit.
export default function StudioPage() {
  const [activeTab, setActiveTab] = useState<StudioTab>("generate");
  const [lightbox, setLightbox] = useState<{ url: string; original: boolean } | null>(null);
  const openImage = (url: string) => setLightbox({ url, original: false });
  const [panelOpen, setPanelOpen] = useState(true);
  // Missing or revoked API tokens, so the studio can warn up front instead of
  // failing mid-generation.
  const [configIssues, setConfigIssues] = useState<ConfigIssue[]>([]);

  const [credits, setCredits] = useState<CreditState | null>(null);
  // Called after every AI job: with its error, or nothing if it worked.
  function onAiResult(error?: string) {
    if (error === undefined) return setCredits(null);
    const state = creditStateOf(error);
    if (!state) return;
    setCredits(state);
    setPanelOpen(true);
  }

  const library = useLibrary();
  const { addImages, showImages, setViewing } = library;
  const compose = useCompose({ addImages, onAiResult });
  const editing = useEditor({ addImages, onAiResult, visible: activeTab !== "scene" });
  const view = activeTab !== "scene" && editing.editor ? "editor" : activeTab;
  const generator = useGenerator({
    addImages: showImages,
    onAiResult,
    onStart: () => setViewing(null),
    pasteEnabled: view === "generate",
  });

  useEffect(() => {
    fetch("/api/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { issues?: ConfigIssue[] } | null) => setConfigIssues(data?.issues ?? []))
      .catch(() => {});
  }, []);

  function navTo(tab: StudioTab) {
    editing.setEditor(null);
    library.exitSelectMode();
    setActiveTab(tab);
    // Edit drops you straight into the editor on the newest photo; the rest are
    // in the row underneath.
    if (tab === "history" && library.history.length > 0) editing.openEditor(library.history[0]);
  }

  // One switch for the settings beside the stage, whichever tab they belong to.
  const panel = { open: panelOpen, toggle: () => setPanelOpen((v) => !v), credits };
  const banner = <ConfigBanner issues={configIssues} />;

  return (
    <div className="flex h-screen overflow-hidden bg-white text-zinc-800">
      <Sidebar
        active={view === "editor" ? "history" : view}
        counts={{ dashboard: library.history.length, originals: library.originalPhotos.length }}
        busy={{
          generate: generator.loading,
          scene: compose.composeLoading || compose.removingBg,
          history: editing.editJobs.some((job) => !job.error),
        }}
        credits={credits}
        onNavigate={navTo}
      />

      <Artboard className="flex-1">
        {view !== "generate" && view !== "scene" && banner}
        <div className="flex-1 flex overflow-hidden">
          {view === "editor" && (
            <EditorView editing={editing} library={library} panel={panel} />
          )}
          {view === "generate" && (
            <CreateView
              generator={generator}
              library={library}
              editing={editing}
              onOpenImage={openImage}
              onBrowseOriginals={() => navTo("originals")}
              onDashboard={() => navTo("dashboard")}
              arrowKeys={!lightbox}
              banner={banner}
              panel={panel}
            />
          )}
          {view === "scene" && (
            <SceneView
              compose={compose}
              library={library}
              onOpenImage={openImage}
              banner={banner}
              panel={panel}
            />
          )}
          {/* Edit has nothing to open until something has been made. */}
          {(view === "dashboard" || view === "history") && (
            <DashboardView
              library={library}
              editing={editing}
              pending={generator.pending}
              hasOriginal={(img) => generator.photoFor(img) !== null}
              onCompare={(url) => setLightbox({ url, original: true })}
              onScene={(img) => {
                compose.openCompose(img);
                setActiveTab("scene");
              }}
              onOpenImage={openImage}
            />
          )}
          {view === "originals" && (
            <OriginalsView
              library={library}
              onReuse={(url) => {
                void generator.loadFromLibrary(url);
                setActiveTab("generate");
              }}
            />
          )}
        </div>
      </Artboard>

      {compose.refining && <CutoutDialog compose={compose} />}
      {lightbox && (
        <Lightbox url={lightbox.url} images={library.history} originalOf={generator.photoFor} startWithOriginal={lightbox.original}
          onChange={(url) => setLightbox(url === null ? null : { ...lightbox, url })} />
      )}
    </div>
  );
}
