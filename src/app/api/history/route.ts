import { list } from "@vercel/blob";
import { NextResponse } from "next/server";
import { blobAuth, storageConfigured } from "@/server/storage";

// Lists generated images stored in Blob so history survives across browsers/devices.
// Also returns the original pet photos that were uploaded to produce them, so
// they can be reused later from any browser — the client's own uploadUrl only
// lives in localStorage and is lost on a different device.
//
// Failure is reported as a 503, never as an empty listing. The client reconciles
// its local history against this response — dropping anything storage no longer
// has — so answering "nothing here" when the truth is "couldn't look" would
// wipe every local entry along with the prompt and model only the browser knows.
export async function GET() {
  if (!(await storageConfigured())) {
    return NextResponse.json(
      { error: "Storage is not configured, so there is no history to list." },
      { status: 503 }
    );
  }

  try {
    const images: { url: string; createdAt: number }[] = [];
    const uploads: { url: string; createdAt: number }[] = [];
    let cursor: string | undefined;

    do {
      const res = await list({ prefix: "petpho/", cursor, limit: 1000, ...(await blobAuth()) });
      for (const blob of res.blobs) {
        const createdAt = new Date(blob.uploadedAt).getTime();
        // originals/ holds the real reference photos at full size — the only
        // thing the Originals tab should show.
        if (blob.pathname.startsWith("petpho/originals/")) {
          uploads.push({ url: blob.url, createdAt });
          continue;
        }
        // uploads/ is the legacy archive: downscaled, aspect-padded canvases
        // rather than the photo the user actually picked. Kept on disk, but not
        // surfaced as an "original" because it isn't one.
        if (blob.pathname.startsWith("petpho/uploads/")) continue;
        // cutouts/ holds background-removed working copies — internal only
        if (blob.pathname.startsWith("petpho/cutouts/")) continue;
        // videos/ is left over from the removed video feature. Still skipped so
        // an old .mp4 can't render as a permanently broken thumbnail in the grid.
        if (blob.pathname.startsWith("petpho/videos/")) continue;
        images.push({ url: blob.url, createdAt });
      }
      cursor = res.cursor;
    } while (cursor);

    images.sort((a, b) => b.createdAt - a.createdAt);
    uploads.sort((a, b) => b.createdAt - a.createdAt);
    return NextResponse.json({ images, uploads });
  } catch (err) {
    console.error("history list failed:", err);
    return NextResponse.json({ error: "Could not read history from storage." }, { status: 503 });
  }
}
