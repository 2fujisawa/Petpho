import { NextRequest, NextResponse } from "next/server";
import { getReplicate } from "@/server/replicate";
import { errorResponse, invalidBody, readJson } from "@/server/routeError";

// Stops AI jobs that /api/generate has announced. Separate from closing the
// connection on purpose: a refreshed page should not throw away a render.
export async function POST(req: NextRequest) {
  const body = await readJson<{ ids?: unknown }>(req);
  const ids = body?.ids;
  if (!Array.isArray(ids) || ids.length > 20 || !ids.every((id) => typeof id === "string" && /^[a-z0-9]+$/i.test(id))) {
    return invalidBody();
  }

  try {
    const replicate = getReplicate();
    await Promise.all(ids.map((id: string) => replicate.predictions.cancel(id)));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Cancel error:", err);
    return errorResponse(err, "Cancelling");
  }
}
