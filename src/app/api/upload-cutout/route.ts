import { NextRequest, NextResponse } from "next/server";
import { putCutout } from "@/server/storage";

// Stores a pet for the Scene tab, either a hand-refined cutout (brushed in the
// browser) or an uploaded photo, so it can be used by URL like any other image.
export async function POST(req: NextRequest) {
  const formData = await req.formData();
  const file = formData.get("image");

  if (!(file instanceof Blob) || file.size === 0) {
    return NextResponse.json({ error: "No image provided" }, { status: 400 });
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    // A cutout must stay PNG — the whole point is the alpha channel.
    const type = file.type === "image/jpeg" ? "image/jpeg" : "image/png";
    const url = await putCutout(buffer, type);
    return NextResponse.json({ url });
  } catch (err) {
    console.error("Cutout upload error:", err);
    const message = err instanceof Error ? err.message : "Could not save the cutout";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
