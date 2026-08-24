# Petpho Gen

An internal AI image studio built for the [Petpho](https://petpho.com) team.

Petpho is a Japanese service where customers submit photos of their own pets to be turned into artwork. This is the tool the team uses to make it: upload a photo, render it as a Pixar-style 3D character, refine it, place it into a scene, and keep every result in permanent storage.

Private admin tool — one shared password gates the whole app.

![The studio](docs/02-studio-create.png)

> Customer pets are blurred throughout these screenshots. The interface is the point; their photos aren't mine to publish.

## What it does

- **Generate** — a photo plus a description becomes 1–4 renders, in Pixar 3D, watercolor, or oil painting, across four AI models from three providers.
- **Edit & inpaint** — brush over part of an image and describe what should replace it.
- **Outpaint** — extend a finished image to a new aspect ratio; the model fills the new space by continuing the scene.
- **Scene compose** — drag a pet onto one of 18 backgrounds, then have a model blend it in with matching light and shadow.
- **Gallery** — every result is archived to Vercel Blob, so history follows the account across devices.

## The interface

**Editor** — brush a mask, pick a model, and re-render just that region.

![Editor](docs/03-editor.png)

**Originals** — every source photo, reusable for a new generation from any device.

![Originals](docs/04-originals.png)

**Locked by default** — every page and API route sits behind the password gate.

![Login](docs/01-login.png)

## The interesting problems

**Every provider has a different shape.** Flux takes `input_image`, Nano Banana takes `image_input` as an array, GPT Image 2 calls its quality knob `quality` instead of `resolution`. [`lib/models.ts`](src/lib/models.ts) describes each model once and derives the generate / edit / compose lists from it, so adding a model is a one-entry change. Unsupported aspect ratios snap to the closest one a model does accept.

**Model output URLs expire in about an hour.** A result saved straight from the provider is a dead image the next day, unrecoverably. [`lib/storage.ts`](src/lib/storage.ts) copies every result into Blob storage with retries, and says so loudly when archiving fails.

**Providers run out of capacity,** and Replicate reports it as a *failed prediction* carrying the provider's text — not an HTTP status. [`lib/replicateRun.ts`](src/lib/replicateRun.ts) matches on the message and retries with backoff, but only for capacity errors; a rejected prompt fails identically however many times you ask. If retries don't clear it, the job falls back to a different provider, and only the outputs that actually failed are re-run.

**A brushed mask means different things to different models.** Flux Fill Pro repaints strictly inside it. The others rewrite the whole frame, so the brushed region is composited onto the image as a translucent tint and described in words instead. Outpainting keeps two separate masks, or the edit prompt bleeds across the new border.

**Misconfiguration should be legible.** [`lib/env.ts`](src/lib/env.ts) knows what each variable is for and how to fix a broken one. `/api/status` exercises every credential against its provider and the studio warns on load — so a revoked token is a sentence you can act on, not a raw error thrown at someone mid-job.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · sharp · Replicate · Vercel Blob

Next.js API routes are the backend: they hold the credentials, run sharp for compositing, and call the models. [`proxy.ts`](src/proxy.ts) enforces the auth gate ahead of every request.

## Running locally

```bash
npm install
vercel env pull   # or fill in .env.local by hand — see .env.example
npm run dev
```

Needs `REPLICATE_API_TOKEN` and `ADMIN_PASSWORD`. Storage authenticates by OIDC on Vercel and needs no secret of its own.

```bash
npm run typecheck && npm run lint && npm run build
```

CI runs those on every push, plus `npm audit` — weekly too, since dependencies rot without any code changing.
