import { NextRequest, NextResponse } from "next/server";
import { del } from "@vercel/blob";
import { blobAuth } from "@/server/storage";
import { invalidBody, readJson } from "@/server/routeError";

export async function POST(req: NextRequest) {
  const body = await readJson<{ url?: unknown }>(req);
  if (!body) return invalidBody();

  const { url } = body;
  if (!url || typeof url !== "string") {
    return NextResponse.json({ error: "No url provided" }, { status: 400 });
  }

  // Only delete blobs we actually host — ignore stray/expired Replicate URLs.
  if (!url.includes(".public.blob.vercel-storage.com/")) {
    return NextResponse.json({ ok: true, skipped: true });
  }

  try {
    await del(url, await blobAuth());
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Blob delete error:", err);
    return NextResponse.json({ error: "Delete failed" }, { status: 500 });
  }
}
