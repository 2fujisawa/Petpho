"use client";

import { useState, useEffect, useMemo } from "react";
import { deleteBlob, isStored } from "@/lib/api";
import { usePersistedState } from "@/hooks/usePersistedState";
import { type GeneratedImage } from "@/types/studio";

// Everything the team has made: the gallery, the original uploads, and the
// selection / delete state for browsing them.
export function useLibrary() {
  const [history, setHistory] = usePersistedState<GeneratedImage[]>(
    "petpho-history", [], (h, keep) => h.slice(0, keep)
  );
  // The result on Create's stage; null while a new photo is being set up.
  const [viewing, setViewing] = useState<string | null>(null);
  // Source pet photos, listed from blob storage rather than derived from
  // history's uploadUrl — that field only exists for images generated in this
  // browser, so it misses everything created on another device.
  const [originalUploads, setOriginalUploads] = useState<{ url: string; createdAt: number }[]>([]);
  const [brokenImages, setBrokenImages] = useState<Set<string>>(new Set());
  const [selectMode, setSelectMode] = useState(false);
  const [selectedUrls, setSelectedUrls] = useState<Set<string>>(new Set());

  useEffect(() => {
    // Sync with blob storage so history follows the account, not the browser:
    // pick up images generated elsewhere, and drop local entries for images
    // that were deleted elsewhere (otherwise they'd linger here as "Expired").
    fetch("/api/history")
      // A non-OK response means the listing could not be read at all (storage
      // unconfigured, or the call failed). That is NOT the same as "storage
      // holds nothing", and reconciling against an empty list would delete
      // every local entry — taking its prompt and model with it, which no
      // later sync can recover. So: no answer, no reconcile.
      .then((r) => (r.ok ? r.json() : null))
      .then((data: {
        images?: { url: string; createdAt: number }[];
        uploads?: { url: string; createdAt: number }[];
      } | null) => {
        if (!data) return;
        setOriginalUploads(data.uploads ?? []);

        const liveBlobUrls = new Set((data.images ?? []).map((img) => img.url));
        setHistory((prev) => {
          const pruned = prev.filter(
            (x) => !isStored(x.url) || liveBlobUrls.has(x.url)
          );
          const known = new Set(pruned.map((x) => x.url));
          const recovered = (data.images ?? [])
            .filter((img) => !known.has(img.url))
            .map((img) => ({ url: img.url, prompt: "", createdAt: img.createdAt }));
          if (pruned.length === prev.length && !recovered.length) return prev;
          // Infinity - Infinity is NaN, which Array.sort treats as "equal" but
          // inconsistently across engines — two undated entries could then
          // silently swap position on every render. 0 as the missing-date
          // floor keeps the subtraction real and just sorts them last.
          return [...pruned, ...recovered].sort(
            (a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)
          );
        });
      })
      .catch(() => {});
  }, [setHistory]);

  // The video feature is gone; its gallery can still be sitting in localStorage,
  // eating into the ~5MB the history lists have to share. Drop it once.
  useEffect(() => {
    try {
      localStorage.removeItem("petpho-videos");
    } catch {}
  }, []);

  // Original pet photos you uploaded, so you can reuse one for a new
  // generation instead of digging up the file again. Blob storage is the
  // source of truth (works on any device); anything generated in this browser
  // since the last sync is unioned in so a fresh upload shows up immediately.
  const originalPhotos = useMemo(
    () =>
      Array.from(
        new Map([
          ...originalUploads.map((u) => [u.url, u] as const),
          ...history
            // Locally-remembered uploadUrls from before the full-size fix point at
            // the legacy padded canvases; the server already excludes those, so
            // don't let stale localStorage put them back on the tab.
            .filter((img) => img.uploadUrl?.includes("/petpho/originals/"))
            .map((img) => [img.uploadUrl!, { url: img.uploadUrl!, createdAt: img.createdAt ?? 0 }] as const),
        ]).values()
      ).sort((a, b) => b.createdAt - a.createdAt),
    [originalUploads, history]
  );

  function markBroken(url: string) {
    // A blob URL that won't load is usually a transient network blip, so keep
    // the card and let the user decide. A non-blob URL is a different story: it
    // means archiving to storage failed at generation time and this is a raw
    // Replicate link, which expires after about an hour and can never come
    // back. Nothing is recoverable there, so drop it instead of leaving an
    // "Expired" tombstone the user has to clear by hand.
    if (!isStored(url)) {
      setHistory((h) => h.filter((x) => x.url !== url));
      return;
    }
    setBrokenImages((prev) => new Set(prev).add(url));
  }

  function removeFromHistory(url: string) {
    setHistory((h) => h.filter((x) => x.url !== url));
    void deleteBlob(url);
  }

  function toggleSelected(url: string) {
    setSelectedUrls((prev) => {
      const next = new Set(prev);
      if (next.has(url)) next.delete(url);
      else next.add(url);
      return next;
    });
  }

  function selectAllVisible(list: { url: string }[]) {
    setSelectedUrls(new Set(list.map((img) => img.url)));
  }

  function bulkDeleteSelected() {
    if (selectedUrls.size === 0) return;
    if (!confirm(`Delete ${selectedUrls.size} image${selectedUrls.size !== 1 ? "s" : ""}? This can't be undone.`)) return;
    const urls = Array.from(selectedUrls);
    setHistory((h) => h.filter((x) => !selectedUrls.has(x.url)));
    urls.forEach((url) => void deleteBlob(url));
    exitSelectMode();
  }

  function bulkDeleteSelectedOriginals() {
    if (selectedUrls.size === 0) return;
    if (!confirm(`Delete ${selectedUrls.size} original photo${selectedUrls.size !== 1 ? "s" : ""}? This can't be undone.`)) return;
    const urls = Array.from(selectedUrls);
    setOriginalUploads((list) => list.filter((p) => !selectedUrls.has(p.url)));
    // Drop the pointer from any generated image that referenced this upload,
    // otherwise its "Original" button would open a dead link.
    setHistory((h) =>
      h.map((img) => (img.uploadUrl && selectedUrls.has(img.uploadUrl) ? { ...img, uploadUrl: undefined } : img))
    );
    urls.forEach((url) => void deleteBlob(url));
    exitSelectMode();
  }

  function addImages(images: GeneratedImage[]) {
    setHistory((prev) => [...images, ...prev]);
  }

  // Add results and put the first one on Create's stage.
  function showImages(images: GeneratedImage[]) {
    addImages(images);
    setViewing(images[0]?.url ?? null);
  }

  function exitSelectMode() {
    setSelectMode(false);
    setSelectedUrls(new Set());
  }

  function toggleSelectMode() {
    setSelectMode((v) => !v);
    setSelectedUrls(new Set());
  }

  return {
    history, brokenImages, selectMode, selectedUrls,
    originalPhotos, markBroken, removeFromHistory, toggleSelected,
    selectAllVisible, bulkDeleteSelected, bulkDeleteSelectedOriginals, addImages,
    showImages, viewing, setViewing,
    exitSelectMode, toggleSelectMode,
  };
}

export type Library = ReturnType<typeof useLibrary>;
