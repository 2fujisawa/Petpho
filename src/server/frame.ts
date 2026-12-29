import { letterboxSizePct, parseAspectRatio } from "@/lib/geometry";
import sharp, { imageSize } from "./sharpConfig";

const WHITE = { r: 255, g: 255, b: 255 };
const BLACK = { r: 0, g: 0, b: 0 };

function frameSize(ratio: string, longEdge: number) {
  const aspect = parseAspectRatio(ratio);
  return {
    width: Math.round(longEdge * Math.min(1, aspect)),
    height: Math.round(longEdge * Math.min(1, 1 / aspect)),
  };
}

// The photo, whole, on a white frame of the chosen shape.
export async function padToShape(photo: Buffer, ratio: string): Promise<Buffer> {
  return sharp(photo)
    .resize({ ...frameSize(ratio, 1024), fit: "contain", background: WHITE })
    .flatten({ background: WHITE })
    .jpeg({ quality: 88 })
    .toBuffer();
}

// Puts a finished portrait into a frame of the chosen shape at the size picked in
// the studio: `zoom`% of the largest that fits, centred. `photo` is what was on
// screen when it was picked, so its shape decides the space the portrait gets.
//
// The mask is white where the frame still has to be painted. It overlaps the
// portrait's edge slightly, or the join shows up as a line.
export async function shrinkIntoFrame(
  portrait: Buffer, photo: { width: number; height: number }, ratio: string, zoom: number
): Promise<{ canvas: Buffer; mask: Buffer }> {
  const frame = frameSize(ratio, 1536);
  const fit = letterboxSizePct(photo.width / photo.height, frame.width / frame.height);
  const resized = await sharp(portrait)
    .resize({
      width: Math.max(1, Math.round((frame.width * fit.w * zoom) / 10_000)),
      height: Math.max(1, Math.round((frame.height * fit.h * zoom) / 10_000)),
      fit: "inside",
    })
    .toBuffer();
  const { width, height } = await imageSize(resized);
  const left = Math.round((frame.width - width) / 2);
  const top = Math.round((frame.height - height) / 2);

  // No overlap on a side that already touches the frame: nothing joins there.
  const overlap = Math.round(Math.min(width, height) * 0.015);
  const dx = left > 0 ? overlap : 0;
  const dy = top > 0 ? overlap : 0;
  const keep = await sharp({
    create: { width: width - 2 * dx, height: height - 2 * dy, channels: 3, background: BLACK },
  }).png().toBuffer();

  const blank = () => sharp({ create: { ...frame, channels: 3, background: WHITE } });
  const [canvas, mask] = await Promise.all([
    blank().composite([{ input: resized, left, top }]).jpeg({ quality: 95 }).toBuffer(),
    blank().composite([{ input: keep, left: left + dx, top: top + dy }]).png().toBuffer(),
  ]);
  return { canvas, mask };
}
