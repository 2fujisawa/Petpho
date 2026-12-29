import Replicate from "replicate";
import { requireEnv } from "./env";

// Lazily built so a missing token throws a ConfigError at the top of a request
// — with a message that says what to set and where — instead of constructing a
// client with `auth: undefined` that fails much later inside a model call.
let client: Replicate | null = null;

export function getReplicate(): Replicate {
  const auth = requireEnv("REPLICATE_API_TOKEN");
  if (!client) client = new Replicate({ auth });
  return client;
}

// Models fetch their images by URL. A pet that couldn't be stored arrives as a
// data URL instead, too big to send inline, so it is lent to Replicate for the
// length of the call.
export async function withModelUrl<T>(
  replicate: Replicate,
  url: string,
  run: (url: string) => Promise<T>
): Promise<T> {
  if (!url.startsWith("data:")) return run(url);
  const image = await fetch(url).then((res) => res.blob());
  const file = await replicate.files.create(image);
  try {
    return await run(file.urls.get);
  } finally {
    await replicate.files.delete(file.id).catch(() => {});
  }
}
