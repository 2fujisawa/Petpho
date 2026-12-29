import sharp from "sharp";

// libvips defaults to one worker thread per CPU core *per operation* plus an
// internal pixel cache. That's a sensible default for a process handling one
// image at a time, but this app deliberately runs several edits at once — so
// those defaults multiply: measured peak RSS for 3 concurrent 2048px edits was
// 666MB with the defaults vs 428MB with these settings, for identical
// throughput (the request-level concurrency already keeps the CPU busy, so
// libvips' internal parallelism buys nothing and only costs memory).
sharp.concurrency(1);
sharp.cache(false);

export default sharp;

// Width/height of an encoded image. sharp reports both as optional — a file it
// can't parse yields metadata with neither — and every caller here needs real
// numbers, so fail with something readable instead of asserting non-null and
// meeting NaN several operations later.
export async function imageSize(buffer: Buffer): Promise<{ width: number; height: number }> {
  const { width, height } = await sharp(buffer).metadata();
  if (!width || !height) {
    throw new Error("Could not read the image — it may be corrupt or in an unsupported format.");
  }
  return { width, height };
}
