import type { GenerateMessage, GenerateResult } from "@/types/studio";

// Client-side wrappers for the app's own API routes.

// False for a raw Replicate URL: archiving failed, and the image is gone in
// about an hour unless someone downloads it.
export function isStored(url: string): boolean {
  return url.includes(".public.blob.vercel-storage.com/");
}

// Fire-and-forget delete of a Blob-hosted file. Failures are swallowed on
// purpose: the UI has already dropped the item, and a stray blob is cheaper
// than a broken gallery.
export async function deleteBlob(url: string): Promise<void> {
  try {
    await fetch("/api/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
  } catch {}
}

// Makes portraits. `onJob` gets the ID of each AI job as it starts, for
// cancelJobs().
export async function generatePortraits(form: FormData, onJob: (id: string) => void): Promise<GenerateResult> {
  const res = await fetch("/api/generate", { method: "POST", body: form });
  if (!res.ok || !res.body) {
    const data: { error?: string } | null = await res.json().catch(() => null);
    throw new Error(data?.error || "Generation failed");
  }

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let unread = "";
  for (;;) {
    const { done, value } = await reader.read();
    unread += value ?? "";
    const lines = unread.split("\n");
    unread = done ? "" : lines.pop()!;
    for (const line of lines) {
      if (!line.trim()) continue;
      const message: GenerateMessage = JSON.parse(line);
      if ("error" in message) throw new Error(message.error);
      if ("images" in message) return message;
      onJob(message.job);
    }
    if (done) throw new Error("The connection was lost before the portrait was ready. Refresh in a minute to see if it finished.");
  }
}

export async function cancelJobs(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  try {
    await fetch("/api/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    });
  } catch {}
}
